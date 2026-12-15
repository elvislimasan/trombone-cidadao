-- Tipo próprio para os serviços do programa Ilumina PE.
--
-- A licitação de 2026 foi importada como iluminação do tipo `other`
-- (scripts/import-lighting-service-requests.mjs). Para verificar a execução
-- era preciso garimpar pelo título. Com `ilumina_pe`, a página de iluminação
-- filtra e gera o relatório de verificação, e as próximas licitações entram
-- já com o tipo certo.
--
-- reports.issue_type é text e iluminação não tem check de catálogo (só esgoto,
-- migração 273). Só reclassifica o que o importador gravou: título e ponto de
-- referência com o prefixo do projeto, criado pela prefeitura, ainda `other`.
-- Rodar de novo não altera nada.

update public.reports
set issue_type = 'ilumina_pe'
where category_id = 'iluminacao'
  and issue_type = 'other'
  and created_by_municipality is not null
  and title like 'Ilumina PE — %'
  and reference_point like 'Projeto Ilumina PE;%';

create index if not exists reports_city_issue_type_idx
  on public.reports (city_id, category_id, issue_type);
