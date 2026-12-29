create index reports_public_recurrence_location_idx
on public.reports using gist ((location::extensions.geography))
where is_public and moderation_status = 'approved' and status = 'resolved' and location is not null;

create index reports_public_resolved_pole_idx
on public.reports(city_id, pole_id, category_id)
where is_public and moderation_status = 'approved' and status = 'resolved' and pole_id is not null;

create function public.report_recurrence_map(p_city bigint default null, p_category text default null)
returns table (
  id uuid, title text, address text, latitude double precision, longitude double precision,
  recorded_at timestamptz, previous_id uuid, previous_title text, previous_resolved_at timestamptz, match_kind text
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.title, r.address, extensions.st_y(r.location::extensions.geometry),
    extensions.st_x(r.location::extensions.geometry), r.created_at,
    previous.id, previous.title, previous.resolution_at, case when r.pole_id is null then 'nearby' else 'pole' end
  from public.reports r
  cross join lateral (
    select p.id, p.title, resolution.at as resolution_at
    from public.reports p
    cross join lateral (
      select coalesce((to_jsonb(p)->>'resolved_at')::timestamptz, (
        select max(u.created_at) from public.report_updates u
        where u.report_id = p.id and u.update_type = 'solved' and u.status = 'confirmed'
      )) as at
    ) resolution
    where p.city_id = r.city_id and p.id <> r.id and p.category_id = r.category_id
      and r.issue_type is not distinct from p.issue_type
      and p.is_public and p.moderation_status = 'approved' and p.status = 'resolved'
      and p.created_at < r.created_at and resolution.at < r.created_at
      and (
        (r.pole_id is not null and p.pole_id = r.pole_id)
        or (r.category_id::text <> 'iluminacao' and r.pole_id is null and p.pole_id is null
          and p.location is not null
          and extensions.st_dwithin(p.location::extensions.geography, r.location::extensions.geography, 20))
      )
    order by resolution.at desc, p.id
    limit 1
  ) previous
  where (p_city is null or r.city_id = p_city) and (p_category is null or r.category_id::text = p_category)
    and r.is_public and r.moderation_status = 'approved' and r.status in ('pending','in-progress','resolved')
    and r.location is not null and r.created_at >= now() - interval '12 months'
  order by r.created_at desc, r.id
  limit 100;
$$;
revoke execute on function public.report_recurrence_map(bigint,text) from public;
grant execute on function public.report_recurrence_map(bigint,text) to anon, authenticated;

notify pgrst, 'reload schema';
