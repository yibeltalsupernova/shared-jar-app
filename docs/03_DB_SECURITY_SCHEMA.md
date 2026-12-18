-- ============================================================
-- Shared Jar App — Phase 2: Database Schema & RLS Policies
-- Engine: Supabase (PostgreSQL 15+)
-- Core Guarantee: Shared buckets are household-visible;
-- Personal Allowance spending details stay strictly private.
-- ============================================================

-- 1. HOUSEHOLDS
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our Household',
  currency text not null default 'USD',
  pay_cadence text not null check (pay_cadence in ('weekly', 'biweekly', 'monthly')),
  invite_code text unique not null,
  created_at timestamptz not null default now()
);

-- 2. MEMBERS (links auth.users to a household)
create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  unique (household_id, user_id)
);

-- 3. BUCKETS (4 core primitives, customizable labels)
create table public.buckets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_user_id uuid references auth.users(id) on delete set null, -- NULL for shared buckets
  bucket_type text not null check (
    bucket_type in ('fixed_obligations', 'safety_reserve', 'future_goals', 'personal_allowance')
  ),
  label text not null,
  target_amount numeric(12,2) not null default 0,
  target_percent numeric(5,2), -- optional default split %
  balance numeric(12,2) not null default 0,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. ALLOCATIONS (Payday split log — agreed rulebook entries)
create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid not null references public.buckets(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  payday_date date not null default current_date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- 5. PERSONAL ENTRIES (Strictly PRIVATE notes/spends inside a Personal Allowance)
-- Household members CANNOT read each other's rows here.
create table public.personal_entries (
  id uuid primary key default gen_random_uuid(),
  bucket_id uuid not null references public.buckets(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null,
  note text,
  entry_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- 6. RECURRING COMMITMENTS (Renewal Checkpoints)
create table public.recurring_commitments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid references public.buckets(id) on delete set null,
  title text not null,
  amount numeric(12,2) not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'quarterly', 'yearly')),
  next_review_date date not null,
  status text not null default 'keep' check (status in ('keep', 'pause_review', 'cancel')),
  created_at timestamptz not null default now()
);

-- 7. DRAWDOWN PLANS (Safety Reserve Shock Absorber & Refill Schedule)
create table public.drawdown_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bucket_id uuid not null references public.buckets(id) on delete cascade,
  amount_withdrawn numeric(12,2) not null check (amount_withdrawn > 0),
  reason text,
  refill_months int not null check (refill_months between 1 and 36),
  monthly_refill numeric(12,2) generated always as (round(amount_withdrawn / refill_months, 2)) stored,
  status text not null default 'active' check (status in ('active', 'completed')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- ============================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.buckets enable row level security;
alter table public.allocations enable row level security;
alter table public.personal_entries enable row level security;
alter table public.recurring_commitments enable row level security;
alter table public.drawdown_plans enable row level security;

-- Helper: Check if current user belongs to a household
create or replace function public.is_household_member(h_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.members
    where household_id = h_id
      and user_id = auth.uid()
  );
$$;

-- HOUSEHOLDS: members can view/update their own household
create policy "household_select" on public.households
  for select using (public.is_household_member(id));
create policy "household_update" on public.households
  for update using (public.is_household_member(id));

-- MEMBERS: members can view everyone in their household
create policy "members_select" on public.members
  for select using (public.is_household_member(household_id));
create policy "members_insert_self" on public.members
  for insert with check (user_id = auth.uid());

-- BUCKETS: shared buckets visible to household; private allowance balance visible only to owner
create policy "buckets_select" on public.buckets
  for select using (
    public.is_household_member(household_id)
    and (is_private = false or owner_user_id = auth.uid())
  );
create policy "buckets_insert" on public.buckets
  for insert with check (public.is_household_member(household_id));
create policy "buckets_update" on public.buckets
  for update using (
    public.is_household_member(household_id)
    and (is_private = false or owner_user_id = auth.uid())
  );

-- ALLOCATIONS: household members can see agreed payday split amounts
create policy "allocations_select" on public.allocations
  for select using (public.is_household_member(household_id));
create policy "allocations_insert" on public.allocations
  for insert with check (
    public.is_household_member(household_id)
    and created_by = auth.uid()
  );

-- PERSONAL ENTRIES: STRICT PRIVACY WALL (only the owner can read/write)
create policy "personal_entries_owner_only" on public.personal_entries
  for all using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- RECURRING COMMITMENTS: shared household review
create policy "recurring_select" on public.recurring_commitments
  for select using (public.is_household_member(household_id));
create policy "recurring_all" on public.recurring_commitments
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- DRAWDOWN PLANS: shared Safety Reserve recovery plans
create policy "drawdown_select" on public.drawdown_plans
  for select using (public.is_household_member(household_id));
create policy "drawdown_insert" on public.drawdown_plans
  for insert with check (
    public.is_household_member(household_id)
    and created_by = auth.uid()
  );
