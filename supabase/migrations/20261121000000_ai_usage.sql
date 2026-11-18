-- Phase 4: daily AI allowance per learner (FR-AI-6, ADR-0011 as amended).
--
-- ai_usage_take() counts one AI request against today's allowance (calendar day in India) and
-- refuses once the limit is reached. One statement, so concurrent requests can't overshoot.
-- ai_usage_peek() reads today's count without taking one. Only the server (service_role) calls
-- them; learners read their own row through the existing usage_select policy.

create or replace function public.ai_usage_take(p_profile uuid, p_limit int)
returns table (allowed boolean, used int, ai_limit int)
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_used int;
begin
  if p_limit < 0 then
    raise exception 'limit must not be negative' using errcode = '22023';
  end if;
  insert into public.usage_limits (profile_id, day, ai_requests, ai_limit)
  values (p_profile, v_day, 1, p_limit)
  on conflict (profile_id, day) do update
    set ai_requests = public.usage_limits.ai_requests + 1, ai_limit = excluded.ai_limit
    where public.usage_limits.ai_requests < excluded.ai_limit
  returning public.usage_limits.ai_requests into v_used;

  if v_used is null then
    -- Already at the limit: nothing was updated.
    select u.ai_requests into v_used from public.usage_limits u
     where u.profile_id = p_profile and u.day = v_day;
    return query select false, coalesce(v_used, 0), p_limit;
  elsif v_used > p_limit then
    -- First request of the day with a zero limit.
    update public.usage_limits set ai_requests = ai_requests - 1
     where profile_id = p_profile and day = v_day;
    return query select false, v_used - 1, p_limit;
  else
    return query select true, v_used, p_limit;
  end if;
end $$;

create or replace function public.ai_usage_peek(p_profile uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select ai_requests from public.usage_limits
                    where profile_id = p_profile
                      and day = (now() at time zone 'Asia/Kolkata')::date), 0)
$$;

revoke execute on function public.ai_usage_take(uuid, int) from public, anon, authenticated;
revoke execute on function public.ai_usage_peek(uuid) from public, anon, authenticated;
grant execute on function public.ai_usage_take(uuid, int) to service_role;
grant execute on function public.ai_usage_peek(uuid) to service_role;
