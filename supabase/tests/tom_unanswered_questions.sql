begin;

do $$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if has_table_privilege(api_role, 'public.tom_unanswered_questions', 'select, insert, update, delete') then
      raise exception 'Direct access for %', api_role;
    end if;
    if has_function_privilege(api_role, 'public.record_tom_unanswered_question(integer,text,text,text)', 'execute')
        is distinct from (api_role = 'service_role') then
      raise exception 'Unexpected recorder permission for %', api_role;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.tom_unanswered_questions'::regclass) then
    raise exception 'Coverage data needs row level security';
  end if;
  if not exists (
    select 1 from cron.job
    where jobname = 'tom-unanswered-questions-retention' and active and command like '%current_date - 90%'
  ) then
    raise exception 'Missing retention job';
  end if;
end
$$;

set local role service_role;
select public.record_tom_unanswered_question(64, 'guia', 'clarification', 'escola … escola … escola … escola');
select public.record_tom_unanswered_question(64, 'guia', 'clarification', 'escola … escola … escola … escola');
reset role;

do $$
begin
  if not exists (
    select 1 from public.tom_unanswered_questions
    where city_id = 64 and topic = 'guia' and reason = 'clarification'
      and question_sample = 'escola … escola … escola … escola' and occurrences = 2 and last_seen_on = current_date
  ) then
    raise exception 'Identical samples should increment the existing group';
  end if;
end
$$;

rollback;
