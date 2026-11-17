-- Hardening after the Supabase security advisor run on 2026-11-18.
--
-- 1. RLS helper functions move from `public` (exposed as /rest/v1/rpc/*) to a `private`
--    schema that PostgREST does not expose. Policies reference functions by OID, so they keep
--    working; functions whose bodies call the helpers by name are recreated below.
-- 2. Trigger functions are not callable by API roles.
-- 3. pgvector moves out of `public` into `extensions` (Supabase convention).

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

alter function public.current_role_name() set schema private;
alter function public.is_admin() set schema private;
alter function public.is_reviewer() set schema private;
alter function public.owns_profile(uuid) set schema private;
alter function public.teaches_profile(uuid) set schema private;
alter function public.can_write_learner_data(uuid) set schema private;
alter function public.teaches_class(uuid) set schema private;
alter function public.member_of_class(uuid) set schema private;

-- Helpers that call other helpers by name.
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_role_name() = 'admin', false)
$$;

create or replace function private.is_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_role_name() in ('reviewer', 'admin'), false)
$$;

-- Policies are evaluated as the calling role, so API roles need EXECUTE on the helpers.
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- Public RPCs and triggers that referenced public.<helper> by name.
create or replace function public.guard_role_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not private.is_admin() then
    -- One self-service exception: a fresh student account may become a teacher or parent
    -- during onboarding. Reviewer/admin can only be granted by an admin.
    if not (old.role = 'student' and new.role in ('teacher', 'parent') and new.id = auth.uid()) then
      raise exception 'role change not permitted' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function public.grant_consent(p_profile uuid, p_policy_version text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_profile(p_profile) then
    raise exception 'not your profile' using errcode = '42501';
  end if;
  insert into public.consents (profile_id, guardian_user_id, method, policy_version)
  values (p_profile, auth.uid(), 'account_holder_declaration', p_policy_version);
  update public.profiles set consent_status = 'granted' where id = p_profile;
end $$;

create or replace function public.revoke_consent(p_profile uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_profile(p_profile) then
    raise exception 'not your profile' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where profile_id = p_profile and revoked_at is null;
  update public.profiles set consent_status = 'revoked' where id = p_profile;
end $$;

create or replace function public.join_class(p_code text, p_profile uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  if not private.can_write_learner_data(p_profile) then
    raise exception 'profile not found or consent missing' using errcode = '42501';
  end if;
  select id into v_class from public.classes where join_code = upper(trim(p_code));
  if v_class is null then
    raise exception 'invalid class code' using errcode = 'P0002';
  end if;
  insert into public.class_members (class_id, profile_id) values (v_class, p_profile)
  on conflict do nothing;
  return v_class;
end $$;

create or replace function public.class_roster(p_class uuid)
returns table (profile_id uuid, nickname text, avatar text, grade_level smallint, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, p.grade_level, m.joined_at
  from public.class_members m
  join public.profiles p on p.id = m.profile_id
  join public.classes c on c.id = m.class_id
  where m.class_id = p_class and (c.teacher_id = auth.uid() or private.is_admin())
  order by p.nickname
$$;

-- Trigger functions: never callable through the API.
revoke execute on function public.guard_role_change(), public.handle_new_user(),
  public.guard_unreviewed_publish(), public.set_updated_at()
  from public, anon, authenticated;

create schema if not exists extensions;
alter extension vector set schema extensions;
