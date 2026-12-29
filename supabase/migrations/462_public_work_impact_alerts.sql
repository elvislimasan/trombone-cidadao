alter table public.city_events
  add column work_id uuid references public.public_works(id) on delete set null;
create index city_events_work_idx on public.city_events(work_id, started_at desc) where work_id is not null;

create function public.check_city_event_work()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.work_id is not null and (
    new.type not in ('road_block', 'construction', 'traffic')
    or not exists (select from public.public_works w where w.id = new.work_id and w.city_id = new.city_id)
  ) then
    raise exception 'O aviso precisa ser sobre trânsito ou obras e pertencer à cidade da obra.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_city_event_work() from public, anon, authenticated;
create trigger city_event_work_integrity
before insert or update of work_id, city_id, type on public.city_events
for each row execute function public.check_city_event_work();

create function public.create_work_impact_event(
  p_work_id uuid, p_city_id bigint, p_type text, p_title text, p_areas jsonb,
  p_description text, p_severity text, p_started_at timestamptz, p_estimated_end_at timestamptz,
  p_source_name text, p_source_url text, p_notify boolean, p_status text, p_image_url text,
  p_image_path text, p_estimated_end_day_only boolean, p_source_button_label text,
  p_latitude double precision, p_longitude double precision, p_location_label text
)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  event_id bigint;
begin
  if not exists (select from public.public_works w where w.id = p_work_id and w.city_id = p_city_id) then
    raise exception 'Obra indisponível para esta cidade.' using errcode = '22023';
  end if;
  if p_type not in ('road_block', 'construction', 'traffic') or nullif(btrim(p_description), '') is null
    or p_started_at is null or p_status is distinct from 'active' then
    raise exception 'Informe o impacto, as áreas afetadas e um horário de início.' using errcode = '22023';
  end if;

  event_id := public.create_city_event(p_city_id, p_type, p_title, p_areas, p_description,
    p_severity, p_started_at, p_estimated_end_at, p_source_name, p_source_url, p_notify,
    p_status, p_image_url, p_image_path, p_estimated_end_day_only, p_source_button_label);
  update public.city_events set work_id = p_work_id, latitude = p_latitude, longitude = p_longitude,
    location_label = nullif(btrim(p_location_label), '') where id = event_id;

  if p_notify and (select status from public.city_events where id = event_id) = 'scheduled' then
    perform public.notify_city_event_audience(event_id, 'city_event', p_title,
      'Impacto programado. Consulte o horário e os trechos afetados.', auth.uid());
  end if;
  return event_id;
end;
$$;
revoke execute on function public.create_work_impact_event(uuid,bigint,text,text,jsonb,text,text,timestamptz,timestamptz,text,text,boolean,text,text,text,boolean,text,double precision,double precision,text)
from public, anon;
grant execute on function public.create_work_impact_event(uuid,bigint,text,text,jsonb,text,text,timestamptz,timestamptz,text,text,boolean,text,text,text,boolean,text,double precision,double precision,text)
to authenticated;

create function public.work_impact_alerts(p_work uuid)
returns table(id bigint, title text, type text, status text, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select e.id, e.title, e.type, e.status, e.started_at
  from public.city_events e join public.public_works w on w.id = e.work_id and w.city_id = e.city_id
  where e.work_id = p_work and e.status in ('scheduled','active','awaiting_confirmation','resolved','cancelled')
  order by (e.status in ('scheduled','active','awaiting_confirmation')) desc, e.started_at desc, e.id desc
  limit 20;
$$;
revoke execute on function public.work_impact_alerts(uuid) from public;
grant execute on function public.work_impact_alerts(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
