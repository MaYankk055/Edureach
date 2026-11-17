begin;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test');

set local role anon;
select throws_ok(
  $$select public.create_profile_with_consent('11111111-0000-7000-8000-000000000001', 'Asha', 'sun', 4::smallint, 'CBSE', 'hi', 'v1')$$,
  '42501', null, 'anon cannot create a server profile');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select lives_ok(
  $$select public.create_profile_with_consent('11111111-0000-7000-8000-000000000001', 'Asha', 'sun', 4::smallint, 'CBSE', 'hi', 'v1')$$,
  'signed-in guardian can create a profile with consent');
select is((select consent_status from public.profiles where id = '11111111-0000-7000-8000-000000000001'),
  'granted', 'profile is stored with consent granted');
select is((select count(*)::int from public.consents), 1, 'a consent record is written');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select throws_ok(
  $$select public.create_profile_with_consent('11111111-0000-7000-8000-000000000001', 'Hijack', 'sun', 4::smallint, 'CBSE', 'en', 'v1')$$,
  '42501', null, 'another account cannot overwrite an existing profile id');
reset role;

select * from finish();
rollback;
