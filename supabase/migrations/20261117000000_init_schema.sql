-- EduReach AI — initial schema, helpers and Row Level Security.
-- Source of truth for the data model (see docs/02-er-diagram.md).
--
-- Security model
--   * RLS is enabled on EVERY table in `public`. No table is readable without a policy.
--   * The browser uses the `anon` / `authenticated` roles. Server code that must bypass RLS
--     (sync, mastery recompute, usage counters, pipeline) uses `service_role`.
--   * Learner data belongs to a `profile`; a profile belongs to an account (`users`).
--   * Teachers never read `profiles` directly; they get class data through SECURITY DEFINER
--     functions that check class ownership first.
--   * Profile PINs never leave the device (gate for sibling switching only).

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Accounts and profiles
-- ---------------------------------------------------------------------------
create table public.users (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          text not null default 'student'
                check (role in ('student', 'parent', 'teacher', 'reviewer', 'admin')),
  display_name  text check (char_length(display_name) <= 80),
  email         text,
  locale        text not null default 'en' check (locale in ('en', 'hi', 'gu')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
comment on table public.users is 'One row per auth account. Role changes only via admin or service_role.';

create table public.grades (
  level smallint primary key check (level between 0 and 12),
  band  text not null check (band in ('foundation', '1-3', '4-5', '6-8', '9-10', '11-12'))
);

create table public.boards (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[A-Z0-9_]{2,16}$'),
  name       text not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id                   uuid primary key default gen_random_uuid(),
  account_id           uuid not null references public.users (id) on delete cascade,
  nickname             text not null check (char_length(nickname) between 1 and 40),
  avatar               text not null default 'sun' check (char_length(avatar) <= 32),
  grade_level          smallint references public.grades (level),
  board_id             uuid references public.boards (id),
  lang                 text not null default 'en' check (lang in ('en', 'hi', 'gu')),
  consent_status       text not null default 'pending'
                       check (consent_status in ('pending', 'granted', 'revoked')),
  settings             jsonb not null default '{}'::jsonb,
  settings_updated_at  timestamptz not null default now(),
  leaderboard_opt_in   boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index profiles_account_idx on public.profiles (account_id);

create table public.consents (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references public.profiles (id) on delete cascade,
  guardian_user_id  uuid not null references public.users (id) on delete cascade,
  method            text not null check (method in ('account_holder_declaration', 'in_person_teacher')),
  policy_version    text not null,
  granted_at        timestamptz not null default now(),
  revoked_at        timestamptz
);
create index consents_profile_idx on public.consents (profile_id);

create table public.classes (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  join_code   text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  grade_level smallint references public.grades (level),
  board_id    uuid references public.boards (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.class_members (
  class_id    uuid not null references public.classes (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (class_id, profile_id)
);
create index class_members_profile_idx on public.class_members (profile_id);

-- ---------------------------------------------------------------------------
-- Curriculum and content
-- ---------------------------------------------------------------------------
create table public.sources (
  id               uuid primary key default gen_random_uuid(),
  title            text not null,
  url              text not null check (url ~ '^https?://'),
  licence          text not null,
  attribution      text not null,
  redistributable  boolean not null,
  retrieved_on     date not null,
  created_at       timestamptz not null default now()
);

create table public.subjects (
  id           uuid primary key default gen_random_uuid(),
  board_id     uuid not null references public.boards (id) on delete cascade,
  grade_level  smallint not null references public.grades (level),
  code         text not null check (code ~ '^[a-z_]{2,32}$'),
  name_i18n    jsonb not null,
  sort         smallint not null default 0,
  unique (board_id, grade_level, code)
);

create table public.chapters (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  number      smallint not null,
  title_i18n  jsonb not null,
  ncert_ref   text,
  unique (subject_id, number)
);

create table public.concepts (
  id             uuid primary key default gen_random_uuid(),
  chapter_id     uuid not null references public.chapters (id) on delete cascade,
  slug           text not null unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  title_i18n     jsonb not null,
  sort           smallint not null default 0,
  bkt_p_init     real not null default 0.2  check (bkt_p_init between 0 and 1),
  bkt_p_transit  real not null default 0.15 check (bkt_p_transit between 0 and 1),
  bkt_p_slip     real not null default 0.1  check (bkt_p_slip between 0 and 0.5),
  bkt_p_guess    real not null default 0.2  check (bkt_p_guess between 0 and 0.5)
);

create table public.concept_prerequisites (
  concept_id       uuid not null references public.concepts (id) on delete cascade,
  prerequisite_id  uuid not null references public.concepts (id) on delete cascade,
  primary key (concept_id, prerequisite_id),
  check (concept_id <> prerequisite_id)
);

create table public.lessons (
  id                  uuid primary key default gen_random_uuid(),
  concept_id          uuid not null references public.concepts (id) on delete cascade,
  lang                text not null check (lang in ('en', 'hi', 'gu')),
  status              text not null default 'draft'
                      check (status in ('draft', 'pending_review', 'published', 'rejected')),
  body                jsonb not null,
  est_minutes         smallint not null default 5,
  source_id           uuid not null references public.sources (id),
  machine_translated  boolean not null default false,
  version             int not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index lessons_concept_lang_idx on public.lessons (concept_id, lang) where status = 'published';

create table public.content_chunks (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  lang         text not null,
  grade_level  smallint not null,
  subject_code text not null,
  text         text not null,
  fts          tsvector generated always as (to_tsvector('simple', text)) stored,
  -- 768-dim output from the embedding model (ADR-0007); re-embed via pipeline if changed.
  embedding    vector(768)
);
create index content_chunks_fts_idx on public.content_chunks using gin (fts);
create index content_chunks_filter_idx on public.content_chunks (grade_level, subject_code, lang);

create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  concept_id  uuid not null references public.concepts (id) on delete cascade,
  lang        text not null check (lang in ('en', 'hi', 'gu')),
  type        text not null check (type in ('mcq', 'fill', 'short')),
  body        jsonb not null,
  difficulty  real not null default 0.5 check (difficulty between 0 and 1),
  status      text not null default 'draft'
              check (status in ('draft', 'pending_review', 'published', 'rejected')),
  origin      text not null check (origin in ('authored', 'ai_generated', 'imported')),
  source_id   uuid not null references public.sources (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index questions_concept_lang_idx on public.questions (concept_id, lang) where status = 'published';

create table public.summaries (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references public.chapters (id) on delete cascade,
  lang        text not null check (lang in ('en', 'hi', 'gu')),
  body        jsonb not null,
  status      text not null default 'draft'
              check (status in ('draft', 'pending_review', 'published', 'rejected')),
  created_at  timestamptz not null default now()
);

create table public.translations (
  id           uuid primary key default gen_random_uuid(),
  entity_type  text not null check (entity_type in ('lesson', 'question', 'summary')),
  entity_id    uuid not null,
  from_lang    text not null,
  to_lang      text not null,
  method       text not null check (method in ('human', 'machine')),
  status       text not null default 'pending_review'
               check (status in ('pending_review', 'approved', 'rejected')),
  created_at   timestamptz not null default now()
);

create table public.review_queue (
  id           uuid primary key default gen_random_uuid(),
  entity_type  text not null check (entity_type in ('lesson', 'question', 'summary', 'message')),
  entity_id    uuid not null,
  reason       text not null check (reason in ('ai_generated', 'machine_translated', 'reported')),
  state        text not null default 'open' check (state in ('open', 'approved', 'rejected', 'edited')),
  reviewer_id  uuid references public.users (id) on delete set null,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index review_queue_open_idx on public.review_queue (created_at) where state = 'open';

create table public.content_packs (
  id            uuid primary key default gen_random_uuid(),
  grade_level   smallint not null references public.grades (level),
  subject_code  text not null,
  lang          text not null check (lang in ('en', 'hi', 'gu')),
  version       int not null,
  size_bytes    bigint not null check (size_bytes > 0),
  storage_path  text not null,
  sha256        text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  published_at  timestamptz not null default now(),
  unique (grade_level, subject_code, lang, version)
);

create table public.badges (
  code       text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name_i18n  jsonb not null,
  rule       jsonb not null
);

-- ---------------------------------------------------------------------------
-- Learner activity
-- ---------------------------------------------------------------------------
create table public.attempts (
  id           uuid primary key,  -- client UUIDv7: idempotent sync (ADR-0010)
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete cascade,
  context      text not null check (context in ('lesson_check', 'practice', 'quiz', 'placement')),
  correct      boolean not null,
  response     jsonb not null default '{}'::jsonb,
  time_ms      int check (time_ms between 0 and 3600000),
  answered_at  timestamptz not null,
  received_at  timestamptz not null default now()
);
create index attempts_profile_time_idx on public.attempts (profile_id, answered_at);

create table public.mastery (
  profile_id        uuid not null references public.profiles (id) on delete cascade,
  concept_id        uuid not null references public.concepts (id) on delete cascade,
  p_known           real not null check (p_known between 0 and 1),
  n_attempts        int not null default 0,
  next_review_at    timestamptz,
  sr_interval_days  real not null default 1,
  updated_at        timestamptz not null default now(),
  primary key (profile_id, concept_id)
);

create table public.xp_events (
  id          uuid primary key,  -- client UUIDv7
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (reason in ('lesson', 'quiz', 'streak', 'badge', 'placement')),
  amount      int not null check (amount between 0 and 500),
  at          timestamptz not null
);
create index xp_events_profile_idx on public.xp_events (profile_id, at);

create table public.user_badges (
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  badge_code  text not null references public.badges (code) on delete cascade,
  awarded_at  timestamptz not null default now(),
  primary key (profile_id, badge_code)
);

create table public.chats (
  id          uuid primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  tool        text not null check (tool in ('tutor', 'homework', 'photo', 'summary', 'quiz')),
  title       text check (char_length(title) <= 120),
  started_at  timestamptz not null default now()
);
create index chats_profile_idx on public.chats (profile_id, started_at desc);

create table public.messages (
  id                uuid primary key,
  chat_id           uuid not null references public.chats (id) on delete cascade,
  role              text not null check (role in ('user', 'assistant')),
  content_redacted  text not null,
  citations         jsonb not null default '[]'::jsonb,
  model             text,
  tokens_in         int,
  tokens_out        int,
  created_at        timestamptz not null default now()
);
create index messages_chat_idx on public.messages (chat_id, created_at);

create table public.downloads (
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  pack_id     uuid not null references public.content_packs (id) on delete cascade,
  version     int not null,
  state       text not null check (state in ('queued', 'partial', 'done')),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, pack_id)
);

create table public.feedback (
  id             uuid primary key,
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  target_type    text not null check (target_type in ('message', 'lesson', 'question')),
  target_id      uuid not null,
  rating         smallint check (rating in (-1, 1)),
  report_reason  text check (report_reason in ('wrong', 'unsafe', 'confusing', 'other')),
  comment        text check (char_length(comment) <= 500),
  created_at     timestamptz not null default now()
);

create table public.usage_limits (
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  day          date not null,
  ai_requests  int not null default 0,
  ai_limit     int not null,
  primary key (profile_id, day)
);

-- Server-side idempotency ledger for client sync operations (ADR-0010).
create table public.sync_queue (
  op_id       uuid primary key,
  account_id  uuid not null references public.users (id) on delete cascade,
  op_type     text not null,
  state       text not null check (state in ('applied', 'rejected')),
  applied_at  timestamptz not null default now()
);

create table public.feature_flags (
  key         text primary key check (key ~ '^[a-z0-9_.]{2,64}$'),
  enabled     boolean not null default false,
  rollout     jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id     uuid references public.users (id) on delete set null,
  action       text not null,
  entity_type  text,
  entity_id    uuid,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default now()
);

-- updated_at triggers
create trigger users_updated_at before update on public.users
  for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger classes_updated_at before update on public.classes
  for each row execute function public.set_updated_at();
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();
create trigger questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();
create trigger review_queue_updated_at before update on public.review_queue
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = '' as $$
  select u.role from public.users u where u.id = auth.uid() and u.deleted_at is null
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_name() = 'admin', false)
$$;

create or replace function public.is_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_name() in ('reviewer', 'admin'), false)
$$;

create or replace function public.owns_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_profile and p.account_id = auth.uid())
$$;

-- True when the caller teaches a class that the profile belongs to.
create or replace function public.teaches_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_members m
    join public.classes c on c.id = m.class_id
    where m.profile_id = p_profile and c.teacher_id = auth.uid()
  )
$$;

-- A profile may only write learner data to the server after guardian consent (DPDP Act 2023, s.9).
create or replace function public.can_write_learner_data(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_profile and p.account_id = auth.uid() and p.consent_status = 'granted'
  )
$$;

create or replace function public.teaches_class(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c where c.id = p_class and c.teacher_id = auth.uid())
$$;

create or replace function public.member_of_class(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_members m join public.profiles p on p.id = m.profile_id
    where m.class_id = p_class and p.account_id = auth.uid()
  )
$$;

-- Machine-translated or AI-generated content may only be inserted as draft/pending_review;
-- publishing requires a reviewer UPDATE (FR-I18N, FR-CUR-4).
create or replace function public.guard_unreviewed_publish()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'published'
     and (coalesce((to_jsonb(new) ->> 'machine_translated')::boolean, false)
          or coalesce(to_jsonb(new) ->> 'origin', '') = 'ai_generated') then
    raise exception 'machine-translated or AI-generated content must pass review before publishing'
      using errcode = '23514';
  end if;
  return new;
end $$;

-- Create the public.users row when Supabase Auth creates an account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, display_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));
  return new;
end $$;

create trigger lessons_guard_publish before insert on public.lessons
  for each row execute function public.guard_unreviewed_publish();
create trigger questions_guard_publish before insert on public.questions
  for each row execute function public.guard_unreviewed_publish();

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Block self-promotion: only admins (or service_role, which bypasses this check) may change roles.
create or replace function public.guard_role_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    -- One self-service exception: a fresh student account may become a teacher or parent
    -- during onboarding. Reviewer/admin can only be granted by an admin.
    if not (old.role = 'student' and new.role in ('teacher', 'parent') and new.id = auth.uid()) then
      raise exception 'role change not permitted' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger users_guard_role before update on public.users
  for each row execute function public.guard_role_change();

-- Guardian consent: the signed-in account holder declares they are the parent/guardian (18+).
create or replace function public.grant_consent(p_profile uuid, p_policy_version text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.owns_profile(p_profile) then
    raise exception 'not your profile' using errcode = '42501';
  end if;
  insert into public.consents (profile_id, guardian_user_id, method, policy_version)
  values (p_profile, auth.uid(), 'account_holder_declaration', p_policy_version);
  update public.profiles set consent_status = 'granted' where id = p_profile;
end $$;

create or replace function public.revoke_consent(p_profile uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.owns_profile(p_profile) then
    raise exception 'not your profile' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where profile_id = p_profile and revoked_at is null;
  update public.profiles set consent_status = 'revoked' where id = p_profile;
end $$;

-- Join a class by code. Returns the class id. The code is not readable via table policies.
create or replace function public.join_class(p_code text, p_profile uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  if not public.can_write_learner_data(p_profile) then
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

-- Teacher roster: minimal columns only (no settings).
create or replace function public.class_roster(p_class uuid)
returns table (profile_id uuid, nickname text, avatar text, grade_level smallint, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, p.grade_level, m.joined_at
  from public.class_members m
  join public.profiles p on p.id = m.profile_id
  join public.classes c on c.id = m.class_id
  where m.class_id = p_class and (c.teacher_id = auth.uid() or public.is_admin())
  order by p.nickname
$$;

-- Random 6-char join code without ambiguous characters (0/O, 1/I).
create or replace function public.generate_join_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.classes where join_code = code);
  end loop;
  return code;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- users
create policy users_select_self on public.users for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy users_update_self on public.users for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- profiles (owner + admin; teachers use class_roster())
create policy profiles_owner_all on public.profiles for all to authenticated
  using (account_id = auth.uid() or public.is_admin())
  with check (account_id = auth.uid() or public.is_admin());

-- consents: readable by the guardian; writes only via grant/revoke functions
create policy consents_select on public.consents for select to authenticated
  using (guardian_user_id = auth.uid() or public.is_admin());

-- classes: teachers manage their own; members can read classes they joined
create policy classes_teacher_all on public.classes for all to authenticated
  using (teacher_id = auth.uid() or public.is_admin())
  with check (
    (teacher_id = auth.uid() and public.current_role_name() in ('teacher', 'admin'))
    or public.is_admin()
  );
create policy classes_member_select on public.classes for select to authenticated
  using (public.member_of_class(id));

-- class_members: inserts only via join_class(); a learner can leave, a teacher can remove
create policy class_members_select on public.class_members for select to authenticated
  using (
    public.owns_profile(profile_id) or public.teaches_class(class_id) or public.is_admin()
  );
create policy class_members_delete on public.class_members for delete to authenticated
  using (public.owns_profile(profile_id) or public.teaches_class(class_id) or public.is_admin());

-- Public curriculum reference data: readable by everyone (guest mode works without an account)
create policy grades_read on public.grades for select to anon, authenticated using (true);
create policy boards_read on public.boards for select to anon, authenticated using (true);
create policy subjects_read on public.subjects for select to anon, authenticated using (true);
create policy chapters_read on public.chapters for select to anon, authenticated using (true);
create policy concepts_read on public.concepts for select to anon, authenticated using (true);
create policy concept_prereq_read on public.concept_prerequisites for select to anon, authenticated using (true);
create policy sources_read on public.sources for select to anon, authenticated using (true);
create policy badges_read on public.badges for select to anon, authenticated using (true);
create policy packs_read on public.content_packs for select to anon, authenticated using (true);
create policy flags_read on public.feature_flags for select to anon, authenticated using (true);

-- Reviewable content: published rows for everyone; everything for reviewers
create policy lessons_read on public.lessons for select to anon, authenticated
  using (status = 'published' or public.is_reviewer());
create policy questions_read on public.questions for select to anon, authenticated
  using (status = 'published' or public.is_reviewer());
create policy summaries_read on public.summaries for select to anon, authenticated
  using (status = 'published' or public.is_reviewer());
create policy chunks_read on public.content_chunks for select to anon, authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and l.status = 'published'));

-- Reviewer/admin writes on content and the review queue
create policy lessons_review_write on public.lessons for update to authenticated
  using (public.is_reviewer()) with check (public.is_reviewer());
create policy questions_review_write on public.questions for update to authenticated
  using (public.is_reviewer()) with check (public.is_reviewer());
create policy summaries_review_write on public.summaries for update to authenticated
  using (public.is_reviewer()) with check (public.is_reviewer());
create policy translations_review on public.translations for all to authenticated
  using (public.is_reviewer()) with check (public.is_reviewer());
create policy review_queue_review on public.review_queue for all to authenticated
  using (public.is_reviewer()) with check (public.is_reviewer());

-- Admin-only
create policy flags_admin_write on public.feature_flags for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy audit_admin_read on public.audit_log for select to authenticated
  using (public.is_admin());

-- Learner data: owner reads; owner writes only with consent; teachers read their class
create policy attempts_select on public.attempts for select to authenticated
  using (public.owns_profile(profile_id) or public.teaches_profile(profile_id) or public.is_admin());
create policy attempts_insert on public.attempts for insert to authenticated
  with check (public.can_write_learner_data(profile_id));

create policy mastery_select on public.mastery for select to authenticated
  using (public.owns_profile(profile_id) or public.teaches_profile(profile_id) or public.is_admin());
-- mastery is written by the server only (recomputed from attempts, ADR-0010)

create policy xp_select on public.xp_events for select to authenticated
  using (public.owns_profile(profile_id) or public.is_admin());
create policy xp_insert on public.xp_events for insert to authenticated
  with check (public.can_write_learner_data(profile_id));

create policy user_badges_select on public.user_badges for select to authenticated
  using (public.owns_profile(profile_id) or public.teaches_profile(profile_id) or public.is_admin());

create policy chats_owner on public.chats for all to authenticated
  using (public.owns_profile(profile_id) or public.is_admin())
  with check (public.can_write_learner_data(profile_id));

create policy messages_owner_select on public.messages for select to authenticated
  using (exists (select 1 from public.chats c where c.id = chat_id
                 and (public.owns_profile(c.profile_id) or public.is_admin())));
-- messages are inserted by the AI proxy (service_role) after redaction

create policy downloads_owner on public.downloads for all to authenticated
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

create policy feedback_select on public.feedback for select to authenticated
  using (public.owns_profile(profile_id) or public.is_reviewer());
create policy feedback_insert on public.feedback for insert to authenticated
  with check (public.can_write_learner_data(profile_id));

create policy usage_select on public.usage_limits for select to authenticated
  using (public.owns_profile(profile_id) or public.is_admin());

create policy sync_select on public.sync_queue for select to authenticated
  using (account_id = auth.uid() or public.is_admin());

-- Function execute grants: helpers callable by signed-in users only
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.grant_consent(uuid, text), public.revoke_consent(uuid),
  public.join_class(text, uuid), public.class_roster(uuid), public.generate_join_code(),
  public.current_role_name(), public.is_admin(), public.is_reviewer(),
  public.owns_profile(uuid), public.teaches_profile(uuid), public.can_write_learner_data(uuid),
  public.teaches_class(uuid), public.member_of_class(uuid)
to authenticated;
-- anon still needs is_reviewer() for the content read policies
grant execute on function public.is_reviewer(), public.current_role_name() to anon;
