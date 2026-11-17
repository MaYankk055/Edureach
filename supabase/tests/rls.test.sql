-- Row Level Security tests (pgTAP). Runs with `supabase test db` or supabase/ci/run-db-tests.sh.
begin;
select plan(33);

-- ---------- fixtures (as superuser) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'parent-a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'parent-b@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'teacher@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'reviewer@example.test');
update public.users set role = 'teacher'  where id = '00000000-0000-0000-0000-00000000000c';
update public.users set role = 'reviewer' where id = '00000000-0000-0000-0000-00000000000d';

insert into public.profiles (id, account_id, nickname, grade_level, consent_status) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Asha', 4, 'granted'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'Ravi', 2, 'pending'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'Meera', 7, 'granted');

insert into public.classes (id, teacher_id, name, join_code, grade_level) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Class 4A', 'EDU123', 4);

insert into public.sources (id, title, url, licence, attribution, redistributable, retrieved_on) values
  ('30000000-0000-0000-0000-000000000001', 'Original EduReach lesson', 'https://example.org', 'CC-BY-4.0', 'EduReach AI', true, '2026-11-17');
insert into public.subjects (id, board_id, grade_level, code, name_i18n)
  select '30000000-0000-0000-0000-000000000002', id, 4, 'maths', '{"en":"Maths"}' from public.boards where code = 'CBSE';
insert into public.chapters (id, subject_id, number, title_i18n) values
  ('30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002', 1, '{"en":"Numbers"}');
insert into public.concepts (id, chapter_id, slug, title_i18n) values
  ('30000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000003', 'g4-place-value', '{"en":"Place value"}');
insert into public.lessons (id, concept_id, lang, status, body, source_id) values
  ('30000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000004', 'en', 'published', '{}', '30000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000004', 'hi', 'pending_review', '{}', '30000000-0000-0000-0000-000000000001');
insert into public.questions (id, concept_id, lang, type, body, status, origin, source_id) values
  ('30000000-0000-0000-0000-000000000007', '30000000-0000-0000-0000-000000000004', 'en', 'mcq', '{}', 'published', 'authored', '30000000-0000-0000-0000-000000000001');

-- ---------- structural ----------
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'RLS is enabled on every public table');

select throws_ok(
  $$insert into public.questions (concept_id, lang, type, body, status, origin, source_id)
    values ('30000000-0000-0000-0000-000000000004', 'en', 'mcq', '{}', 'published', 'ai_generated',
            '30000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'AI-generated questions cannot be inserted as published (even by service role)');

select throws_ok(
  $$insert into public.lessons (concept_id, lang, status, body, source_id, machine_translated)
    values ('30000000-0000-0000-0000-000000000004', 'gu', 'published', '{}',
            '30000000-0000-0000-0000-000000000001', true)$$,
  '23514', null, 'machine-translated lessons cannot be inserted as published');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('current_role_name', 'is_admin', 'is_reviewer',
     'owns_profile', 'teaches_profile', 'can_write_learner_data', 'teaches_class', 'member_of_class')),
  0, 'RLS helpers are not in the API-exposed public schema');
select ok(not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'),
  'trigger functions are not callable by signed-in users');
select ok(not has_function_privilege('anon', 'public.create_profile_with_consent(uuid, text, text, smallint, text, text, text)', 'execute'),
  'guests cannot call create_profile_with_consent');

-- ---------- anonymous (guest) ----------
set local role anon;
select is((select count(*)::int from public.lessons), 1, 'anon sees only published lessons');
select is((select count(*)::int from public.boards), 3, 'anon can read boards');
select is((select count(*)::int from public.profiles), 0, 'anon sees no profiles');
select throws_ok($$select public.grant_consent('10000000-0000-0000-0000-0000000000a2', 'v1')$$,
  '42501', null, 'anon cannot call grant_consent');
select ok((select count(*) from public.feature_flags) >= 3, 'anon can read feature flags');
reset role;

-- ---------- parent A ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a"}';

select is((select count(*)::int from public.profiles), 2, 'A sees exactly their two profiles');
select throws_ok(
  $$insert into public.profiles (account_id, nickname) values ('00000000-0000-0000-0000-00000000000b', 'x')$$,
  '42501', null, 'A cannot create a profile under another account');
select throws_ok($$update public.users set role = 'admin' where id = auth.uid()$$,
  '42501', null, 'A cannot self-promote to admin');
select lives_ok(
  $$insert into public.attempts (id, profile_id, question_id, context, correct, answered_at)
    values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1',
            '30000000-0000-0000-0000-000000000007', 'practice', true, now())$$,
  'A can record an attempt for a consented profile');
select throws_ok(
  $$insert into public.attempts (id, profile_id, question_id, context, correct, answered_at)
    values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000a2',
            '30000000-0000-0000-0000-000000000007', 'practice', true, now())$$,
  '42501', null, 'no server writes for a profile without guardian consent');
select throws_ok(
  $$insert into public.attempts (id, profile_id, question_id, context, correct, answered_at)
    values ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-0000000000b1',
            '30000000-0000-0000-0000-000000000007', 'practice', true, now())$$,
  '42501', null, 'A cannot write attempts for B''s child');
select throws_ok(
  $$insert into public.mastery (profile_id, concept_id, p_known)
    values ('10000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-000000000004', 0.99)$$,
  '42501', null, 'clients cannot write mastery (server-computed only)');
select throws_ok(
  $$insert into public.classes (teacher_id, name, join_code) values (auth.uid(), 'Fake', 'ZZZ999')$$,
  '42501', null, 'a non-teacher cannot create a class');
select throws_ok(
  $$insert into public.class_members (class_id, profile_id)
    values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'class membership cannot be inserted directly (join_class only)');
select is((select count(*)::int from public.classes), 0, 'A cannot see a class before joining');
select is(public.join_class(' edu123 ', '10000000-0000-0000-0000-0000000000a1'),
  '20000000-0000-0000-0000-000000000001'::uuid, 'join_class works with a normalised code');
select is((select count(*)::int from public.classes), 1, 'A can see the class after joining');
select lives_ok($$select public.grant_consent('10000000-0000-0000-0000-0000000000a2', 'v1')$$,
  'A can grant consent for their own child');
update public.feature_flags set enabled = true where key = 'auth.phone_otp';
select is((select enabled from public.feature_flags where key = 'auth.phone_otp'), false,
  'non-admins cannot change feature flags');
select throws_ok($$insert into public.audit_log (action) values ('forged')$$,
  '42501', null, 'clients cannot write the audit log');
reset role;
insert into public.audit_log (actor_id, action, entity_type) values
  ('00000000-0000-0000-0000-00000000000c', 'class.create', 'class');

-- ---------- parent B ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.attempts), 0, 'B cannot read A''s attempts');
select throws_ok($$select public.grant_consent('10000000-0000-0000-0000-0000000000a1', 'v1')$$,
  '42501', null, 'B cannot grant consent for A''s child');
reset role;

-- ---------- teacher ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000c"}';
select is((select count(*)::int from public.attempts), 1, 'teacher sees attempts of class members');
select is((select count(*)::int from public.profiles), 0, 'teacher cannot read profiles table directly');
select is((select count(*)::int from public.class_roster('20000000-0000-0000-0000-000000000001')), 1,
  'teacher roster lists the joined student');
reset role;

-- ---------- reviewer ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000d"}';
select is((select count(*)::int from public.lessons), 2, 'reviewer sees draft and published lessons');
select is((select count(*)::int from public.audit_log), 0, 'only admins can read the audit log');
reset role;

select * from finish();
rollback;
