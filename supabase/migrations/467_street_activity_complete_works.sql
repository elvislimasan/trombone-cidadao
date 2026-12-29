begin;

create or replace function public.street_activity(p_street uuid, p_since timestamptz default null)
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
    join public.public_works w on w.id = matching.id::uuid and w.city_id = s.city_id and w.is_complete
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

notify pgrst, 'reload schema';
commit;
