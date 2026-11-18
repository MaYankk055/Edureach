-- Reference data needed by every environment. Curriculum content is loaded by the pipeline (Phase 2).
insert into public.grades (level, band) values
  (0, 'foundation'), (1, '1-3'), (2, '1-3'), (3, '1-3'), (4, '4-5'), (5, '4-5'),
  (6, '6-8'), (7, '6-8'), (8, '6-8'), (9, '9-10'), (10, '9-10'), (11, '11-12'), (12, '11-12')
on conflict (level) do nothing;

insert into public.boards (code, name, is_active) values
  ('CBSE', 'CBSE / NCERT-aligned', true),
  ('GSEB', 'Gujarat Secondary and Higher Secondary Education Board', true),
  ('OTHER', 'Other state board (NCERT-aligned)', true)
on conflict (code) do nothing;

insert into public.badges (code, name_i18n, rule) values
  ('first_lesson', '{"en":"First Lesson","hi":"पहला पाठ","gu":"પહેલો પાઠ"}', '{"type":"lessons_completed","gte":1}'),
  ('streak_7', '{"en":"7-Day Streak","hi":"7 दिन लगातार","gu":"7 દિવસ સતત"}', '{"type":"streak_days","gte":7}'),
  ('maths_explorer', '{"en":"Maths Explorer","hi":"गणित खोजी","gu":"ગણિત શોધક"}', '{"type":"subject_concepts_mastered","subject":"maths","gte":5}'),
  ('found_my_level', '{"en":"Found My Level","hi":"अपना स्तर जाना","gu":"મારું સ્તર જાણ્યું"}', '{"type":"placement_done","gte":1}'),
  ('first_mastery', '{"en":"First Mastery","hi":"पहली महारत","gu":"પહેલી નિપુણતા"}', '{"type":"concepts_mastered","gte":1}'),
  ('right_50', '{"en":"50 Right Answers","hi":"50 सही उत्तर","gu":"50 સાચા જવાબ"}', '{"type":"questions_correct","gte":50}')
on conflict (code) do nothing;

insert into public.feature_flags (key, enabled) values
  ('auth.phone_otp', false),
  ('ai.enabled', true),
  ('offline.on_device_llm', false)
on conflict (key) do nothing;
