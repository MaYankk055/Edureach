-- Create a learner profile on the server together with guardian consent, atomically.
-- Before this call the profile exists only on the device (DPDP: no processing before consent).
-- The client supplies the id (uuidv7) so the local profile keeps the same identity.
create or replace function public.create_profile_with_consent(
  p_id uuid,
  p_nickname text,
  p_avatar text,
  p_grade smallint,
  p_board_code text,
  p_lang text,
  p_policy_version text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_board uuid;
begin
  if auth.uid() is null then
    raise exception 'sign-in required' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = p_id and account_id <> auth.uid()) then
    raise exception 'profile id belongs to another account' using errcode = '42501';
  end if;
  select id into v_board from public.boards where code = p_board_code;

  insert into public.profiles (id, account_id, nickname, avatar, grade_level, board_id, lang, consent_status)
  values (p_id, auth.uid(), p_nickname, p_avatar, p_grade, v_board, p_lang, 'granted')
  on conflict (id) do update
    set nickname = excluded.nickname, avatar = excluded.avatar, grade_level = excluded.grade_level,
        board_id = excluded.board_id, lang = excluded.lang, consent_status = 'granted';

  insert into public.consents (profile_id, guardian_user_id, method, policy_version)
  values (p_id, auth.uid(), 'account_holder_declaration', p_policy_version);
  return p_id;
end $$;

revoke execute on function public.create_profile_with_consent(uuid, text, text, smallint, text, text, text) from public, anon;
grant execute on function public.create_profile_with_consent(uuid, text, text, smallint, text, text, text) to authenticated;
