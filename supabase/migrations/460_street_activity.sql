create table public.public_work_schedule_changes (
  id bigint generated always as identity primary key,
  work_id uuid not null references public.public_works(id) on delete cascade,
  changed_at timestamptz not null default now()
);

alter table public.public_work_schedule_changes enable row level security;
revoke all on public.public_work_schedule_changes from public, anon, authenticated;
create index public_work_schedule_changes_work_idx
  on public.public_work_schedule_changes(work_id, changed_at desc);

create function public.record_public_work_schedule_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.public_work_schedule_changes(work_id) values (new.id);
  return new;
end;
$$;
revoke execute on function public.record_public_work_schedule_change() from public, anon, authenticated;

create trigger public_work_schedule_changed
after update of predicted_start_date, expected_end_date on public.public_works
for each row when (old.predicted_start_date is distinct from new.predicted_start_date
  or old.expected_end_date is distinct from new.expected_end_date)
execute function public.record_public_work_schedule_change();

create function public.street_activity(p_street uuid, p_since timestamptz default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with scope as materialized (
    select s.id, s.bairro_id, s.city_id, public.get_street_focus(s.id) as focus,
      greatest(least(coalesce(p_since, now() - interval '7 days'), now()), now() - interval '90 days') as since
    from public.pavement_streets s where s.id = p_street
  ), reports as materialized (
    select r.id, r.title, r.status, r.created_at,
      coalesce((to_jsonb(r)->>'resolved_at')::timestamptz, confirmation.at) as resolution_at
    from scope s
    cross join lateral jsonb_array_elements_text(s.focus->'report_ids') matching(id)
    join public.reports r on r.id = matching.id::uuid and r.city_id = s.city_id
    left join lateral (
      select max(u.created_at) as at from public.report_updates u
      where u.report_id = r.id and u.update_type = 'solved' and u.status = 'confirmed'
    ) confirmation on r.status = 'resolved'
    where r.is_public and r.moderation_status = 'approved' and r.status <> 'duplicate'
  ), work_dates as (
    select w.id, w.title, greatest(w.last_update, schedule.at) as at,
      case when schedule.at > s.since then 'work_schedule' else 'work_update' end as kind
    from scope s
    cross join lateral jsonb_array_elements_text(s.focus->'work_ids') matching(id)
    join public.public_works w on w.id = matching.id::uuid and w.city_id = s.city_id
    left join lateral (
      select max(c.changed_at) as at from public.public_work_schedule_changes c where c.work_id = w.id
    ) schedule on true
  ), changes as materialized (
    select 'report_new' as kind, r.title, '/bronca/' || r.id as href, r.created_at as at
    from reports r cross join scope s where r.created_at > s.since
    union all
    select 'report_resolved', r.title, '/bronca/' || r.id, r.resolution_at
    from reports r cross join scope s where r.status = 'resolved' and r.resolution_at > s.since
    union all
    select w.kind, w.title, '/obras-publicas/' || w.id, w.at
    from work_dates w cross join scope s where w.at > s.since
    union all
    select 'city_alert', e.title, '/agora/' || e.id, e.updated_at
    from scope s join public.city_events e on e.city_id = s.city_id
    where e.status in ('scheduled', 'active', 'awaiting_confirmation', 'resolved', 'cancelled')
      and e.updated_at > s.since
      and exists (
        select from public.city_event_areas a where a.city_event_id = e.id
          and (a.area_type = 'city' or (a.area_type = 'street' and a.area_id = s.id)
            or (a.area_type = 'neighborhood' and a.area_id = s.bairro_id))
      )
  )
  select jsonb_build_object(
    'since', s.since, 'through', now(), 'approximate', not coalesce((s.focus->>'preciso')::boolean, false),
    'total', (select count(*) from changes),
    'counts', (select coalesce(jsonb_object_agg(kind, total), '{}'::jsonb) from (
      select kind, count(*) total from changes group by kind
    ) totals),
    'items', (select coalesce(jsonb_agg(to_jsonb(item) order by item.at desc, item.href, item.kind), '[]'::jsonb)
      from (select * from changes order by at desc, href, kind limit 30) item)
  ) from scope s;
$$;
revoke execute on function public.street_activity(uuid,timestamptz) from public;
grant execute on function public.street_activity(uuid,timestamptz) to anon, authenticated;

create table public.street_digest_subscriptions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  street_id uuid not null references public.pavement_streets(id) on delete cascade,
  last_week date,
  primary key (user_id, street_id)
);
alter table public.street_digest_subscriptions enable row level security;
revoke all on public.street_digest_subscriptions from public, anon, authenticated;
grant select on public.street_digest_subscriptions to authenticated;
create policy street_digest_own on public.street_digest_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

create function public.set_street_digest(p_street uuid, p_enabled boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Entre para configurar o aviso.' using errcode = '42501'; end if;
  if p_enabled then
    if not exists (select from pg_extension where extname = 'pg_cron') then
      raise exception 'O aviso semanal está indisponível neste momento.';
    end if;
    if not exists (select from cron.job where jobname = 'street-weekly-digests') then
      perform cron.schedule('street-weekly-digests', '0 11 * * 1', 'select public.send_street_weekly_digests();');
    end if;
    insert into public.street_digest_subscriptions(user_id, street_id) values (viewer, p_street)
    on conflict do nothing;
  else
    delete from public.street_digest_subscriptions where user_id = viewer and street_id = p_street;
  end if;
  return p_enabled;
end;
$$;
revoke execute on function public.set_street_digest(uuid,boolean) from public, anon;
grant execute on function public.set_street_digest(uuid,boolean) to authenticated;

create function public.send_street_weekly_digests()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  week date := date_trunc('week', now() at time zone 'America/Fortaleza')::date;
begin
  if not pg_try_advisory_xact_lock(hashtext('street-weekly-digests')) then return; end if;
  with due as materialized (
    update public.street_digest_subscriptions set last_week = week
      where last_week is null or last_week < week returning user_id, street_id
  ), digests as materialized (
    select street_id, (public.street_activity(street_id, now() - interval '7 days')->>'total')::integer total
    from (select distinct street_id from due) streets
  )
  insert into public.notifications(user_id, type, title, message, link, is_read, created_at)
  select d.user_id, 'street_weekly_digest', 'Novidades na sua rua',
    format('%s: %s %s na última semana.', s.name, g.total, case when g.total = 1 then 'mudança' else 'mudanças' end),
    '/mapa-pavimentacao/rua/' || d.street_id || '?atividade=semana#atividade-da-rua', false, now()
  from due d join public.pavement_streets s on s.id = d.street_id
    join digests g on g.street_id = d.street_id
  where g.total > 0;
end;
$$;
revoke execute on function public.send_street_weekly_digests() from public, anon, authenticated;
grant execute on function public.send_street_weekly_digests() to service_role;

do $$
begin
  if exists (select from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('street-weekly-digests', '0 11 * * 1', 'select public.send_street_weekly_digests();');
  end if;
end;
$$;

notify pgrst, 'reload schema';
