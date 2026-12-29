-- Fonte compartilhada entre as ocorr?ncias exibidas no mapa e a contagem completa.
create function public.report_recurrence_matches(p_city bigint, p_category text, p_from date, p_to date)
returns table (
  id uuid, title text, address text, latitude double precision, longitude double precision,
  recorded_at timestamptz, previous_id uuid, previous_title text, previous_resolved_at timestamptz, match_kind text
)
language sql stable set search_path = ''
as $$
  select r.id, r.title, r.address, extensions.st_y(r.location::extensions.geometry),
    extensions.st_x(r.location::extensions.geometry), r.created_at,
    previous.id, previous.title, previous.resolution_at,
    case when r.category_id = 'iluminacao' then 'pole' else 'tree' end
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
      and p.is_public and p.moderation_status = 'approved' and p.status = 'resolved'
      and p.created_at < r.created_at and resolution.at < r.created_at
      and (
        (r.category_id = 'iluminacao' and p.pole_id = r.pole_id and p.issue_type = r.issue_type)
        or (r.category_id = 'poda' and p.tree_id = r.tree_id and p.tree_service = r.tree_service)
      )
    order by resolution.at desc, p.id
    limit 1
  ) previous
  where (p_city is null or r.city_id = p_city) and (p_category is null or r.category_id::text = p_category)
    and r.is_public and r.moderation_status = 'approved' and r.status in ('pending','in-progress','pending_resolution','resolved')
    and r.location is not null and r.created_at >= now() - interval '12 months'
    and (p_from is null or r.created_at >= (p_from::timestamp at time zone 'America/Fortaleza'))
    and (p_to is null or r.created_at < ((p_to + 1)::timestamp at time zone 'America/Fortaleza'))
    and (
      (r.category_id = 'iluminacao' and r.pole_id is not null
        and nullif(btrim(r.issue_type), '') not in ('other', 'no_identifier', 'ilumina_pe'))
      or (r.category_id = 'poda' and r.tree_id is not null and r.tree_service is not null)
    );
$$;
revoke all on function public.report_recurrence_matches(bigint, text, date, date) from public, anon, authenticated;

create or replace function public.report_recurrence_map(p_city bigint default null, p_category text default null)
returns table (
  id uuid, title text, address text, latitude double precision, longitude double precision,
  recorded_at timestamptz, previous_id uuid, previous_title text, previous_resolved_at timestamptz, match_kind text
)
language sql stable security definer set search_path = ''
as $$
  select *
  from public.report_recurrence_matches(p_city, p_category, null, null)
  order by recorded_at desc, id
  limit 100;
$$;

create function public.report_recurrence_count(
  p_city bigint, p_category text default null, p_from date default null, p_to date default null
)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*)
  from public.report_recurrence_matches(p_city, p_category, p_from, p_to)
  where p_city is not null;
$$;
revoke all on function public.report_recurrence_count(bigint, text, date, date) from public;
grant execute on function public.report_recurrence_count(bigint, text, date, date) to anon, authenticated;

notify pgrst, 'reload schema';
