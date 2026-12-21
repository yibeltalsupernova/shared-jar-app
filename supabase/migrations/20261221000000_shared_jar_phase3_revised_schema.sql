-- Shared Jar App — Phase 3 revised PostgreSQL schema
-- Target: Supabase PostgreSQL 15+
-- Phase 3 security revision: ledger-controlled balances, portable token generation,
-- serialized ownership transfer, and deferred owner/member consistency checks.
-- GitHub docs/ remains the source of truth: keep this migration and its summary
-- synchronized with docs/DATABASE.md and docs/SECURITY.md.
-- Validation status: static revision only; execute on disposable PostgreSQL/Supabase
-- before production. Apply to a fresh database or adapt into a reviewed migration.
--
-- Security invariants:
-- 1. Membership is created only by the invitation acceptance RPC or household creation RPC.
-- 2. Invitation acceptance is authenticated, email-bound when requested, expiring, and single-use.
-- 3. Roles are assigned by database functions, never by client-supplied input.
-- 4. Shared buckets are household-visible; Personal Allowance details are owner-only.
-- 5. Household-aware composite foreign keys prevent cross-household bucket references.
-- 6. Shared financial mutations are owner-controlled pending the unresolved approval model.
-- 7. Personal entries and Personal Allowance ledger rows never enter shared activity.
-- 8. Bucket balances change only from the append-only bucket_transactions ledger
--    through post_bucket_transaction(); clients cannot write balances or ledger rows.
-- 9. Exactly one active owner membership matches households.owner_user_id at commit.

begin;

-- gen_random_uuid() is built into supported PostgreSQL versions (PG 13+); no
-- extension schema or pgcrypto placement is assumed. Invitation tokens are random
-- UUID material concatenated into a high-entropy bearer token and stored in an
-- owner-only table. Never expose the invitation table to ordinary members.

-- ---------------------------------------------------------------------------
-- 1. Core tables
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our Household'
    check (char_length(trim(name)) between 1 and 100),
  currency text not null default 'USD'
    check (currency ~ '^[A-Z]{3}$'),
  pay_cadence text not null
    check (pay_cadence in ('weekly', 'biweekly', 'monthly')),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, owner_user_id)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null
    check (char_length(trim(display_name)) between 1 and 80),
  role text not null default 'member'
    check (role in ('owner', 'member')),
  status text not null default 'active'
    check (status in ('active', 'removed')),
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (household_id, user_id),
  unique (household_id, user_id, status)
);

create index members_user_active_idx
  on public.members(user_id, household_id) where status = 'active';

create unique index one_active_owner_per_household
  on public.members(household_id)
  where role = 'owner' and status = 'active';

-- No reusable public invite_code. A random 256-bit bearer token is returned once
-- to the owner and stored in this owner-readable, RLS-protected table. Ordinary
-- members and outsiders cannot select invitation rows. Token storage is raw rather
-- than hashed to avoid a pgcrypto dependency; retain short expiry and restrict DB access.
create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  invited_email text,
  token_value text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  check (invited_email is null or invited_email = lower(trim(invited_email))),
  check (expires_at > created_at),
  check (not (accepted_at is not null and revoked_at is not null))
);

create index household_invitations_household_idx
  on public.household_invitations(household_id, created_at desc);

create table public.buckets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_user_id uuid references auth.users(id) on delete restrict,
  bucket_type text not null check (
    bucket_type in (
      'fixed_obligations',
      'safety_reserve',
      'future_goals',
      'personal_allowance'
    )
  ),
  label text not null check (char_length(trim(label)) between 1 and 80),
  target_amount numeric(14,2) not null default 0 check (target_amount >= 0),
  target_percent numeric(5,2) check (target_percent between 0 and 100),
  balance numeric(14,2) not null default 0 check (balance >= 0), -- ledger-maintained; no client write grant
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  -- Shared bucket types have no owner and are public to the household.
  -- Personal Allowance is private and has exactly one owner.
  check (
    (bucket_type = 'personal_allowance'
      and owner_user_id is not null and is_private = true)
    or
    (bucket_type <> 'personal_allowance'
      and owner_user_id is null and is_private = false)
  ),
  foreign key (household_id, owner_user_id)
    references public.members(household_id, user_id)
    deferrable initially immediate
);

create unique index one_shared_bucket_per_type
  on public.buckets(household_id, bucket_type)
  where owner_user_id is null;

create unique index one_personal_allowance_per_member
  on public.buckets(household_id, owner_user_id)
  where bucket_type = 'personal_allowance';


-- Append-only financial ledger. Positive amounts credit a bucket; negative amounts
-- debit it. Personal rows are owner-only and never copied to shared_activity_events.
create table public.bucket_transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  bucket_id uuid not null,
  actor_user_id uuid not null references auth.users(id),
  amount numeric(14,2) not null check (amount <> 0),
  transaction_type text not null check (transaction_type in ('allocation','spend','withdrawal','refill','adjustment')),
  memo text check (memo is null or char_length(memo) <= 240),
  created_at timestamptz not null default now(),
  foreign key (household_id, bucket_id)
    references public.buckets(household_id, id) on delete restrict
);
create index bucket_transactions_household_date_idx
  on public.bucket_transactions(household_id, created_at desc);
create index bucket_transactions_bucket_date_idx
  on public.bucket_transactions(bucket_id, created_at desc);

create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid not null,
  amount numeric(14,2) not null check (amount >= 0),
  payday_date date not null default current_date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (household_id, bucket_id)
    references public.buckets(household_id, id) on delete cascade
);

create index allocations_household_date_idx
  on public.allocations(household_id, payday_date desc);

create table public.personal_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  bucket_id uuid not null,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14,2) not null,
  note text check (note is null or char_length(note) <= 500),
  entry_date date not null default current_date,
  created_at timestamptz not null default now(),
  foreign key (household_id, bucket_id)
    references public.buckets(household_id, id) on delete cascade,
  foreign key (household_id, owner_user_id)
    references public.members(household_id, user_id) on delete restrict
);

create index personal_entries_owner_date_idx
  on public.personal_entries(owner_user_id, entry_date desc);

create table public.recurring_commitments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 120),
  amount numeric(14,2) not null check (amount >= 0),
  billing_cycle text not null
    check (billing_cycle in ('monthly', 'quarterly', 'yearly')),
  next_review_date date not null,
  status text not null default 'keep'
    check (status in ('keep', 'pause_review', 'cancel')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (household_id, bucket_id)
    references public.buckets(household_id, id) on delete set null (bucket_id)
);

create index recurring_household_review_idx
  on public.recurring_commitments(household_id, next_review_date);

create table public.drawdown_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid not null,
  amount_withdrawn numeric(14,2) not null check (amount_withdrawn > 0),
  reason text check (reason is null or char_length(reason) <= 500),
  refill_months integer not null check (refill_months between 1 and 36),
  monthly_refill numeric(14,2)
    generated always as (round(amount_withdrawn / refill_months, 2)) stored,
  status text not null default 'active'
    check (status in ('active', 'completed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (household_id, bucket_id)
    references public.buckets(household_id, id) on delete cascade
);

create index drawdown_household_status_idx
  on public.drawdown_plans(household_id, status);

-- Shared-only audit trail. Never write Personal Allowance entries or notes here.
create table public.shared_activity_events (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null check (char_length(summary) <= 240),
  created_at timestamptz not null default now()
);

create index shared_activity_household_created_idx
  on public.shared_activity_events(household_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Integrity triggers
-- ---------------------------------------------------------------------------

create or replace function public.validate_bucket_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.bucket_type = 'personal_allowance' then
    if not exists (
      select 1 from public.members m
      where m.household_id = new.household_id
        and m.user_id = new.owner_user_id
        and m.status = 'active'
    ) then
      raise exception 'Personal Allowance owner must be an active household member'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger buckets_validate_owner
before insert or update of household_id, owner_user_id, bucket_type, is_private
on public.buckets
for each row execute function public.validate_bucket_membership();

create or replace function public.validate_personal_entry_bucket()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.buckets b
    join public.members m
      on m.household_id = b.household_id
     and m.user_id = new.owner_user_id
     and m.status = 'active'
    where b.id = new.bucket_id
      and b.household_id = new.household_id
      and b.bucket_type = 'personal_allowance'
      and b.is_private = true
      and b.owner_user_id = new.owner_user_id
  ) then
    raise exception 'Entry must belong to the authenticated owner''s Personal Allowance'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger personal_entries_validate_bucket
before insert or update of household_id, bucket_id, owner_user_id
on public.personal_entries
for each row execute function public.validate_personal_entry_bucket();


create or replace function public.validate_allocation_bucket()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.buckets b where b.id = new.bucket_id
    and b.household_id = new.household_id and b.is_private = false
    and b.bucket_type <> 'personal_allowance') then
    raise exception 'Allocations may reference shared buckets only' using errcode = '23514';
  end if;
  return new;
end; $$;
create trigger allocations_validate_shared_bucket
before insert or update of household_id, bucket_id on public.allocations
for each row execute function public.validate_allocation_bucket();

-- Ledger trigger is the sole writer of buckets.balance. It locks the bucket row,
-- prevents negative balances, and writes shared activity only for shared buckets.
create or replace function public.apply_bucket_transaction()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_private boolean; v_balance numeric(14,2); v_type text;
begin
  select is_private, balance, bucket_type into v_private, v_balance, v_type
  from public.buckets where id = new.bucket_id and household_id = new.household_id
  for update;
  if not found then raise exception 'Bucket not found' using errcode = '23503'; end if;
  if v_balance + new.amount < 0 then
    raise exception 'Transaction would make bucket balance negative' using errcode = '23514';
  end if;
  update public.buckets set balance = balance + new.amount
    where id = new.bucket_id and household_id = new.household_id;
  if not v_private and v_type <> 'personal_allowance' then
    insert into public.shared_activity_events
      (household_id, actor_user_id, event_type, entity_type, entity_id, summary)
    values (new.household_id, new.actor_user_id, 'bucket_transaction.posted',
      'bucket', new.bucket_id, 'A shared bucket balance was updated.');
  end if;
  return new;
end; $$;
create trigger bucket_transactions_apply_balance
after insert on public.bucket_transactions
for each row execute function public.apply_bucket_transaction();

create or replace function public.validate_commitment_bucket()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.bucket_id is not null and not exists (
    select 1 from public.buckets b
    where b.id = new.bucket_id
      and b.household_id = new.household_id
      and b.bucket_type <> 'personal_allowance'
      and b.is_private = false
  ) then
    raise exception 'Recurring commitment must reference a shared bucket'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger recurring_commitments_validate_bucket
before insert or update of household_id, bucket_id
on public.recurring_commitments
for each row execute function public.validate_commitment_bucket();

create or replace function public.validate_drawdown_bucket()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.buckets b
    where b.id = new.bucket_id
      and b.household_id = new.household_id
      and b.bucket_type = 'safety_reserve'
      and b.is_private = false
  ) then
    raise exception 'Drawdown plan must reference this household''s Safety Reserve'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger drawdown_plans_validate_bucket
before insert or update of household_id, bucket_id
on public.drawdown_plans
for each row execute function public.validate_drawdown_bucket();

-- Append-only shared event helpers.
create or replace function public.log_shared_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  h_id uuid;
  actor uuid;
  ent_id uuid;
  ent_type text;
  summary_text text;
begin
  h_id := new.household_id;
  actor := auth.uid();
  ent_id := new.id;
  ent_type := tg_table_name;
  summary_text := case tg_table_name
    when 'allocations' then 'A payday allocation was recorded.'
    when 'drawdown_plans' then 'A Safety Reserve refill plan was created.'
    else 'A recurring commitment was added.'
  end;
  insert into public.shared_activity_events
    (household_id, actor_user_id, event_type, entity_type, entity_id, summary)
  values
    (h_id, actor, tg_table_name || '.created', ent_type, ent_id, summary_text);
  return new;
end;
$$;

create trigger allocations_log_insert
after insert on public.allocations
for each row execute function public.log_shared_insert();

create trigger drawdown_plans_log_insert
after insert on public.drawdown_plans
for each row execute function public.log_shared_insert();

create trigger recurring_commitments_log_insert
after insert on public.recurring_commitments
for each row execute function public.log_shared_insert();

-- Deferred cross-table invariant: every household has exactly one active owner
-- membership and it must match households.owner_user_id. Deferral permits the
-- household + first membership and ownership-transfer statements to be atomic.
create or replace function public.assert_household_owner_consistency()
returns trigger
language plpgsql
security definer
set search_path = public
as $owner_check$
declare
  v_new_row jsonb;
  v_old_row jsonb;
  v_new_household uuid;
  v_old_household uuid;
  v_household uuid;
  v_owner uuid;
  v_member_owner uuid;
  v_count integer;
begin
  -- NEW is an unassigned trigger record during DELETE, so never pass it to
  -- to_jsonb() in that operation. JSON extraction also avoids referencing a
  -- table-specific record field that does not exist on the other trigger table.
  if tg_op = 'DELETE' then
    v_new_row := null;
    v_old_row := to_jsonb(old);
  elsif tg_op = 'INSERT' then
    v_new_row := to_jsonb(new);
    v_old_row := null;
  else
    v_new_row := to_jsonb(new);
    v_old_row := to_jsonb(old);
  end if;

  if tg_table_name = 'households' then
    v_new_household := nullif(v_new_row ->> 'id', '')::uuid;
    v_old_household := nullif(v_old_row ->> 'id', '')::uuid;
  elsif tg_table_name = 'members' then
    v_new_household := nullif(v_new_row ->> 'household_id', '')::uuid;
    v_old_household := nullif(v_old_row ->> 'household_id', '')::uuid;
  else
    raise exception 'Unexpected table for owner consistency trigger: %', tg_table_name
      using errcode = '22023';
  end if;

  -- On a member household_id update, validate both affected households.
  -- On DELETE, only OLD is populated; a deleted household itself is already
  -- absent and is intentionally skipped below.
  for v_household in
    select distinct affected.household_id
    from (values (v_new_household), (v_old_household)) as affected(household_id)
    where affected.household_id is not null
  loop
    select owner_user_id
      into v_owner
      from public.households
      where id = v_household;

    if not found then
      continue;
    end if;

    select count(*), (array_agg(user_id))[1]
      into v_count, v_member_owner
      from public.members
      where household_id = v_household
        and role = 'owner'
        and status = 'active';

    if v_count <> 1 or v_member_owner is distinct from v_owner then
      raise exception 'Household owner must match exactly one active owner membership'
        using errcode = '23514';
    end if;
  end loop;

  return null;
end;
$owner_check$;
create constraint trigger households_owner_consistency
 after insert or update of owner_user_id on public.households
 deferrable initially deferred for each row
 execute function public.assert_household_owner_consistency();
create constraint trigger members_owner_consistency
 after insert or update or delete on public.members
 deferrable initially deferred for each row
 execute function public.assert_household_owner_consistency();

-- ---------------------------------------------------------------------------
-- 3. Hardened authorization helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_household_member(h_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = h_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.is_household_owner(h_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = h_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
      and m.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. Narrow, server-controlled lifecycle functions
-- ---------------------------------------------------------------------------

create or replace function public.create_household(
  p_name text,
  p_currency text,
  p_pay_cadence text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_household uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_pay_cadence not in ('weekly', 'biweekly', 'monthly') then
    raise exception 'Invalid pay cadence' using errcode = '22023';
  end if;
  insert into public.households(name, currency, pay_cadence, owner_user_id)
  values (
    coalesce(nullif(trim(p_name), ''), 'Our Household'),
    upper(coalesce(nullif(trim(p_currency), ''), 'USD')),
    p_pay_cadence,
    v_user
  )
  returning id into v_household;

  insert into public.members(household_id, user_id, display_name, role)
  values (v_household, v_user, trim(p_display_name), 'owner');

  return v_household;
end;
$$;

create or replace function public.create_household_invitation(
  p_household_id uuid,
  p_invited_email text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_email text := case
    when p_invited_email is null or trim(p_invited_email) = '' then null
    else lower(trim(p_invited_email))
  end;
begin
  if auth.uid() is null or not public.is_household_owner(p_household_id) then
    raise exception 'Only the household owner can invite members'
      using errcode = '42501';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid invitation email' using errcode = '22023';
  end if;

  insert into public.household_invitations
    (household_id, invited_email, token_value, expires_at, created_by)
  values (
    p_household_id, v_email, v_token,
    now() + interval '7 days', auth.uid()
  );
  return v_token; -- return once to the owner; raw token is stored in owner-only table
end;
$$;

create or replace function public.accept_household_invitation(
  p_token text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.household_invitations%rowtype;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_token is null or length(p_token) <> 64 then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;

  select * into v_inv
  from public.household_invitations
  where token_value = p_token
  for update;

  if not found
     or v_inv.accepted_at is not null
     or v_inv.revoked_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'Invitation is invalid, expired, revoked, or already used'
      using errcode = '22023';
  end if;

  if v_inv.invited_email is not null and v_inv.invited_email <> v_email then
    raise exception 'Invitation email does not match the signed-in account'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.members
    where household_id = v_inv.household_id and user_id = v_user
  ) then
    raise exception 'Account already has a membership record for this household'
      using errcode = '23505';
  end if;

  insert into public.members(household_id, user_id, display_name, role, status)
  values (v_inv.household_id, v_user, trim(p_display_name), 'member', 'active');

  update public.household_invitations
  set accepted_by = v_user, accepted_at = now()
  where id = v_inv.id;

  return v_inv.household_id;
end;
$$;

create or replace function public.revoke_household_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.household_invitations i
  set revoked_at = now()
  where i.id = p_invitation_id
    and i.accepted_at is null
    and i.revoked_at is null
    and public.is_household_owner(i.household_id);
  if not found then
    raise exception 'Invitation not found or not revocable by this user'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function public.remove_household_member(
  p_household_id uuid,
  p_member_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_household_owner(p_household_id) then
    raise exception 'Only the household owner can remove a member'
      using errcode = '42501';
  end if;
  if p_member_user_id = auth.uid() then
    raise exception 'Transfer ownership before leaving the household'
      using errcode = '22023';
  end if;
  update public.members
  set status = 'removed', removed_at = now()
  where household_id = p_household_id
    and user_id = p_member_user_id
    and role = 'member'
    and status = 'active';
  if not found then
    raise exception 'Active non-owner membership not found'
      using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.transfer_household_ownership(
  p_household_id uuid,
  p_new_owner_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_current_owner uuid;
begin
  -- Serialize transfers and all owner changes for this household first.
  select owner_user_id into v_current_owner
    from public.households where id = p_household_id for update;
  if not found then raise exception 'Household not found' using errcode = 'P0002'; end if;
  if auth.uid() is null or v_current_owner <> auth.uid()
     or not public.is_household_owner(p_household_id) then
    raise exception 'Only the current owner can transfer ownership' using errcode = '42501';
  end if;
  if p_new_owner_user_id = auth.uid() then
    raise exception 'The selected user is already the owner' using errcode = '22023';
  end if;
  if not exists (select 1 from public.members where household_id = p_household_id
      and user_id = p_new_owner_user_id and status = 'active' and role = 'member') then
    raise exception 'New owner must be an active household member' using errcode = '22023';
  end if;
  -- Demote old owner before promoting new owner to satisfy the partial unique index.
  update public.members set role = 'member'
    where household_id = p_household_id and user_id = v_current_owner and role = 'owner';
  update public.members set role = 'owner'
    where household_id = p_household_id and user_id = p_new_owner_user_id and status = 'active';
  update public.households set owner_user_id = p_new_owner_user_id where id = p_household_id;
end;
$$;

-- Ledger-only balance mutation RPC. Shared bucket writes are owner-only in this
-- conservative baseline; a Personal Allowance can only be changed by its owner.
create or replace function public.post_bucket_transaction(
  p_household_id uuid, p_bucket_id uuid, p_amount numeric,
  p_transaction_type text, p_memo text default null
)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_private boolean; v_owner uuid; v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_amount is null or p_amount = 0 or p_transaction_type not in
    ('allocation','spend','withdrawal','refill','adjustment') then
    raise exception 'Invalid ledger transaction' using errcode = '22023';
  end if;
  select is_private, owner_user_id into v_private, v_owner from public.buckets
    where id = p_bucket_id and household_id = p_household_id for update;
  if not found then raise exception 'Bucket not found' using errcode = 'P0002'; end if;
  if not public.is_household_member(p_household_id) then
    raise exception 'Active household membership required' using errcode = '42501';
  end if;
  if (v_private and v_owner <> v_user) or (not v_private and not public.is_household_owner(p_household_id)) then
    raise exception 'Not authorized to mutate this bucket' using errcode = '42501';
  end if;
  insert into public.bucket_transactions(household_id,bucket_id,actor_user_id,amount,transaction_type,memo)
    values (p_household_id,p_bucket_id,v_user,p_amount,p_transaction_type,p_memo)
    returning id into v_id;
  return v_id;
end; $$;

-- ---------------------------------------------------------------------------
-- 5. RLS enablement and policies
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.household_invitations enable row level security;
alter table public.buckets enable row level security;
alter table public.allocations enable row level security;
alter table public.personal_entries enable row level security;
alter table public.recurring_commitments enable row level security;
alter table public.drawdown_plans enable row level security;
alter table public.shared_activity_events enable row level security;
alter table public.bucket_transactions enable row level security;

-- Remove inherited/legacy policies if this is adapted over the old schema.
drop policy if exists household_select on public.households;
drop policy if exists household_update on public.households;
drop policy if exists members_select on public.members;
drop policy if exists members_insert_self on public.members;
drop policy if exists buckets_select on public.buckets;
drop policy if exists buckets_insert on public.buckets;
drop policy if exists buckets_update on public.buckets;
drop policy if exists allocations_select on public.allocations;
drop policy if exists allocations_insert on public.allocations;
drop policy if exists personal_entries_owner_only on public.personal_entries;
drop policy if exists recurring_select on public.recurring_commitments;
drop policy if exists recurring_all on public.recurring_commitments;
drop policy if exists drawdown_select on public.drawdown_plans;
drop policy if exists drawdown_insert on public.drawdown_plans;

create policy households_select_member
on public.households for select
using (public.is_household_member(id));

create policy households_update_owner
on public.households for update
using (public.is_household_owner(id))
with check (public.is_household_owner(id));

create policy members_select_household
on public.members for select
using (public.is_household_member(household_id));

create policy members_update_own_display_name
on public.members for update
using (user_id = auth.uid() and status = 'active')
with check (user_id = auth.uid() and status = 'active');

create policy invitations_select_owner
on public.household_invitations for select
using (public.is_household_owner(household_id));

create policy buckets_select_authorized
on public.buckets for select
using (
  public.is_household_member(household_id)
  and (is_private = false or owner_user_id = auth.uid())
);

create policy buckets_insert_owner_or_self_allowance
on public.buckets for insert
with check (
  public.is_household_member(household_id)
  and (
    (bucket_type = 'personal_allowance'
      and owner_user_id = auth.uid() and is_private = true)
    or
    (bucket_type <> 'personal_allowance'
      and owner_user_id is null and is_private = false
      and public.is_household_owner(household_id))
  )
);

create policy buckets_update_owner_or_allowance_owner
on public.buckets for update
using (
  public.is_household_member(household_id)
  and (
    (bucket_type = 'personal_allowance' and owner_user_id = auth.uid())
    or
    (bucket_type <> 'personal_allowance' and public.is_household_owner(household_id))
  )
)
with check (
  public.is_household_member(household_id)
  and (
    (bucket_type = 'personal_allowance' and owner_user_id = auth.uid()
      and is_private = true)
    or
    (bucket_type <> 'personal_allowance' and owner_user_id is null
      and is_private = false and public.is_household_owner(household_id))
  )
);

create policy allocations_select_member
on public.allocations for select
using (public.is_household_member(household_id));

-- Conservative default pending the product decision on multi-member payday approval.
create policy allocations_insert_owner
on public.allocations for insert
with check (
  public.is_household_owner(household_id)
  and created_by = auth.uid()
);

create policy personal_entries_select_owner
on public.personal_entries for select
using (owner_user_id = auth.uid() and public.is_household_member(household_id));

create policy personal_entries_insert_owner
on public.personal_entries for insert
with check (
  owner_user_id = auth.uid()
  and public.is_household_member(household_id)
);

create policy personal_entries_update_owner
on public.personal_entries for update
using (owner_user_id = auth.uid() and public.is_household_member(household_id))
with check (owner_user_id = auth.uid() and public.is_household_member(household_id));

create policy personal_entries_delete_owner
on public.personal_entries for delete
using (owner_user_id = auth.uid() and public.is_household_member(household_id));

create policy recurring_select_member
on public.recurring_commitments for select
using (public.is_household_member(household_id));

create policy recurring_insert_owner
on public.recurring_commitments for insert
with check (public.is_household_owner(household_id) and created_by = auth.uid());

create policy recurring_update_owner
on public.recurring_commitments for update
using (public.is_household_owner(household_id))
with check (public.is_household_owner(household_id));

create policy recurring_delete_owner
on public.recurring_commitments for delete
using (public.is_household_owner(household_id));

create policy drawdown_select_member
on public.drawdown_plans for select
using (public.is_household_member(household_id));

create policy drawdown_insert_owner
on public.drawdown_plans for insert
with check (public.is_household_owner(household_id) and created_by = auth.uid());

create policy drawdown_update_owner
on public.drawdown_plans for update
using (public.is_household_owner(household_id))
with check (public.is_household_owner(household_id));

create policy drawdown_delete_owner
on public.drawdown_plans for delete
using (public.is_household_owner(household_id));

create policy bucket_transactions_select_authorized
on public.bucket_transactions for select
using (public.is_household_member(bucket_transactions.household_id) and exists (
  select 1 from public.buckets b where b.id = bucket_transactions.bucket_id
    and b.household_id = bucket_transactions.household_id
    and (b.is_private = false or b.owner_user_id = auth.uid())
));

create policy activity_select_member
on public.shared_activity_events for select
using (public.is_household_member(household_id));

-- ---------------------------------------------------------------------------
-- 6. Grants: deny direct lifecycle/role/invitation writes
-- ---------------------------------------------------------------------------

revoke all on public.households, public.members, public.household_invitations,
  public.buckets, public.allocations, public.personal_entries,
  public.recurring_commitments, public.drawdown_plans,
  public.shared_activity_events, public.bucket_transactions from anon, authenticated;

grant select on public.households, public.members, public.household_invitations,
  public.buckets, public.allocations, public.personal_entries,
  public.recurring_commitments, public.drawdown_plans,
  public.shared_activity_events, public.bucket_transactions to authenticated;

grant update (name, currency, pay_cadence)
  on public.households to authenticated;

grant update (display_name) on public.members to authenticated;

grant insert (household_id, owner_user_id, bucket_type, label, target_amount,
              target_percent, is_private)
  on public.buckets to authenticated;
grant update (label, target_amount, target_percent, is_private)
  on public.buckets to authenticated;

grant insert (household_id, bucket_id, amount, payday_date, created_by)
  on public.allocations to authenticated;

grant insert (household_id, bucket_id, owner_user_id, amount, note, entry_date),
      update (bucket_id, amount, note, entry_date),
      delete on public.personal_entries to authenticated;

grant insert (household_id, bucket_id, title, amount, billing_cycle,
              next_review_date, status, created_by),
      update (bucket_id, title, amount, billing_cycle, next_review_date, status),
      delete on public.recurring_commitments to authenticated;

grant insert (household_id, bucket_id, amount_withdrawn, reason,
              refill_months, status, created_by),
      update (amount_withdrawn, reason, refill_months, status),
      delete on public.drawdown_plans to authenticated;

-- Functions are not executable by PUBLIC by default in a hardened deployment.
revoke all on function public.is_household_member(uuid) from public, anon;
revoke all on function public.is_household_owner(uuid) from public, anon;
revoke all on function public.create_household(text,text,text,text) from public, anon;
revoke all on function public.create_household_invitation(uuid,text) from public, anon;
revoke all on function public.accept_household_invitation(text,text) from public, anon;
revoke all on function public.revoke_household_invitation(uuid) from public, anon;
revoke all on function public.remove_household_member(uuid,uuid) from public, anon;
revoke all on function public.transfer_household_ownership(uuid,uuid) from public, anon;
revoke all on function public.post_bucket_transaction(uuid,uuid,numeric,text,text) from public, anon;

grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_household_owner(uuid) to authenticated;
grant execute on function public.create_household(text,text,text,text) to authenticated;
grant execute on function public.create_household_invitation(uuid,text) to authenticated;
grant execute on function public.accept_household_invitation(text,text) to authenticated;
grant execute on function public.revoke_household_invitation(uuid) to authenticated;
grant execute on function public.remove_household_member(uuid,uuid) to authenticated;
grant execute on function public.transfer_household_ownership(uuid,uuid) to authenticated;
grant execute on function public.post_bucket_transaction(uuid,uuid,numeric,text,text) to authenticated;

-- Trigger functions are not callable directly by clients.
revoke all on function public.validate_bucket_membership() from public, anon, authenticated;
revoke all on function public.validate_personal_entry_bucket() from public, anon, authenticated;
revoke all on function public.validate_allocation_bucket() from public, anon, authenticated;
revoke all on function public.apply_bucket_transaction() from public, anon, authenticated;
revoke all on function public.assert_household_owner_consistency() from public, anon, authenticated;
revoke all on function public.validate_commitment_bucket() from public, anon, authenticated;
revoke all on function public.validate_drawdown_bucket() from public, anon, authenticated;
revoke all on function public.log_shared_insert() from public, anon, authenticated;

commit;

-- PHASE 3 SECURITY SUMMARY (keep synchronized with GitHub docs/)
-- * Shared bucket types remain visible to all active household members.
-- * Personal Allowance buckets, entries, and ledger rows are owner-only under RLS.
-- * Personal Allowance transactions never create shared_activity_events rows.
-- * buckets.balance is updated only by apply_bucket_transaction() from the
--   append-only bucket_transactions ledger; authenticated/anon have no balance
--   INSERT/UPDATE column privilege and no direct ledger INSERT/UPDATE/DELETE.
-- * post_bucket_transaction() is the only client-callable balance mutation RPC.
-- * Invitation bearer tokens use built-in gen_random_uuid() and require no
--   pgcrypto/extension schema assumption. The invitation table is owner-readable.
-- * Ownership transfer locks the household row FOR UPDATE; a partial unique index
--   permits at most one active owner; deferred triggers enforce owner_id parity.
-- * This is still a migration draft until executable tests pass on disposable
--   PostgreSQL and Supabase environments. Do not deploy directly to production.
-- * Shared allocation/commitment/drawdown write policy remains owner-only pending
--   the product's multi-member approval decision.
-- * Account deletion, archival, and retention remain separate lifecycle decisions.