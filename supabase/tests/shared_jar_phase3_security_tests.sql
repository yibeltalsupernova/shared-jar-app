-- Shared Jar App — Phase 3 executable security regression tests
-- Run ONLY on a disposable PostgreSQL/Supabase database after applying the
-- matching Phase 3 migration. Replace the four UUIDs below with existing
-- auth.users IDs (confirmed users): owner A, member A, owner B, outsider.
-- Execute the whole file in one privileged SQL session. Tests switch to the
-- authenticated role and set JWT claims to exercise RLS and grants.
-- The transaction is rolled back; fixture data is not retained.
--
-- GitHub docs/ is authoritative. Keep docs/DATABASE.md and docs/SECURITY.md
-- synchronized with the migration's Phase 3 security summary.

begin;

create temporary table test_ids (
  owner_a uuid not null, member_a uuid not null,
  owner_b uuid not null, outsider uuid not null
) on commit drop;
insert into test_ids values
 ('11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444');

create or replace function pg_temp.assert_true(p_ok boolean, p_message text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then
    raise exception 'SECURITY TEST FAILED: %', p_message;
  end if;
end; $$;

create or replace function pg_temp.expect_denied(p_sql text, p_message text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception 'SECURITY TEST FAILED (unexpected success): %', p_message;
  exception
    when insufficient_privilege or check_violation or foreign_key_violation or
         invalid_parameter_value or no_data_found or unique_violation then
      null;
  end;
end; $$;

grant select on test_ids to authenticated;
grant execute on function pg_temp.assert_true(boolean,text) to authenticated;
grant execute on function pg_temp.expect_denied(text,text) to authenticated;

-- Privileged fixtures: two households, shared buckets, and two private allowances.
do $$
declare a record; h_a uuid; h_b uuid; b_shared uuid; b_safety uuid;
        b_personal_member uuid; b_personal_owner uuid; b_shared_b uuid;
begin
  select * into a from test_ids;
  insert into public.households(name,currency,pay_cadence,owner_user_id)
    values ('Test A','USD','monthly',a.owner_a) returning id into h_a;
  insert into public.members(household_id,user_id,display_name,role) values
    (h_a,a.owner_a,'Owner A','owner'),(h_a,a.member_a,'Member A','member');
  insert into public.households(name,currency,pay_cadence,owner_user_id)
    values ('Test B','USD','monthly',a.owner_b) returning id into h_b;
  insert into public.members(household_id,user_id,display_name,role)
    values (h_b,a.owner_b,'Owner B','owner');
  insert into public.buckets(household_id,bucket_type,label)
    values (h_a,'fixed_obligations','Shared obligations') returning id into b_shared;
  insert into public.buckets(household_id,bucket_type,label)
    values (h_a,'safety_reserve','Safety Reserve') returning id into b_safety;
  insert into public.buckets(household_id,bucket_type,label)
    values (h_b,'fixed_obligations','B shared') returning id into b_shared_b;
  insert into public.buckets(household_id,owner_user_id,bucket_type,label,is_private)
    values (h_a,a.member_a,'personal_allowance','Member A private',true)
    returning id into b_personal_member;
  insert into public.buckets(household_id,owner_user_id,bucket_type,label,is_private)
    values (h_a,a.owner_a,'personal_allowance','Owner A private',true)
    returning id into b_personal_owner;
  create temporary table test_fixtures(
    household_a uuid,household_b uuid,shared_a uuid,safety_a uuid,
    shared_b uuid,personal_member uuid,personal_owner uuid
  ) on commit drop;
  insert into test_fixtures values(h_a,h_b,b_shared,b_safety,b_shared_b,b_personal_member,b_personal_owner);
  grant select on test_fixtures to authenticated;
end; $$;

-- Confirm initial ownership parity and one-owner partial unique index.
select pg_temp.assert_true(
  (select count(*)=2 from public.members where role='owner' and status='active'),
  'each test household must have exactly one active owner');
select pg_temp.assert_true(
  exists(select 1 from pg_indexes where schemaname='public'
    and indexname='one_active_owner_per_household'),
  'partial unique active-owner index must exist');

-- T01: member sees shared buckets and own Personal Allowance, but not another's.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; n integer;
begin
  select * into f from test_fixtures;
  perform pg_temp.assert_true((select count(*)=1 from public.buckets where id=f.shared_a),
    'active member must see shared bucket');
  perform pg_temp.assert_true((select count(*)=1 from public.buckets where id=f.personal_member),
    'member must see own Personal Allowance');
  perform pg_temp.assert_true((select count(*)=0 from public.buckets where id=f.personal_owner),
    'member must not see another member Personal Allowance');
  perform pg_temp.assert_true((select count(*)=0 from public.buckets where id=f.shared_b),
    'member must not read another household bucket');
end; $$;
reset role;

-- Seed private ledger/entry rows as privileged. No shared event may be created.
do $$declare f record; a record; n_before integer;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  insert into public.personal_entries(household_id,bucket_id,owner_user_id,amount,note)
    values(f.household_a,f.personal_member,a.member_a,17,'private test note');
  select count(*) into n_before from public.shared_activity_events where household_id=f.household_a;
  -- Seed a positive opening credit, then a private debit. Neither may create
  -- shared activity, even when the ledger trigger runs.
  insert into public.bucket_transactions(household_id,bucket_id,actor_user_id,amount,transaction_type,memo)
    values(f.household_a,f.personal_member,a.member_a,20,'adjustment','opening fixture');
  insert into public.bucket_transactions(household_id,bucket_id,actor_user_id,amount,transaction_type,memo)
    values(f.household_a,f.personal_member,a.member_a,-3,'spend','private ledger test');
  perform pg_temp.assert_true((select count(*)=n_before from public.shared_activity_events
    where household_id=f.household_a),'Personal Allowance ledger must not create shared activity');
end; $$;

-- T02: private entry and ledger read/write isolation.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare n integer; f record;
begin
  select * into f from test_fixtures;
  select count(*) into n from public.personal_entries where bucket_id=f.personal_member;
  perform pg_temp.assert_true(n=0,'other household member cannot read private entries');
  select count(*) into n from public.bucket_transactions where bucket_id=f.personal_member;
  perform pg_temp.assert_true(n=0,'other household member cannot read private ledger');
  perform pg_temp.expect_denied(format(
    'insert into public.personal_entries(household_id,bucket_id,owner_user_id,amount) values (%L,%L,%L,1)',
    f.household_a,f.personal_member,(select owner_a from test_ids)),
    'other member cannot write to member A Personal Allowance');
  perform pg_temp.expect_denied(format(
    'select public.post_bucket_transaction(%L,%L,-1,''spend'',''unauthorized private write'')',
    f.household_a,f.personal_member),
    'other member cannot post to member A Personal Allowance');
end; $$;
reset role;

-- T03: own private ledger can be posted through RPC; direct ledger DML is denied.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; before_balance numeric; after_balance numeric; activity_before integer; activity_after integer; ledger_rows integer;
begin
  select * into f from test_fixtures;
  select balance into before_balance from public.buckets where id=f.personal_member;
  select count(*) into activity_before from public.shared_activity_events where household_id=f.household_a;
  perform public.post_bucket_transaction(f.household_a,f.personal_member,-2,'spend','own test');
  select balance into after_balance from public.buckets where id=f.personal_member;
  select count(*) into activity_after from public.shared_activity_events where household_id=f.household_a;
  perform pg_temp.assert_true(after_balance=before_balance-2,'RPC must apply private ledger balance');
  select count(*) into ledger_rows from public.bucket_transactions
    where bucket_id=f.personal_member and actor_user_id=auth.uid();
  perform pg_temp.assert_true(ledger_rows>=1,'allowance owner must read their own private ledger');
  perform pg_temp.assert_true(activity_after=activity_before,'private allowance RPC must not add shared activity');
  perform pg_temp.expect_denied(format('update public.buckets set balance=999 where id=%L',f.personal_member),
    'direct bucket balance update must be denied');
  perform pg_temp.expect_denied(format(
    'insert into public.buckets(household_id,bucket_type,label,balance) values (%L,''future_goals'',''direct balance insert'',100)',
    f.household_a),'direct bucket balance insert must be denied');
  perform pg_temp.expect_denied(format(
    'insert into public.bucket_transactions(household_id,bucket_id,actor_user_id,amount,transaction_type) values (%L,%L,auth.uid(),1,''adjustment'')',
    f.household_a,f.personal_member),'direct ledger insert must be denied');
end; $$;
reset role;

-- T04: owner can post shared transaction; member cannot. Shared activity is allowed.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record; n integer;
begin
  select * into f from test_fixtures;
  perform public.post_bucket_transaction(f.household_a,f.shared_a,10,'allocation','shared test');
  select count(*) into n from public.shared_activity_events where household_id=f.household_a
    and event_type='bucket_transaction.posted';
  perform pg_temp.assert_true(n>=1,'shared ledger event should be visible in shared activity');
  perform pg_temp.expect_denied(format('update public.buckets set balance=500 where id=%L',f.shared_a),
    'owner still cannot directly update shared balance');
end; $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record;
begin
  select * into f from test_fixtures;
  perform pg_temp.expect_denied(format(
    'select public.post_bucket_transaction(%L,%L,1,''adjustment'',''not owner'')',f.household_a,f.shared_a),
    'ordinary member cannot mutate shared bucket balance');
end; $$;
reset role;

-- T05: cross-household reads, writes, and links are blocked.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record;
begin
  select * into f from test_fixtures;
  perform pg_temp.assert_true((select count(*)=0 from public.buckets where id=f.shared_b),
    'Household A cannot read Household B bucket');
  perform pg_temp.expect_denied(format(
    'insert into public.allocations(household_id,bucket_id,amount,created_by) values (%L,%L,5,auth.uid())',
    f.household_a,f.shared_b),'cross-household allocation link must fail');
  perform pg_temp.expect_denied(format(
    'insert into public.recurring_commitments(household_id,bucket_id,title,amount,billing_cycle,next_review_date,created_by) values (%L,%L,''bad link'',1,''monthly'',current_date,auth.uid())',
    f.household_a,f.personal_member),'recurring commitment cannot link to private allowance');
  perform pg_temp.expect_denied(format(
    'insert into public.personal_entries(household_id,bucket_id,owner_user_id,amount) values (%L,%L,auth.uid(),1)',
    f.household_a,f.shared_a),'personal entry cannot link to shared bucket');
end; $$;
reset role;

-- T06: role self-promotion and owner-only invitation/removal controls.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; invite_token text; invite_id uuid;
begin
  select * into f from test_fixtures;
  perform pg_temp.expect_denied(format(
    'update public.members set role=''owner'' where household_id=%L and user_id=auth.uid()',f.household_a),
    'member cannot self-promote');
  perform pg_temp.expect_denied(format(
    'select public.create_household_invitation(%L,null)',f.household_a),
    'only owner can create invitation');
  perform pg_temp.expect_denied(format(
    'select public.remove_household_member(%L,%L)',f.household_a,(select owner_a from test_ids)),
    'only owner can remove member');
end; $$;
reset role;

-- T07: invitation visibility is tested WHILE member A is still active.
-- Owner creates invite; member must see zero invitation rows and cannot revoke.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record; token text;
begin
  select * into f from test_fixtures;
  token := public.create_household_invitation(f.household_a,'invitee@example.test');
  perform pg_temp.assert_true(length(token)=64,'invitation token must be generated');
  perform pg_temp.assert_true((select count(*)=1 from public.household_invitations
    where household_id=f.household_a),'owner can see own household invitation');
end; $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; inv uuid;
begin
  select * into f from test_fixtures;
  perform pg_temp.assert_true((select count(*)=0 from public.household_invitations
    where household_id=f.household_a),'active ordinary member cannot see invitation records');
  select id into inv from public.household_invitations where household_id=f.household_a limit 1;
  perform pg_temp.expect_denied(format('select public.revoke_household_invitation(%L)',inv),
    'ordinary member cannot revoke invitation');
end; $$;
reset role;

-- T08: invalid ownership transfers are denied; transfer requires active member.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record; a record;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  perform pg_temp.expect_denied(format('select public.transfer_household_ownership(%L,%L)',
    f.household_a,a.owner_a),'transfer to self must be rejected');
  perform pg_temp.expect_denied(format('select public.transfer_household_ownership(%L,%L)',
    f.household_a,a.outsider),'transfer to non-member must be rejected');
end; $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; a record;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  perform pg_temp.expect_denied(format('select public.transfer_household_ownership(%L,%L)',
    f.household_a,a.owner_b),'non-owner cannot transfer household ownership');
end; $$;
reset role;

-- T09: concurrency safeguards are present in the executable RPC definition.
select pg_temp.assert_true(
  position('for update' in lower(pg_get_functiondef('public.transfer_household_ownership(uuid,uuid)'::regprocedure)))>0,
  'ownership transfer RPC must lock household row FOR UPDATE');
select pg_temp.assert_true(
  exists(select 1 from pg_trigger where tgname in
    ('households_owner_consistency','members_owner_consistency') and tgconstraint <> 0),
  'deferred owner/member consistency constraint triggers must exist');

-- T10: privileged inconsistent owner write is rejected by deferred constraint trigger.
do $$declare f record; a record;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  begin
    update public.households set owner_user_id=a.owner_b where id=f.household_a;
    set constraints households_owner_consistency, members_owner_consistency immediate;
    raise exception 'SECURITY TEST FAILED: inconsistent owner change unexpectedly passed';
  exception when check_violation then
    set constraints all deferred;
  end;
end; $$;

-- T11: valid ownership transfer updates household owner and exactly one active owner.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record; a record; n integer; actual_owner uuid;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  perform public.transfer_household_ownership(f.household_a,a.member_a);
  select owner_user_id into actual_owner from public.households where id=f.household_a;
  select count(*) into n from public.members where household_id=f.household_a
    and role='owner' and status='active';
  perform pg_temp.assert_true(actual_owner=a.member_a,'household owner_id must update');
  perform pg_temp.assert_true(n=1,'exactly one active owner must remain');
  perform pg_temp.assert_true((select user_id=a.member_a from public.members
    where household_id=f.household_a and role='owner' and status='active'),
    'new owner membership must match household owner_id');
end; $$;
reset role;

-- T12: remove the former member only after the invitation-visibility test.
-- The new owner removes the former owner? Former owner is now member and is removable.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select member_a::text from test_ids),true);
do $$declare f record; a record;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  perform public.remove_household_member(f.household_a,a.owner_a);
end; $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_a::text from test_ids),true);
do $$declare f record; n integer;
begin
  select * into f from test_fixtures;
  perform pg_temp.assert_true(not private.is_household_member(f.household_a),
    'removed member must no longer be active household member');
  select count(*) into n from public.households where id=f.household_a;
  perform pg_temp.assert_true(n=0,'removed member loses household visibility');
  select count(*) into n from public.buckets where household_id=f.household_a;
  perform pg_temp.assert_true(n=0,'removed member loses shared and private bucket access');
  select count(*) into n from public.shared_activity_events where household_id=f.household_a;
  perform pg_temp.assert_true(n=0,'removed member loses shared activity access');
end; $$;
reset role;


-- T13: DELETE trigger path uses OLD JSON safely when NEW is unassigned.
do $owner_delete_test$
declare f record; a record;
begin
  select * into f from test_fixtures; select * into a from test_ids;
  begin
    delete from public.members
    where household_id=f.household_b and user_id=a.owner_b and role='owner';
    set constraints households_owner_consistency, members_owner_consistency immediate;
    raise exception 'SECURITY TEST FAILED: deleting the only active owner unexpectedly passed';
  exception when check_violation then
    set constraints all deferred;
  end;
end; $owner_delete_test$;


-- T14: authorization helpers are available to RLS only from the non-exposed
-- private schema; the public RPC names no longer exist.
select pg_temp.assert_true(
  to_regprocedure('private.is_household_member(uuid)') is not null
  and to_regprocedure('private.is_household_owner(uuid)') is not null,
  'both authorization helpers must exist in private schema');
select pg_temp.assert_true(
  to_regprocedure('public.is_household_member(uuid)') is null
  and to_regprocedure('public.is_household_owner(uuid)') is null,
  'authorization helper RPCs must not remain in public schema');
select pg_temp.assert_true(
  has_schema_privilege('authenticated','private','USAGE')
  and has_function_privilege('authenticated','private.is_household_member(uuid)','EXECUTE')
  and has_function_privilege('authenticated','private.is_household_owner(uuid)','EXECUTE'),
  'authenticated role needs private schema usage and helper execute for RLS');
select pg_temp.assert_true(
  not has_schema_privilege('anon','private','USAGE')
  and not has_function_privilege('anon','private.is_household_member(uuid)','EXECUTE')
  and not has_function_privilege('anon','private.is_household_owner(uuid)','EXECUTE'),
  'anon must not access private authorization helpers');

rollback;