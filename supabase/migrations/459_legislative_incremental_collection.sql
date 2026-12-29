begin;

alter table public.legislative_runs
  add column incremental_base_run_id uuid,
  add foreign key (incremental_base_run_id, source_id) references public.legislative_runs(id, source_id);

create function public.legislative_begin_scheduled_run(p_source uuid, p_plan jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  source public.legislative_sources;
  new_run_id uuid;
  baseline_started_at timestamptz;
  baseline_resources jsonb;
  planned_resources jsonb;
  incremental_plan jsonb;
  since date;
  full_window_start timestamptz := ((now() at time zone 'America/Fortaleza')::date - 6)::timestamp
    at time zone 'America/Fortaleza';
begin
  select * into source from public.legislative_sources
    where id=p_source and enabled and daily_enabled for update;
  if not found then return null; end if;

  select id into new_run_id from public.legislative_runs where source_id=p_source and status='running';
  if found then return new_run_id; end if;

  if jsonb_typeof(p_plan) is distinct from 'array' or jsonb_array_length(p_plan) not between 20 and 100 then
    raise exception 'Plano de coleta inválido.';
  end if;

  select started_at into baseline_started_at from public.legislative_runs
    where id=source.published_run_id and started_at >= full_window_start;

  -- Reconcile deletions weekly and use the full plan after a failed incremental attempt.
  if baseline_started_at is not null and exists (
    select 1 from public.legislative_runs
    where source_id=p_source and status='published' and incremental_base_run_id is null
      and started_at >= full_window_start
  ) and not coalesce((
    select status='failed' and incremental_base_run_id is not null
    from public.legislative_runs where source_id=p_source order by started_at desc limit 1
  ),false) then
    select jsonb_object_agg(resource_key, jsonb_build_array(kind, path, params - 'ultima_edicao__gte'))
      into baseline_resources from public.legislative_jobs
      where run_id=source.published_run_id and kind in ('matters', 'proceedings');
    select jsonb_object_agg(entry->>'key', jsonb_build_array(entry->>'kind', entry->>'path', entry->'params'))
      into planned_resources from jsonb_array_elements(p_plan) as p(entry)
      where entry->>'kind' in ('matters', 'proceedings');

    if planned_resources = baseline_resources then
      -- The SAPL accepts a calendar date. Overlap the day before the baseline started.
      since := (baseline_started_at at time zone 'America/Fortaleza')::date - 1;
      select jsonb_agg(
        case when entry->>'kind' in ('matters', 'proceedings')
          then jsonb_set(entry, '{params,ultima_edicao__gte}', to_jsonb(since))
          else entry
        end order by ord
      ) into incremental_plan from jsonb_array_elements(p_plan) with ordinality as p(entry, ord);
    end if;
  end if;

  new_run_id := public.legislative_begin_run(p_source, coalesce(incremental_plan, p_plan));
  if incremental_plan is not null then
    update public.legislative_runs set incremental_base_run_id=source.published_run_id where id=new_run_id;
  end if;
  return new_run_id;
end $$;

revoke all on function public.legislative_begin_scheduled_run(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.legislative_begin_scheduled_run(uuid,jsonb) to service_role;

create or replace function public.legislative_store_page(
  p_job uuid, p_token uuid, p_page integer, p_total integer, p_next integer, p_rows jsonb
) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  job public.legislative_jobs;
  run public.legislative_runs;
  item jsonb;
  item_external_id bigint;
  version_id uuid;
  version_hash text;
  item_url text;
begin
  select * into job from public.legislative_jobs where id=p_job for update;
  if job.status<>'working' or job.lease_token is distinct from p_token or job.next_page<>p_page then
    raise exception 'Página já processada ou execução substituída.';
  end if;
  select * into run from public.legislative_runs where id=job.run_id for update;
  if run.status<>'running' then raise exception 'Coleta encerrada.'; end if;
  if p_total<0 or p_total>1000000 or p_next is not null and p_next<>p_page+1
    or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>100 then
    raise exception 'Página inválida.';
  end if;
  if job.expected_total is not null and job.expected_total<>p_total then
    raise exception 'A fonte mudou durante a coleta. Inicie uma nova conferência.';
  end if;

  for item in select value from jsonb_array_elements(p_rows) loop
    if item->>'kind'<>job.kind or (item->'payload') ?| array['ip','user','operadores','password','token'] then
      raise exception 'Campos não autorizados.';
    end if;

    item_external_id := (item->>'external_id')::bigint;
    version_hash := encode(sha256(convert_to((item->'payload')::text,'UTF8')),'hex');
    item_url := item->>'source_url';
    select v.id into version_id from public.legislative_versions v
      where v.source_id=run.source_id and v.kind=job.kind and v.external_id=item_external_id
        and v.hash=version_hash and v.source_url=item_url;
    if not found then
      insert into public.legislative_versions(source_id,kind,external_id,hash,payload,source_url)
        values(run.source_id,job.kind,item_external_id,version_hash,item->'payload',item_url)
        on conflict(source_id,kind,external_id,hash) do update set source_url=excluded.source_url
        returning id into version_id;
    end if;

    -- Reject repeated IDs across source pages before merging the published baseline.
    insert into public.legislative_run_items(run_id,source_id,kind,external_id,version_id)
      values(run.id,run.source_id,job.kind,item_external_id,version_id);
  end loop;

  if p_next is null and job.received+jsonb_array_length(p_rows)<>p_total then
    raise exception 'Total recebido não confere com a fonte.';
  end if;
  update public.legislative_jobs set expected_total=p_total,received=received+jsonb_array_length(p_rows),
    next_page=coalesce(p_next,next_page),status=case when p_next is null then 'done' else 'pending' end,
    lease_until=null,lease_token=null,attempts=0,error=null where id=p_job;
end $$;

create or replace function public.legislative_finish_run_base(p_run uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  run public.legislative_runs;
  result jsonb;
begin
  select * into run from public.legislative_runs where id=p_run for update;
  if not found or run.status<>'running' or exists(
    select 1 from public.legislative_jobs where run_id=p_run and status<>'done'
  ) then return null; end if;

  if run.incremental_base_run_id is not null then
    insert into public.legislative_run_items(run_id,source_id,kind,external_id,version_id)
      select p_run,previous.source_id,previous.kind,previous.external_id,previous.version_id
      from public.legislative_run_items previous
      where previous.run_id=run.incremental_base_run_id and previous.kind in ('matters', 'proceedings')
      on conflict(run_id,kind,external_id) do nothing;
  end if;

  if exists(select 1 from public.legislative_records(p_run,'matters') m where not exists(
    select 1 from public.legislative_records(p_run,'matter_types') t where t.external_id=(m.payload->>'type_id')::bigint
  )) then raise exception 'Tipo de matéria não conciliado.'; end if;
  if exists(select 1 from public.legislative_records(p_run,'matters') m
    cross join lateral jsonb_array_elements_text(m.payload->'author_ids') a where not exists(
      select 1 from public.legislative_records(p_run,'authors') au where au.external_id=a::bigint
    )) then raise exception 'Autor informado na matéria não foi encontrado.'; end if;
  select jsonb_object_agg(kind,total) into result from (
    select kind,count(*) total from public.legislative_run_items where run_id=p_run group by kind
  ) counts;
  result := coalesce(result,'{}')||jsonb_build_object('method','legislative-1',
    'period_warning','O período de legislatura da fonte deve ser conferido com a documentação de posse.');
  update public.legislative_runs set status='ready',finished_at=now(),summary=result where id=p_run;
  update public.legislative_sources set last_success_at=now(),last_error=null where id=run.source_id;
  return result;
end $$;

create or replace function public.legislative_publish_run_base(p_run uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  run public.legislative_runs;
  source public.legislative_sources;
begin
  select * into run from public.legislative_runs where id=p_run for update;
  select * into source from public.legislative_sources where id=run.source_id for update;
  if not public.legislative_can_manage(source.city_id) and coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Sem permissão.' using errcode='42501';
  end if;
  if run.status<>'ready' then raise exception 'A coleta precisa estar completa e validada.'; end if;
  if run.incremental_base_run_id is not null and run.incremental_base_run_id is distinct from source.published_run_id then
    raise exception 'O acervo de referência mudou. Inicie uma nova coleta.';
  end if;
  update public.legislative_sources set published_run_id=run.id where id=source.id;
  update public.legislative_runs set status='published',published_at=now() where id=run.id;
  insert into public.legislative_decisions(source_id,action,details)
    values(source.id,'publish',jsonb_build_object('run_id',run.id));
end $$;

notify pgrst,'reload schema';
commit;
