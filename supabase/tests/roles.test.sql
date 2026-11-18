-- Phase 6 role-based RLS (pgTAP). The same rules are exercised in more detail, against the
-- same migrations, by src/lib/roles/rls.test.ts (PGlite).
begin;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000006a0', 'a6@example.test'),
  ('00000000-0000-0000-0000-0000000006b0', 'b6@example.test'),
  ('00000000-0000-0000-0000-0000000006c0', 't6@example.test'),
  ('00000000-0000-0000-0000-0000000006c2', 't7@example.test'),
  ('00000000-0000-0000-0000-0000000006d0', 'admin6@example.test');
update public.users set role = 'teacher' where id in
  ('00000000-0000-0000-0000-0000000006c0', '00000000-0000-0000-0000-0000000006c2');
update public.users set role = 'admin' where id = '00000000-0000-0000-0000-0000000006d0';
insert into public.profiles (id, account_id, nickname, consent_status, leaderboard_opt_in) values
  ('10000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006a0', 'Asha', 'granted', true),
  ('10000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000006a0', 'Ravi', 'pending', false),
  ('10000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006b0', 'Meera', 'granted', false);
insert into public.classes (id, teacher_id, name, join_code) values
  ('20000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000006c0', 'Class 6', 'ROLE66');

-- ---------- parent A ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000006a0"}';
select throws_ok($$select public.create_class('Mine', null)$$, '42501', null,
  'a parent cannot create a class');
select lives_ok($$select public.join_class('role66', '10000000-0000-0000-0000-0000000006a1')$$,
  'a consented learner joins with the code');
select throws_ok($$select public.join_class('ROLE66', '10000000-0000-0000-0000-0000000006a2')$$,
  '42501', null, 'a learner without consent cannot join');
select is((select count(*)::int from public.class_progress('20000000-0000-0000-0000-000000000006')), 0,
  'a parent cannot read the class dashboard');
select throws_ok($$select public.admin_overview()$$, '42501', null, 'a parent is not an admin');
reset role;

-- ---------- parent B ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000006b0"}';
select lives_ok($$select public.join_class('ROLE66', '10000000-0000-0000-0000-0000000006b1')$$,
  'another learner joins');
select is((select count(*)::int from public.class_board('20000000-0000-0000-0000-000000000006')), 1,
  'the Class Board lists opted-in members only');
select is((select count(*)::int from public.learner_week('10000000-0000-0000-0000-0000000006a1')), 0,
  'a parent cannot read another family''s week');
reset role;

-- ---------- class teacher ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000006c0"}';
select is((select count(*)::int from public.class_progress('20000000-0000-0000-0000-000000000006')), 2,
  'the teacher sees both learners');
select is((select count(*)::int from public.profiles), 0, 'the teacher cannot read profiles directly');
select lives_ok(
  $$insert into public.assignments (class_id, title, concept_ids)
    values ('20000000-0000-0000-0000-000000000006', 'Practice', array[gen_random_uuid()])$$,
  'the teacher sets practice');
select ok((select join_code from public.create_class('Class 7', null::smallint)) ~ '^[A-Z0-9]{6}$',
  'a teacher creates a class with a join code');
reset role;

-- ---------- another teacher ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000006c2"}';
select is((select count(*)::int from public.class_progress('20000000-0000-0000-0000-000000000006')), 0,
  'another teacher sees nothing of the class');
select throws_ok(
  $$insert into public.assignments (class_id, title, concept_ids)
    values ('20000000-0000-0000-0000-000000000006', 'X', array[gen_random_uuid()])$$,
  '42501', null, 'another teacher cannot set practice');
reset role;

-- ---------- admin ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000006d0"}';
select lives_ok($$update public.users set role = 'reviewer' where id = '00000000-0000-0000-0000-0000000006b0'$$,
  'an admin changes a role');
select is((select count(*)::int from public.audit_log where action = 'role_change'
           and entity_id = '00000000-0000-0000-0000-0000000006b0'), 1, 'the role change is audited');
reset role;

select * from finish();
rollback;
