-- Phase 2: review_decide() and content_coverage() (pgTAP).
begin;
select plan(14);

-- ---------- fixtures (as superuser) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'learner@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'reviewer2@example.test');
update public.users set role = 'reviewer' where id = '00000000-0000-0000-0000-0000000000e2';

insert into public.sources (id, title, url, licence, attribution, redistributable, retrieved_on) values
  ('40000000-0000-0000-0000-000000000001', 'NCERT reference', 'https://ncert.nic.in/textbook.php',
   'Reference only', 'Original text by contributors', false, '2026-11-18');
insert into public.subjects (id, board_id, grade_level, code, name_i18n)
  select '40000000-0000-0000-0000-000000000002', id, 5, 'test_maths', '{"en":"Maths"}' from public.boards where code = 'CBSE';
insert into public.chapters (id, subject_id, number, title_i18n) values
  ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002', 1, '{"en":"Area"}');
insert into public.concepts (id, chapter_id, slug, title_i18n) values
  ('40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003', 'g5-test-area', '{"en":"Area"}');
insert into public.lessons (id, concept_id, lang, status, body, source_id, origin, machine_translated) values
  ('40000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000004', 'en', 'pending_review', '{}',
   '40000000-0000-0000-0000-000000000001', 'ai_generated', false),
  ('40000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000004', 'hi', 'pending_review', '{}',
   '40000000-0000-0000-0000-000000000001', 'ai_generated', true);
insert into public.questions (id, concept_id, lang, type, body, status, origin, source_id) values
  ('40000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000004', 'en', 'mcq', '{}', 'pending_review',
   'ai_generated', '40000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000004', 'hi', 'mcq', '{}', 'pending_review',
   'ai_generated', '40000000-0000-0000-0000-000000000001');
insert into public.review_queue (id, entity_type, entity_id, reason) values
  ('40000000-0000-0000-0000-000000000009', 'lesson', '40000000-0000-0000-0000-000000000005', 'ai_generated'),
  ('40000000-0000-0000-0000-00000000000a', 'lesson', '40000000-0000-0000-0000-000000000006', 'machine_translated');

-- ---------- structural ----------
select has_column('public', 'lessons', 'origin', 'lessons record who wrote them');
select throws_ok(
  $$insert into public.lessons (concept_id, lang, status, body, source_id, origin)
    values ('40000000-0000-0000-0000-000000000004', 'gu', 'published', '{}',
            '40000000-0000-0000-0000-000000000001', 'ai_generated')$$,
  '23514', null, 'AI-written lessons cannot be inserted as published');

-- ---------- anon ----------
set local role anon;
select throws_ok($$select public.review_decide('40000000-0000-0000-0000-000000000009', 'approved')$$,
  '42501', null, 'anon cannot call review_decide');
select ok((select count(*) from public.content_coverage()) > 0, 'anon can read coverage counts');
select is((select lessons_pending from public.content_coverage()
           where grade_level = 5 and subject_code = 'test_maths' and lang = 'en'), 1,
  'coverage counts lessons waiting for review even though anon cannot read them');
reset role;

-- ---------- a learner account ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select throws_ok($$select public.review_decide('40000000-0000-0000-0000-000000000009', 'approved')$$,
  '42501', 'reviewers only', 'a learner cannot approve content');
reset role;

-- ---------- a reviewer ----------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
select throws_ok($$select public.review_decide('40000000-0000-0000-0000-00000000000a', 'rejected', ' ')$$,
  '22023', 'say why when rejecting', 'rejecting needs a note');
select lives_ok($$select public.review_decide('40000000-0000-0000-0000-000000000009', 'approved', 'Checked')$$,
  'a reviewer approves the English lesson');
select is((select status from public.lessons where id = '40000000-0000-0000-0000-000000000005'), 'published',
  'the lesson is published');
select is((select status from public.questions where id = '40000000-0000-0000-0000-000000000007'), 'published',
  'its questions in the same language are published');
select is((select status from public.questions where id = '40000000-0000-0000-0000-000000000008'), 'pending_review',
  'questions in other languages are untouched');
select throws_ok($$select public.review_decide('40000000-0000-0000-0000-000000000009', 'approved')$$,
  '55000', null, 'a decision cannot be made twice');
select lives_ok($$select public.review_decide('40000000-0000-0000-0000-00000000000a', 'rejected', 'Wrong term for area')$$,
  'a reviewer rejects the machine translation with a note');
reset role;

select is((select count(*)::int from public.audit_log where action like 'review.%'), 2,
  'every decision is written to the audit log');

select * from finish();
rollback;
