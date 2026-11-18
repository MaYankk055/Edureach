-- Phase 2: content pipeline, review queue and coverage.
--
-- 1. Lessons and summaries record who wrote them (`origin`), like questions already do. The
--    existing guard_unreviewed_publish() trigger reads `origin`, so AI-written lessons can no
--    longer be inserted as published either.
-- 2. review_decide(): a reviewer approves or rejects one lesson together with the questions of
--    the same concept and language (the unit the pipeline queues for review), atomically and
--    with an audit-log entry.
-- 3. content_coverage(): counts per grade, subject and language for the coverage table and the
--    admin dashboard. It returns counts only, never content, so anon may call it.

alter table public.lessons
  add column origin text not null default 'authored'
  check (origin in ('authored', 'ai_generated', 'imported'));
alter table public.summaries
  add column origin text not null default 'authored'
  check (origin in ('authored', 'ai_generated', 'imported'));

create trigger summaries_guard_publish before insert on public.summaries
  for each row execute function public.guard_unreviewed_publish();

create index review_queue_entity_idx on public.review_queue (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- review_decide
-- ---------------------------------------------------------------------------
create or replace function public.review_decide(p_queue uuid, p_decision text, p_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.review_queue%rowtype;
  l public.lessons%rowtype;
  v_status text;
begin
  if not private.is_reviewer() then
    raise exception 'reviewers only' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and coalesce(btrim(p_notes), '') = '' then
    raise exception 'say why when rejecting' using errcode = '22023';
  end if;

  select * into q from public.review_queue where id = p_queue for update;
  if not found then
    raise exception 'review item not found' using errcode = 'P0002';
  end if;
  if q.state <> 'open' then
    raise exception 'review item already decided' using errcode = '55000';
  end if;
  if q.entity_type <> 'lesson' then
    raise exception 'only lesson reviews are supported in this version' using errcode = '0A000';
  end if;

  v_status := case p_decision when 'approved' then 'published' else 'rejected' end;

  select * into l from public.lessons where id = q.entity_id for update;
  if not found then
    raise exception 'lesson not found' using errcode = 'P0002';
  end if;

  update public.lessons set status = v_status where id = l.id;
  update public.questions set status = v_status
   where concept_id = l.concept_id and lang = l.lang and status in ('draft', 'pending_review');

  update public.review_queue
     set state = p_decision, reviewer_id = auth.uid(), notes = nullif(btrim(p_notes), '')
   where id = q.id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, detail)
  values (auth.uid(), 'review.' || p_decision, 'lesson', l.id,
          jsonb_build_object('queue_id', q.id, 'lang', l.lang, 'concept_id', l.concept_id));
end $$;

-- ---------------------------------------------------------------------------
-- content_coverage
-- ---------------------------------------------------------------------------
create or replace function public.content_coverage()
returns table (
  grade_level         smallint,
  subject_code        text,
  lang                text,
  chapters            int,
  concepts            int,
  lessons_published   int,
  lessons_pending     int,
  questions_published int,
  questions_pending   int,
  items_missing_licence int
)
language sql stable security definer set search_path = '' as $$
  with subj as (
    select s.id, s.grade_level, s.code
    from public.subjects s join public.boards b on b.id = s.board_id
    where b.code = 'CBSE'
  ),
  langs as (select unnest(array['en', 'hi', 'gu']) as lang),
  conc as (
    select c.subject_id, k.id as concept_id
    from public.chapters c join public.concepts k on k.chapter_id = c.id
  ),
  items as (
    select c.subject_id, x.lang, 'lesson' as kind, x.status, x.source_id
      from public.lessons x join conc c on c.concept_id = x.concept_id
    union all
    select c.subject_id, x.lang, 'question', x.status, x.source_id
      from public.questions x join conc c on c.concept_id = x.concept_id
  )
  select
    s.grade_level, s.code, l.lang,
    (select count(*) from public.chapters c where c.subject_id = s.id)::int,
    (select count(*) from conc c where c.subject_id = s.id)::int,
    (select count(*) from items i where i.subject_id = s.id and i.lang = l.lang
       and i.kind = 'lesson' and i.status = 'published')::int,
    (select count(*) from items i where i.subject_id = s.id and i.lang = l.lang
       and i.kind = 'lesson' and i.status in ('draft', 'pending_review'))::int,
    (select count(*) from items i where i.subject_id = s.id and i.lang = l.lang
       and i.kind = 'question' and i.status = 'published')::int,
    (select count(*) from items i where i.subject_id = s.id and i.lang = l.lang
       and i.kind = 'question' and i.status in ('draft', 'pending_review'))::int,
    (select count(*) from items i
       left join public.sources src on src.id = i.source_id
      where i.subject_id = s.id and i.lang = l.lang
        and (src.id is null or btrim(src.licence) = '' or btrim(src.attribution) = ''))::int
  from subj s cross join langs l
  order by s.grade_level, s.code, l.lang
$$;

revoke execute on function public.review_decide(uuid, text, text) from public, anon;
revoke execute on function public.content_coverage() from public;
grant execute on function public.review_decide(uuid, text, text) to authenticated;
grant execute on function public.content_coverage() to anon, authenticated;
