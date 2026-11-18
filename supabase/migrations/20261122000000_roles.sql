-- Phase 6: roles (FR-ROLE). Teacher classes and assignments, opt-in Class Board, parent weekly
-- summary, admin overview, and an audit trail for role changes.
--
-- Everything a teacher sees about a learner goes through the existing RLS helpers
-- (private.teaches_class / teaches_profile), so a teacher sees only learners in their own classes,
-- and only after the learner's guardian gave consent (a profile without consent cannot join).

-- ---------------------------------------------------------------------------
-- Assignments: a teacher asks a class to practise some concepts.
-- ---------------------------------------------------------------------------
create table public.assignments (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  chapter_key  text check (char_length(chapter_key) <= 120),
  concept_ids  uuid[] not null check (cardinality(concept_ids) between 1 and 50),
  due_on       date,
  created_by   uuid not null default auth.uid() references public.users (id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index assignments_class_idx on public.assignments (class_id, created_at desc);
alter table public.assignments enable row level security;
alter table public.assignments force row level security;

create policy assignments_teacher_all on public.assignments for all to authenticated
  using (private.teaches_class(class_id) or private.is_admin())
  with check ((private.teaches_class(class_id) and created_by = auth.uid()) or private.is_admin());
create policy assignments_member_select on public.assignments for select to authenticated
  using (private.member_of_class(class_id));
grant select, insert, update, delete on public.assignments to authenticated;
grant all on public.assignments to service_role;

-- ---------------------------------------------------------------------------
-- Classes
-- ---------------------------------------------------------------------------

-- Create a class with a fresh join code. Only teachers and admins.
create or replace function public.create_class(p_name text, p_grade smallint default null)
returns public.classes language plpgsql security definer set search_path = '' as $$
declare v public.classes;
begin
  if coalesce(private.current_role_name(), '') not in ('teacher', 'admin') then
    raise exception 'only teachers can create classes' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'class name is required' using errcode = '22023';
  end if;
  loop
    begin
      insert into public.classes (teacher_id, name, join_code, grade_level)
      values (auth.uid(), trim(p_name), public.generate_join_code(), p_grade)
      returning * into v;
      return v;
    exception when unique_violation then
      -- Two classes drew the same code at once; draw again.
    end;
  end loop;
end $$;

-- A new join code, e.g. after the old one was shared too widely. Existing members stay.
create or replace function public.new_join_code(p_class uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not (private.teaches_class(p_class) or private.is_admin()) then
    raise exception 'not your class' using errcode = '42501';
  end if;
  loop
    begin
      update public.classes set join_code = public.generate_join_code()
       where id = p_class returning join_code into v_code;
      return v_code;
    exception when unique_violation then
    end;
  end loop;
end $$;

-- One row per learner in the class: activity in the last 7 days (India time).
create or replace function public.class_progress(p_class uuid)
returns table (
  profile_id uuid, nickname text, avatar text, grade_level smallint, joined_at timestamptz,
  last_active timestamptz, answered_7d int, correct_7d int, xp_7d int,
  concepts_practised int, concepts_mastered int
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, p.grade_level, m.joined_at,
         (select max(a.answered_at) from public.attempts a where a.profile_id = p.id),
         (select count(*)::int from public.attempts a
           where a.profile_id = p.id and a.answered_at >= now() - interval '7 days'),
         (select count(*)::int from public.attempts a
           where a.profile_id = p.id and a.correct and a.answered_at >= now() - interval '7 days'),
         (select coalesce(sum(x.amount), 0)::int from public.xp_events x
           where x.profile_id = p.id and x.at >= now() - interval '7 days'),
         (select count(*)::int from public.mastery k where k.profile_id = p.id),
         (select count(*)::int from public.mastery k where k.profile_id = p.id and k.p_known >= 0.95)
    from public.class_members m
    join public.profiles p on p.id = m.profile_id
   where m.class_id = p_class and (private.teaches_class(p_class) or private.is_admin())
   order by p.nickname
$$;

-- Per learner: answers given to an assignment's concepts since it was set.
create or replace function public.assignment_progress(p_assignment uuid)
returns table (profile_id uuid, answered int, correct int, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.profile_id,
         count(a.id)::int,
         count(a.id) filter (where a.correct)::int,
         max(a.answered_at)
    from public.assignments s
    join public.class_members m on m.class_id = s.class_id
    left join public.questions q on q.concept_id = any (s.concept_ids)
    left join public.attempts a
      on a.profile_id = m.profile_id and a.question_id = q.id and a.answered_at >= s.created_at
   where s.id = p_assignment and (private.teaches_class(s.class_id) or private.is_admin())
   group by m.profile_id
$$;

-- ---------------------------------------------------------------------------
-- Class Board (opt-in, class only; FR-GAME). Shows XP this week of members who opted in.
-- Visible to the class teacher and to members; never exposes profile ids of other children.
-- `is_mine` marks the caller's own learner `p_profile`.
-- ---------------------------------------------------------------------------
create or replace function public.class_board(p_class uuid, p_profile uuid default null)
returns table (nickname text, avatar text, xp_7d int, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  select p.nickname, p.avatar,
         (select coalesce(sum(x.amount), 0)::int from public.xp_events x
           where x.profile_id = p.id and x.at >= now() - interval '7 days') as xp,
         p.id = p_profile and p.account_id = auth.uid()
    from public.class_members m
    join public.profiles p on p.id = m.profile_id
   where m.class_id = p_class
     and p.leaderboard_opt_in
     and (private.member_of_class(p_class) or private.teaches_class(p_class) or private.is_admin())
   order by xp desc, p.nickname
$$;

-- Classes a learner belongs to, with the teacher's display name.
create or replace function public.my_classes(p_profile uuid)
returns table (class_id uuid, name text, teacher_name text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, coalesce(u.display_name, ''), m.joined_at
    from public.class_members m
    join public.classes c on c.id = m.class_id
    join public.users u on u.id = c.teacher_id
   where m.profile_id = p_profile and private.owns_profile(p_profile)
   order by m.joined_at
$$;

-- ---------------------------------------------------------------------------
-- Parent: one learner's last 7 days, for the account that owns the profile.
-- ---------------------------------------------------------------------------
create or replace function public.learner_week(p_profile uuid)
returns table (
  active_days int, answered int, correct int, xp int, lessons int,
  concepts_mastered int, mastered_ids uuid[], weak_ids uuid[]
)
language sql stable security definer set search_path = '' as $$
  select
    (select count(distinct (a.answered_at at time zone 'Asia/Kolkata')::date)::int
       from public.attempts a where a.profile_id = p_profile and a.answered_at >= now() - interval '7 days'),
    (select count(*)::int from public.attempts a
      where a.profile_id = p_profile and a.answered_at >= now() - interval '7 days'),
    (select count(*)::int from public.attempts a
      where a.profile_id = p_profile and a.correct and a.answered_at >= now() - interval '7 days'),
    (select coalesce(sum(x.amount), 0)::int from public.xp_events x
      where x.profile_id = p_profile and x.at >= now() - interval '7 days'),
    (select count(*)::int from public.xp_events x
      where x.profile_id = p_profile and x.reason = 'lesson' and x.at >= now() - interval '7 days'),
    (select count(*)::int from public.mastery k where k.profile_id = p_profile and k.p_known >= 0.95),
    (select coalesce(array_agg(k.concept_id order by k.updated_at desc), '{}')
       from public.mastery k
      where k.profile_id = p_profile and k.p_known >= 0.95 and k.updated_at >= now() - interval '7 days'),
    (select coalesce(array_agg(k.concept_id order by k.p_known), '{}')
       from public.mastery k
      where k.profile_id = p_profile and k.p_known < 0.4 and k.n_attempts >= 3)
  where private.owns_profile(p_profile) or private.is_admin()
$$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'users_by_role', (select coalesce(jsonb_object_agg(role, n), '{}') from
                       (select role, count(*) n from public.users where deleted_at is null group by role) r),
    'profiles', (select count(*) from public.profiles),
    'profiles_consented', (select count(*) from public.profiles where consent_status = 'granted'),
    'classes', (select count(*) from public.classes),
    'attempts_7d', (select count(*) from public.attempts where answered_at >= now() - interval '7 days'),
    'active_learners_7d', (select count(distinct profile_id) from public.attempts
                            where answered_at >= now() - interval '7 days'),
    'ai_requests_today', (select coalesce(sum(ai_requests), 0) from public.usage_limits
                           where day = (now() at time zone 'Asia/Kolkata')::date),
    'ai_requests_7d', (select coalesce(sum(ai_requests), 0) from public.usage_limits
                        where day > (now() at time zone 'Asia/Kolkata')::date - 7),
    'ai_by_model_7d', (select coalesce(jsonb_agg(jsonb_build_object(
                          'model', model, 'answers', n, 'tokens_in', ti, 'tokens_out', tout)), '[]')
                        from (select coalesce(model, 'unknown') model, count(*) n,
                                     coalesce(sum(tokens_in), 0) ti, coalesce(sum(tokens_out), 0) tout
                                from public.messages
                               where role = 'assistant' and created_at >= now() - interval '7 days'
                               group by 1 order by 2 desc) m),
    'feedback_7d', (select count(*) from public.feedback where created_at >= now() - interval '7 days'),
    'reports_7d', (select count(*) from public.feedback
                    where report_reason is not null and created_at >= now() - interval '7 days'),
    'review_open', (select count(*) from public.review_queue where state = 'open')
  );
end $$;

-- Role changes are recorded (who, whose, from, to).
create or replace function public.audit_role_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, detail)
    values (auth.uid(), 'role_change', 'user', new.id,
            jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  return new;
end $$;
create trigger users_audit_role after update of role on public.users
  for each row execute function public.audit_role_change();

-- ---------------------------------------------------------------------------
-- Grants: RPCs for signed-in users only; trigger function not callable.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.create_class(text, smallint), public.new_join_code(uuid), public.class_progress(uuid),
  public.assignment_progress(uuid), public.class_board(uuid, uuid), public.my_classes(uuid),
  public.learner_week(uuid), public.admin_overview(), public.audit_role_change()
  from public, anon;
grant execute on function
  public.create_class(text, smallint), public.new_join_code(uuid), public.class_progress(uuid),
  public.assignment_progress(uuid), public.class_board(uuid, uuid), public.my_classes(uuid),
  public.learner_week(uuid), public.admin_overview()
  to authenticated;
revoke execute on function public.audit_role_change() from authenticated;
-- generate_join_code is only used inside create_class/new_join_code now.
revoke execute on function public.generate_join_code() from authenticated;
