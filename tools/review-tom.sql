-- Executar somente com acesso administrativo, via supabase db query --read-only.
-- Contagens acumuladas por padrão. A data indica a última ocorrência, não o início do período.
with sinais as (
  select last_seen_on, topic, occurrences, question_sample,
    case
      when reason = 'clarification' and question_sample like 'revisao dado contestado %' then 'Conferir dado'
      when reason = 'clarification' and question_sample like 'revisao intencao %' then 'Rever interpretação'
      when reason = 'no_match' then 'Rever busca sem resultado'
      when reason = 'out_of_scope' then 'Avaliar cobertura'
      else 'Rever esclarecimento'
    end as revisao
  from public.tom_unanswered_questions
  where city_id = 64
)
select revisao, topic as tema, question_sample as padrao, occurrences as ocorrencias,
       last_seen_on as ultima_ocorrencia
from sinais
order by (revisao = 'Conferir dado') desc, occurrences desc, last_seen_on desc, topic, question_sample
limit 50;
