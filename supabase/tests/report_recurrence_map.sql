-- Executar a partir da raiz em banco local vazio com PostGIS disponível.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create schema extensions;
create extension postgis with schema extensions;

create table public.reports (
  id uuid primary key, title text, address text, city_id bigint, category_id text,
  pole_id bigint, issue_type text, tree_id uuid, tree_service text,
  location extensions.geography, status text, is_public boolean, moderation_status text,
  created_at timestamptz, resolved_at timestamptz
);
create table public.report_updates (
  report_id uuid, update_type text, status text, created_at timestamptz
);

insert into public.reports
select lpad(n::text, 32, '0')::uuid, title, 'Rua da Praça', city_id, category_id,
  pole_id, issue_type, lpad(tree::text, 32, '0')::uuid, service,
  extensions.st_setsrid(extensions.st_makepoint(lng, -8.597),4326)::extensions.geography,
  status, is_public, 'approved', now() - created_days * interval '1 day',
  now() - resolved_days * interval '1 day'
from (values
  (1, 'Buraco junto da praça',       64, 'buracos',    null, null,            null, null, -38.57400, 'resolved', true, 60, 40),
  (2, 'Buraco em outro ponto',       64, 'buracos',    null, null,            null, null, -38.57408, 'pending',  true,  6, null),
  (3, 'Lâmpada apagada anterior',    64, 'iluminacao', 100,  'lamp_off',      null, null, -38.57400, 'resolved', true, 60, 40),
  (4, 'Lâmpada apagada novamente',   64, 'iluminacao', 100,  'lamp_off',      null, null, -38.57440, 'pending',  true,  6, null),
  (5, 'Fiação exposta no poste',     64, 'iluminacao', 100,  'exposed_wiring',null, null, -38.57400, 'pending',  true,  5, null),
  (6, 'Lâmpada de outro poste',      64, 'iluminacao', 101,  'lamp_off',      null, null, -38.57400, 'pending',  true,  4, null),
  (7, 'Relato interno mais recente',64, 'iluminacao', 100,  'lamp_off',      null, null, -38.57400, 'resolved', false, 35, 20),
  (8, 'Mesmo poste em outra cidade',65, 'iluminacao', 100,  'lamp_off',      null, null, -38.57400, 'pending',  true,  3, null),
  (9, 'Relato anterior de poda',     64, 'poda',       null, null,            1000, 'poda', -38.57400, 'resolved', true,  55, null),
  (10,'Poda da mesma árvore',       64, 'poda',       null, null,            1000, 'poda', -38.57408, 'pending',  true,   5, null),
  (11,'Poda de outra árvore',       64, 'poda',       null, null,            1001, 'poda', -38.57408, 'pending',  true,   5, null),
  (12,'Vistoria da mesma árvore',   64, 'poda',       null, null,            1000, 'vistoria', -38.57408, 'pending', true, 5, null),
  (13,'Defeito genérico anterior',  64, 'iluminacao', 100,  'other',         null, null, -38.57400, 'resolved', true, 60, 40),
  (14,'Defeito genérico novo',      64, 'iluminacao', 100,  'other',         null, null, -38.57400, 'pending',  true,  5, null),
  (15,'Registrado antes da solução',64,'iluminacao', 100,  'lamp_off',      null, null, -38.57400, 'pending',  true, 41, null)
) as fixture(n,title,city_id,category_id,pole_id,issue_type,tree,service,lng,status,is_public,created_days,resolved_days);

insert into public.report_updates
values (lpad('9',32,'0')::uuid, 'solved', 'confirmed', now() - interval '30 days');

\i supabase/migrations/463_report_recurrence_map.sql
do $$ begin
  if not exists(select 1 from public.report_recurrence_map(64,'buracos') where match_kind = 'nearby') then
    raise exception 'O cenário de teste precisa reproduzir a associação indevida por distância.';
  end if;
end $$;

\i supabase/migrations/464_report_recurrence_same_asset.sql
\i supabase/migrations/468_report_recurrence_pending_resolution.sql
\i supabase/migrations/470_report_recurrence_count.sql
update public.reports set status = 'pending_resolution' where title = 'Lâmpada apagada novamente';
set role anon;
do $$ declare matches text[]; begin
  select array_agg(r.title || ' ← ' || r.previous_title || ' (' || match_kind || ')' order by match_kind)
  into matches from public.report_recurrence_map(64,null) r;
  if matches is distinct from array[
    'Lâmpada apagada novamente ← Lâmpada apagada anterior (pole)',
    'Poda da mesma árvore ← Relato anterior de poda (tree)'
  ] then
    raise exception 'Associações incorretas: %', matches;
  end if;
  if (select count(*) from public.report_recurrence_map(64,'poda')) <> 1
    or exists(select 1 from public.report_recurrence_map(64,'buracos'))
    or exists(select 1 from public.report_recurrence_map(65,null)) then
    raise exception 'O recorte por categoria ou cidade retornou relatos indevidos.';
  end if;
  if public.report_recurrence_count(64) <> 2
    or public.report_recurrence_count(64,'poda') <> 1
    or public.report_recurrence_count(65) <> 0
    or public.report_recurrence_count(64,null,current_date - 10,current_date - 7) <> 0
    or has_function_privilege('public.report_recurrence_matches(bigint,text,date,date)', 'EXECUTE') then
    raise exception 'Contagem, recorte ou permissão de acesso inválidos.';
  end if;
end $$;
reset role;

insert into public.reports
select lpad(n::text, 32, '0')::uuid, 'Novo relato ' || n, address, city_id, category_id,
  pole_id, issue_type, tree_id, tree_service, location, status, is_public,
  moderation_status, created_at, resolved_at
from public.reports cross join generate_series(100,200) as n
where id = lpad('4',32,'0')::uuid;

set role anon;
do $$ begin
  if public.report_recurrence_count(64) <> 103
    or (select count(*) from public.report_recurrence_map(64,null)) <> 100 then
    raise exception 'O total deve incluir todos os registros, mesmo acima do limite do mapa.';
  end if;
end $$;
reset role;
rollback;
