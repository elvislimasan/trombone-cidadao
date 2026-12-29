begin;

drop function public.legislative_matter_agenda(bigint,bigint);
create function public.legislative_matter_agenda(p_city bigint, p_matter bigint)
returns table(id bigint, session_id bigint, session_date text, source_url text, section text)
language sql stable security definer set search_path = ''
as $$
  select a.external_id, (a.payload->>'session_id')::bigint, session.payload->>'date', a.source_url, part.label
  from public.legislative_sources s
  cross join (values ('agenda', 'Ordem do dia'), ('expedient', 'Expediente')) part(kind, label)
  cross join lateral public.legislative_records(s.published_run_id, part.kind) a
  join lateral public.legislative_records(s.published_run_id, 'sessions') session
    on session.external_id = (a.payload->>'session_id')::bigint
  where s.city_id = p_city and s.enabled and (a.payload->>'matter_id')::bigint = p_matter
    and exists (select from public.legislative_run_items
      where run_id = s.published_run_id and kind = 'matters' and external_id = p_matter)
  order by session.payload->>'date' desc nulls last, session.external_id desc, part.kind, a.external_id desc;
$$;
revoke execute on function public.legislative_matter_agenda(bigint,bigint) from public;
grant execute on function public.legislative_matter_agenda(bigint,bigint) to anon, authenticated;

create or replace function public.notify_legislative_matter_followers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.published_run_id is null or not new.enabled or not exists (
    select from public.legislative_matter_follows where source_id = new.id
  ) then return new; end if;

  with changes as (
    select (v.payload->>'matter_id')::bigint matter_id,
      bool_or(next_item.kind in ('agenda', 'expedient')) as agenda,
      bool_or(next_item.kind = 'ballots') as ballot,
      bool_or(next_item.kind = 'norms') as norm
    from public.legislative_run_items next_item
    join public.legislative_versions v on v.id = next_item.version_id
    left join public.legislative_run_items previous on previous.run_id = old.published_run_id
      and previous.kind = next_item.kind and previous.external_id = next_item.external_id
    where next_item.run_id = new.published_run_id and next_item.kind in ('agenda', 'expedient', 'ballots', 'proceedings', 'norms')
      and next_item.version_id is distinct from previous.version_id
    group by (v.payload->>'matter_id')::bigint
  )
  insert into public.notifications(user_id, type, title, message, link, is_read, created_at)
  select f.user_id, 'legislative_matter_update',
    case when c.ballot then 'Votação registrada' when c.norm then 'Norma relacionada publicada'
      when c.agenda then 'Proposta na pauta' else 'Tramitação atualizada' end,
    left(coalesce(nullif(m.payload->>'summary', ''), 'Consulte a atualização e a fonte oficial no Radar Legislativo.'), 160),
    '/camara/' || new.city_id || '/materias/' || c.matter_id
      || case when c.ballot then '#votacoes' when c.norm then '#normas'
        when c.agenda then '#pauta' else '#tramitacao' end,
    false, now()
  from changes c join public.legislative_matter_follows f on f.source_id = new.id and f.matter_id = c.matter_id
  join public.legislative_run_items item on item.run_id = new.published_run_id
    and item.kind = 'matters' and item.external_id = c.matter_id
  join public.legislative_versions m on m.id = item.version_id;
  return new;
end;
$$;
revoke execute on function public.notify_legislative_matter_followers() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
