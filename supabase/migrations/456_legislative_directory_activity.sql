begin;

create function public.legislative_directory_activity(p_city bigint, p_run uuid, p_directory jsonb, p_start date, p_end date)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  with attendance as materialized (
    select public.legislative_attendance(p_city,p_start,p_end) data
  ), matters_by_person as (
    select (author->>'parliamentarian_id')::bigint id,
      count(distinct m.id) filter (where m.data->>'group_key'='leis') laws,
      count(distinct m.id) filter (where m.data->>'group_key'='homenagens') honors,
      count(distinct m.id) filter (where m.data->>'group_key'='melhorias') neighborhood_requests
    from public.legislative_matter_rows(p_run,jsonb_build_object('start',p_start,'end',p_end)) m
    cross join lateral jsonb_array_elements(m.authors) author
    where author->>'parliamentarian_id' is not null
    group by 1
  ), vote_coverage as (
    select not exists (
      select 1 from unnest(array['votes','ballots','agenda','expedient','sessions']) required(kind)
      where not exists (select 1 from public.legislative_jobs j where j.run_id=p_run and j.kind=required.kind and j.status='done')
        or exists (select 1 from public.legislative_jobs j where j.run_id=p_run and j.kind=required.kind and j.status<>'done')
    ) complete
  ), no_votes_by_person as (
    select (v.payload->>'parliamentarian_id')::bigint id,count(*) votes_no
    from public.legislative_records(p_run,'votes') v
    join public.legislative_records(p_run,'ballots') b on b.external_id=(v.payload->>'ballot_id')::bigint
    left join public.legislative_records(p_run,'agenda') a on a.external_id=(b.payload->>'agenda_id')::bigint
    left join public.legislative_records(p_run,'expedient') e on e.external_id=(b.payload->>'expedient_id')::bigint
    join public.legislative_records(p_run,'sessions') s on s.external_id=coalesce((a.payload->>'session_id')::bigint,(e.payload->>'session_id')::bigint)
    where (select complete from vote_coverage)
      and (s.payload->>'date')::date between p_start and least(p_end,current_date)
      and lower(trim(v.payload->>'choice')) in ('não','nao')
    group by 1
  ), parties as (
    select distinct on (a.payload->>'parliamentarian_id')
      (a.payload->>'parliamentarian_id')::bigint id,
      coalesce(nullif(p.payload->>'abbreviation',''),p.payload->>'name') party
    from public.legislative_records(p_run,'affiliations') a
    join public.legislative_records(p_run,'parties') p on p.external_id=(a.payload->>'party_id')::bigint
    where (a.payload->>'started_on')::date<=least(p_end,current_date)
      and (a.payload->>'ended_on' is null or (a.payload->>'ended_on')::date>=least(p_end,current_date))
    order by a.payload->>'parliamentarian_id',(a.payload->>'started_on')::date desc,a.external_id desc
  ), people as (
    select person.value||jsonb_build_object('party',p.party,'activity',jsonb_build_object(
      'laws',coalesce(m.laws,0),'honors',coalesce(m.honors,0),'neighborhood_requests',coalesce(m.neighborhood_requests,0),
      'presences',a.presences,'justified',a.justified,'conflicts',a.conflicts,
      'votes_no',case when (select complete from vote_coverage) then coalesce(v.votes_no,0) end
    )) value,person.ordinality
    from jsonb_array_elements(coalesce(p_directory->'parliamentarians','[]')) with ordinality person
    left join jsonb_to_recordset((select data->'people' from attendance)) a(id bigint,presences bigint,justified bigint,conflicts bigint)
      on a.id=(person.value->>'id')::bigint
    left join matters_by_person m on m.id=(person.value->>'id')::bigint
    left join no_votes_by_person v on v.id=(person.value->>'id')::bigint
    left join parties p on p.id=(person.value->>'id')::bigint
  )
  select p_directory||jsonb_build_object(
    'activity',jsonb_build_object('sessions',data->'sessions','presence_complete',data->'presence_complete','absence_complete',data->'absence_complete'),
    'parliamentarians',coalesce((select jsonb_agg(value order by ordinality) from people),'[]')
  ) from attendance
$$;
revoke all on function public.legislative_directory_activity(bigint,uuid,jsonb,date,date) from public,anon,authenticated,service_role;

create or replace function public.legislative_public(p_city bigint,p_view text default 'overview',p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;run uuid;start_on date;end_on date;today date:=(now() at time zone 'America/Fortaleza')::date;
begin
  result=public.legislative_public_without_membership(p_city,p_view,p_filters);
  if p_view='directory' and result->>'state'='ready' then
    run=(result->'source'->>'run_id')::uuid;
    start_on=coalesce(nullif(p_filters->>'start','')::date,make_date((result->'source'->>'first_year')::integer,1,1));
    end_on=coalesce(nullif(p_filters->>'end','')::date,today);
    result=public.legislative_directory_membership(run,result,today);
    return public.legislative_directory_activity(p_city,run,result,start_on,end_on);
  end if;
  return result;
end $$;

notify pgrst,'reload schema';
commit;
