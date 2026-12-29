create table public.tom_unanswered_questions (
  city_id integer not null check (city_id = 64),
  topic text not null check (topic in ('todos', 'obras', 'broncas', 'peticoes', 'guia')),
  reason text not null check (reason in ('clarification', 'out_of_scope', 'no_match')),
  question_sample text not null check (
    char_length(question_sample) between 3 and 240 and question_sample ~ '^[a-z …]+$'
  ),
  occurrences bigint not null default 1 check (occurrences > 0),
  last_seen_on date not null default current_date,
  primary key (city_id, topic, reason, question_sample)
);

create index tom_unanswered_questions_last_seen_idx on public.tom_unanswered_questions (last_seen_on);
alter table public.tom_unanswered_questions enable row level security;
revoke all on table public.tom_unanswered_questions from public, anon, authenticated, service_role;

create function public.record_tom_unanswered_question(p_city_id integer, p_topic text, p_reason text, p_sample text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.tom_unanswered_questions as questions (city_id, topic, reason, question_sample)
  values (p_city_id, p_topic, p_reason, p_sample)
  on conflict (city_id, topic, reason, question_sample)
  do update set occurrences = questions.occurrences + 1, last_seen_on = current_date;
$$;

revoke all on function public.record_tom_unanswered_question(integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_tom_unanswered_question(integer, text, text, text) to service_role;

select cron.schedule(
  'tom-unanswered-questions-retention',
  '24 4 * * *',
  'delete from public.tom_unanswered_questions where last_seen_on <= current_date - 90'
);

notify pgrst, 'reload schema';
