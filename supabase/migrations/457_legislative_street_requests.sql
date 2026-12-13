begin;

create function public.legislative_street_requests(p_street uuid, p_page integer default 1)
returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  with catalog as materialized (
    select s.id source_id, r.id run_id, st.city_id,
      array_prepend(st.name, st.informal_names) names
    from public.pavement_streets st
    join public.legislative_sources s on s.city_id=st.city_id and s.enabled
    join public.legislative_runs r on r.id=s.published_run_id and r.status='published'
    where st.id=p_street
  ), street_keys as materialized (
    select distinct public.legislative_text(n.name) name
    from catalog c cross join lateral unnest(c.names) n(name)
    where public.legislative_text(n.name)<>''
  ), namesakes as materialized (
    -- Include aliases in the ambiguity check, even when the official name differs.
    select distinct st.id, k.name, st.bairro_id, st.ceps
    from catalog c
    join public.pavement_streets st on st.city_id=c.city_id
    cross join lateral unnest(array_prepend(st.name, st.informal_names)) n(name)
    join street_keys k on k.name=public.legislative_text(n.name)
  ), candidates as (
    select m.id, m.data, m.type_data, m.source_url, m.authors,
      review.has_link, review.matches_street,
      public.legislative_text(coalesce(nullif(m.annotation->>'location_label',''),
        m.data->'territory'->>'street')) street_key,
      public.legislative_text(case when nullif(m.annotation->>'location_label','') is not null
        then m.annotation->>'neighborhood'
        else coalesce(nullif(m.annotation->>'neighborhood',''),m.data->'territory'->>'neighborhood')
      end) neighborhood_key
    from catalog c cross join lateral public.legislative_matter_rows(c.run_id) m
    cross join lateral (
      select count(*)>0 has_link, coalesce(bool_or(st.id=p_street),false) matches_street
      from (
        select l.street_id from public.legislative_related_records l
        where l.source_id=c.source_id and l.matter_id=m.id and l.version_hash=m.hash and l.street_id is not null
        union all
        select (m.annotation->>'street_id')::uuid
      ) link
      join public.pavement_streets st on st.id=link.street_id and st.city_id=c.city_id
    ) review
    where upper(m.type_data->>'abbreviation') in ('PPROV','IND','ICD','REQ','REQU')
      and m.data->>'group_key' not in ('homenagens','leis')
      and exists (select 1 from jsonb_array_elements(m.authors) a where a->>'parliamentarian_id' is not null)
  ), matches as materialized (
    -- A reviewed link for this version takes precedence over name matching.
    select m.* from candidates m
    where m.matches_street or (not m.has_link and exists (
      select 1 from namesakes st
      where st.name=m.street_key
        and (m.neighborhood_key='' or exists (
          select 1 from public.bairros b
          where b.city_id=(select city_id from catalog)
            and public.legislative_text(b.name)=m.neighborhood_key
            and (b.id=st.bairro_id or st.ceps @> jsonb_build_array(jsonb_build_object('bairro_id',b.id)))
        ))
      having count(*)=1 and bool_or(st.id=p_street)
    ))
  ), pagination as (
    select count(*) total,
      greatest(1, least(coalesce(p_page,1), (count(*)+5)/6)) page
    from matches
  ), page_items as (
    select * from matches
    order by data->>'presented_on' desc nulls last, id desc
    limit 6 offset (select (page-1)*6 from pagination)
  ), cards as (
    select m.id, m.source_url, m.data->>'number' as number, m.data->>'year' as year,
      m.data->>'presented_on' presented_on, m.data->>'summary' summary, m.data->>'group_key' group_key,
      m.type_data->>'name' type_name,
      case when m.matches_street then 'reviewed' else 'name' end association,
      (
        select jsonb_agg(to_jsonb(person) order by person.name, person.id)
        from (
          select distinct on (a->>'parliamentarian_id')
            (a->>'parliamentarian_id')::bigint id,
            coalesce(nullif(p.payload->>'parliamentary_name',''),nullif(a->>'name',''),
              nullif(p.payload->>'name','')) name,
            coalesce(nullif(profile.photo_url,''),nullif(p.payload->>'photo_url','')) photo_url
          from jsonb_array_elements(m.authors) a
          left join public.legislative_records(c.run_id,'parliamentarians') p
            on p.external_id=(a->>'parliamentarian_id')::bigint
          left join public.councilors profile on profile.id=(a->>'councilor_id')::uuid and profile.city_id=c.city_id
          where a->>'parliamentarian_id' is not null
          order by a->>'parliamentarian_id', (a->>'id')::bigint
        ) person
      ) authors
    from page_items m cross join catalog c
  )
  select jsonb_build_object('total',p.total,'page',p.page,'page_size',6,'requests',
    coalesce((select jsonb_agg(to_jsonb(cards) order by presented_on desc nulls last,id desc) from cards),'[]'))
  from pagination p
$$;

revoke all on function public.legislative_street_requests(uuid,integer) from public;
grant execute on function public.legislative_street_requests(uuid,integer) to anon,authenticated,service_role;

notify pgrst,'reload schema';
commit;
