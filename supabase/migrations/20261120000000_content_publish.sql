-- content_publish(): upserts the content pipeline's output in one call.
--
-- `pnpm content build` writes the payload (JSON) and `supabase/content/content.sql`, which is just
-- `select public.content_publish(<payload>)`. `pnpm content publish` sends the same payload over the
-- Supabase API with the service key, so the cloud project can be updated without a database
-- password. Only service_role may call it.
--
-- Rules (unchanged from Phase 2, ADR-0016):
--   * Review decisions recorded in the content files are applied.
--   * A decision made in the app's review queue survives as long as the text is unchanged.
--   * Edited text goes back to pending_review and gets an open review-queue item.
--   * AI-written rows are inserted as pending_review and promoted afterwards, so the
--     guard_unreviewed_publish() trigger still holds for every insert.
--   * Questions removed from the files are retired (status rejected), never deleted, because
--     learner attempts reference them.

create or replace function public.content_publish(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_board uuid;
  v_concepts uuid[];
  v_questions uuid[];
  v_lessons uuid[];
begin
  select id into v_board from public.boards where code = p ->> 'board';
  if v_board is null then
    raise exception 'unknown board %', p ->> 'board' using errcode = '22023';
  end if;

  insert into public.sources (id, title, url, licence, attribution, redistributable, retrieved_on)
  select x.id, x.title, x.url, x.licence, x.attribution, x.redistributable, x.retrieved_on
    from jsonb_to_recordset(p -> 'sources') as x (id uuid, title text, url text, licence text,
         attribution text, redistributable boolean, retrieved_on date)
  on conflict (id) do update set title = excluded.title, url = excluded.url,
    licence = excluded.licence, attribution = excluded.attribution,
    redistributable = excluded.redistributable, retrieved_on = excluded.retrieved_on;

  insert into public.subjects (id, board_id, grade_level, code, name_i18n, sort)
  select x.id, v_board, x.grade, x.code, x.name, x.sort
    from jsonb_to_recordset(p -> 'subjects') as x (id uuid, grade smallint, code text, name jsonb, sort smallint)
  on conflict (id) do update set name_i18n = excluded.name_i18n, sort = excluded.sort;

  insert into public.chapters (id, subject_id, number, title_i18n, ncert_ref)
  select x.id, x.subject_id, x.number, x.title, x.ncert_ref
    from jsonb_to_recordset(p -> 'chapters') as x (id uuid, subject_id uuid, number smallint, title jsonb, ncert_ref text)
  on conflict (id) do update set subject_id = excluded.subject_id, number = excluded.number,
    title_i18n = excluded.title_i18n, ncert_ref = excluded.ncert_ref;

  insert into public.concepts (id, chapter_id, slug, title_i18n, sort)
  select x.id, x.chapter_id, x.slug, x.title, x.sort
    from jsonb_to_recordset(p -> 'concepts') as x (id uuid, chapter_id uuid, slug text, title jsonb, sort smallint)
  on conflict (id) do update set chapter_id = excluded.chapter_id, slug = excluded.slug,
    title_i18n = excluded.title_i18n, sort = excluded.sort;

  v_concepts := array(select (c ->> 'id')::uuid from jsonb_array_elements(p -> 'concepts') c);
  delete from public.concept_prerequisites where concept_id = any (v_concepts);
  insert into public.concept_prerequisites (concept_id, prerequisite_id)
  select x.concept_id, x.prerequisite_id
    from jsonb_to_recordset(p -> 'prerequisites') as x (concept_id uuid, prerequisite_id uuid)
  on conflict do nothing;

  insert into public.lessons (id, concept_id, lang, status, body, est_minutes, source_id, origin, machine_translated)
  select x.id, x.concept_id, x.lang, x.status, x.body, x.est_minutes, x.source_id, x.origin, x.machine_translated
    from jsonb_to_recordset(p -> 'lessons') as x (id uuid, concept_id uuid, lang text, status text, body jsonb,
         est_minutes smallint, source_id uuid, origin text, machine_translated boolean)
  on conflict (id) do update set
    status = case when public.lessons.body = excluded.body then public.lessons.status else excluded.status end,
    version = case when public.lessons.body = excluded.body then public.lessons.version else public.lessons.version + 1 end,
    body = excluded.body, est_minutes = excluded.est_minutes, source_id = excluded.source_id,
    origin = excluded.origin, machine_translated = excluded.machine_translated;

  insert into public.questions (id, concept_id, lang, type, body, difficulty, status, origin, source_id)
  select x.id, x.concept_id, x.lang, x.type, x.body, x.difficulty, x.status, x.origin, x.source_id
    from jsonb_to_recordset(p -> 'questions') as x (id uuid, concept_id uuid, lang text, type text, body jsonb,
         difficulty real, status text, origin text, source_id uuid)
  on conflict (id) do update set
    status = case when public.questions.body = excluded.body then public.questions.status else excluded.status end,
    body = excluded.body, type = excluded.type, difficulty = excluded.difficulty,
    origin = excluded.origin, source_id = excluded.source_id;

  v_questions := array(select (q ->> 'id')::uuid from jsonb_array_elements(p -> 'questions') q);
  update public.questions set status = 'rejected'
   where concept_id = any (v_concepts) and not (id = any (v_questions)) and status <> 'rejected';

  -- Review decisions: files first, then keep the review queue in step.
  update public.lessons l set status = r.file_status
    from jsonb_to_recordset(p -> 'reviews') as r (lesson_id uuid, file_status text)
   where l.id = r.lesson_id and r.file_status in ('published', 'rejected') and l.status <> r.file_status;

  update public.questions q set status = r.file_status
    from jsonb_to_recordset(p -> 'reviews') as r (concept_id uuid, lang text, file_status text)
   where q.concept_id = r.concept_id and q.lang = r.lang and r.file_status in ('published', 'rejected')
     and q.status <> r.file_status and q.id = any (v_questions);

  update public.review_queue q
     set state = case r.file_status when 'published' then 'approved' else 'rejected' end, notes = r.note
    from jsonb_to_recordset(p -> 'reviews') as r (lesson_id uuid, file_status text, note text)
   where q.entity_type = 'lesson' and q.entity_id = r.lesson_id and q.state = 'open'
     and r.file_status in ('published', 'rejected');

  insert into public.review_queue (id, entity_type, entity_id, reason, state, notes)
  select r.queue_id, 'lesson', r.lesson_id, r.reason,
         case r.file_status when 'published' then 'approved' else 'rejected' end, r.note
    from jsonb_to_recordset(p -> 'reviews') as r (lesson_id uuid, file_status text, reason text, queue_id uuid, note text)
   where r.file_status in ('published', 'rejected')
  on conflict (id) do nothing;

  insert into public.review_queue (id, entity_type, entity_id, reason, state)
  select r.queue_id, 'lesson', r.lesson_id, r.reason, 'open'
    from jsonb_to_recordset(p -> 'reviews') as r (lesson_id uuid, reason text, queue_id uuid, needs_review boolean)
    join public.lessons l on l.id = r.lesson_id
   where r.needs_review and l.status = 'pending_review'
     and not exists (select 1 from public.review_queue q
                      where q.entity_type = 'lesson' and q.entity_id = r.lesson_id and q.state = 'open')
  on conflict (id) do nothing;

  -- Search chunks are rebuilt from the lesson text every run.
  v_lessons := array(select (r ->> 'lesson_id')::uuid from jsonb_array_elements(p -> 'reviews') r);
  delete from public.content_chunks where lesson_id = any (v_lessons);
  insert into public.content_chunks (lesson_id, lang, grade_level, subject_code, text)
  select x.lesson_id, x.lang, x.grade_level, x.subject_code, x.text
    from jsonb_to_recordset(p -> 'chunks') as x (lesson_id uuid, lang text, grade_level smallint, subject_code text, text text);

  return jsonb_build_object(
    'lessons', (select count(*) from public.lessons where concept_id = any (v_concepts)),
    'published', (select count(*) from public.lessons where concept_id = any (v_concepts) and status = 'published'),
    'questions', cardinality(v_questions),
    'open_reviews', (select count(*) from public.review_queue where state = 'open'));
end $$;

revoke execute on function public.content_publish(jsonb) from public, anon, authenticated;
grant execute on function public.content_publish(jsonb) to service_role;
