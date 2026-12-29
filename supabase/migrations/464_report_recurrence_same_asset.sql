-- Proximidade não identifica a ocorrência. Compare registros do mesmo item
-- com tipo de defeito ou serviço específico e resolução anterior ao novo relato.
create or replace function public.report_recurrence_map(p_city bigint default null, p_category text default null)
returns table (
  id uuid, title text, address text, latitude double precision, longitude double precision,
  recorded_at timestamptz, previous_id uuid, previous_title text, previous_resolved_at timestamptz, match_kind text
)
language sql stable security definer set search_path = ''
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
    and r.is_public and r.moderation_status = 'approved' and r.status in ('pending','in-progress','resolved')
    and r.location is not null and r.created_at >= now() - interval '12 months'
    and (
      (r.category_id = 'iluminacao' and r.pole_id is not null
        and nullif(btrim(r.issue_type), '') not in ('other', 'no_identifier', 'ilumina_pe'))
      or (r.category_id = 'poda' and r.tree_id is not null and r.tree_service is not null)
    )
  order by r.created_at desc, r.id
  limit 100;
$$;

create index if not exists reports_public_resolved_tree_recurrence_idx
on public.reports(city_id, tree_id, category_id, tree_service)
where is_public and moderation_status = 'approved' and status = 'resolved' and tree_id is not null;

drop index if exists public.reports_public_recurrence_location_idx;

notify pgrst, 'reload schema';
