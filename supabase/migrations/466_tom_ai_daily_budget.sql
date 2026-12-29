-- One shared reservation counter per UTC day across all Tom Edge instances.
create table public.tom_ai_daily_usage (
  day date primary key,
  requests integer not null check (requests > 0)
);
alter table public.tom_ai_daily_usage enable row level security;
revoke all on public.tom_ai_daily_usage from public, anon, authenticated;

create function public.reserve_tom_ai_request(p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_limit is null or p_limit not between 1 and 200 then return false; end if;
  insert into public.tom_ai_daily_usage as usage(day, requests)
    values ((now() at time zone 'UTC')::date, 1)
    on conflict (day) do update set requests = usage.requests + 1
    where usage.requests < p_limit;
  return found;
end;
$$;
revoke all on function public.reserve_tom_ai_request(integer) from public, anon, authenticated;
grant execute on function public.reserve_tom_ai_request(integer) to service_role;
