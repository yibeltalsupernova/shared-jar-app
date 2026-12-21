-- Shared Jar App — Phase 3 performance hardening
-- Adds covering indexes for foreign keys and evaluates auth.uid() once per
-- statement in RLS predicates where possible. Authorization semantics are unchanged.
-- This is a forward migration; do not edit the previously applied Phase 3 schema.

begin;

-- Cover foreign keys that were identified by Supabase Performance Advisor.
create index if not exists idx_allocations_created_by
  on public.allocations(created_by);
create index if not exists idx_allocations_household_bucket
  on public.allocations(household_id, bucket_id);
create index if not exists idx_bucket_transactions_actor_user
  on public.bucket_transactions(actor_user_id);
create index if not exists idx_bucket_transactions_household_bucket
  on public.bucket_transactions(household_id, bucket_id);
create index if not exists idx_buckets_owner_user
  on public.buckets(owner_user_id);
create index if not exists idx_drawdown_plans_created_by
  on public.drawdown_plans(created_by);
create index if not exists idx_drawdown_plans_household_bucket
  on public.drawdown_plans(household_id, bucket_id);
create index if not exists idx_household_invitations_accepted_by
  on public.household_invitations(accepted_by);
create index if not exists idx_household_invitations_created_by
  on public.household_invitations(created_by);
create index if not exists idx_households_owner_user
  on public.households(owner_user_id);
create index if not exists idx_personal_entries_household_bucket
  on public.personal_entries(household_id, bucket_id);
create index if not exists idx_personal_entries_household_owner
  on public.personal_entries(household_id, owner_user_id);
create index if not exists idx_recurring_commitments_created_by
  on public.recurring_commitments(created_by);
create index if not exists idx_recurring_commitments_household_bucket
  on public.recurring_commitments(household_id, bucket_id);
create index if not exists idx_shared_activity_events_actor_user
  on public.shared_activity_events(actor_user_id);

-- Preserve the existing authorization predicates while wrapping auth.uid()
-- in a scalar subquery so PostgreSQL can treat it as a statement-level value.
alter policy allocations_insert_owner on public.allocations
  with check (
    public.is_household_owner(household_id)
    and created_by = (select auth.uid())
  );

alter policy bucket_transactions_select_authorized on public.bucket_transactions
  using (
    public.is_household_member(household_id)
    and exists (
      select 1 from public.buckets b
      where b.id = bucket_transactions.bucket_id
        and b.household_id = bucket_transactions.household_id
        and (b.is_private = false or b.owner_user_id = (select auth.uid()))
    )
  );

alter policy buckets_insert_owner_or_self_allowance on public.buckets
  with check (
    public.is_household_member(household_id)
    and (
      (bucket_type = 'personal_allowance'
        and owner_user_id = (select auth.uid()) and is_private = true)
      or
      (bucket_type <> 'personal_allowance'
        and owner_user_id is null and is_private = false
        and public.is_household_owner(household_id))
    )
  );

alter policy buckets_select_authorized on public.buckets
  using (
    public.is_household_member(household_id)
    and (is_private = false or owner_user_id = (select auth.uid()))
  );

alter policy buckets_update_owner_or_allowance_owner on public.buckets
  using (
    public.is_household_member(household_id)
    and (
      (bucket_type = 'personal_allowance' and owner_user_id = (select auth.uid()))
      or
      (bucket_type <> 'personal_allowance' and public.is_household_owner(household_id))
    )
  )
  with check (
    public.is_household_member(household_id)
    and (
      (bucket_type = 'personal_allowance'
        and owner_user_id = (select auth.uid()) and is_private = true)
      or
      (bucket_type <> 'personal_allowance' and owner_user_id is null
        and is_private = false and public.is_household_owner(household_id))
    )
  );

alter policy drawdown_insert_owner on public.drawdown_plans
  with check (
    public.is_household_owner(household_id)
    and created_by = (select auth.uid())
  );

alter policy members_update_own_display_name on public.members
  using (user_id = (select auth.uid()) and status = 'active')
  with check (user_id = (select auth.uid()) and status = 'active');

alter policy personal_entries_select_owner on public.personal_entries
  using (owner_user_id = (select auth.uid()) and public.is_household_member(household_id));

alter policy personal_entries_insert_owner on public.personal_entries
  with check (
    owner_user_id = (select auth.uid())
    and public.is_household_member(household_id)
  );

alter policy personal_entries_update_owner on public.personal_entries
  using (owner_user_id = (select auth.uid()) and public.is_household_member(household_id))
  with check (owner_user_id = (select auth.uid()) and public.is_household_member(household_id));

alter policy personal_entries_delete_owner on public.personal_entries
  using (owner_user_id = (select auth.uid()) and public.is_household_member(household_id));

alter policy recurring_insert_owner on public.recurring_commitments
  with check (
    public.is_household_owner(household_id)
    and created_by = (select auth.uid())
  );

commit;
