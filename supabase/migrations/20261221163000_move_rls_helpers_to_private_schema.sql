-- Shared Jar App — move RLS authorization helpers out of the exposed API schema.
-- Forward-only migration. Apply after the Phase 3 base + performance migrations.
-- Ensure Supabase API -> Exposed schemas does NOT include "private".
-- The authenticated role retains USAGE/EXECUTE so RLS policies can invoke the
-- helpers, but PostgREST cannot expose them as /rpc endpoints from this schema.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.is_household_member(h_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select exists (
    select 1
    from public.members m
    where m.household_id = h_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$function$;

create or replace function private.is_household_owner(h_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select exists (
    select 1
    from public.members m
    where m.household_id = h_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
      and m.status = 'active'
  );
$function$;

revoke all on function private.is_household_member(uuid) from public, anon;
revoke all on function private.is_household_owner(uuid) from public, anon;
grant execute on function private.is_household_member(uuid) to authenticated;
grant execute on function private.is_household_owner(uuid) to authenticated;

-- Update every policy expression that calls either helper. Preserve the
-- existing policy names, table, commands, predicates, and grants.
do $migration$
declare
  p record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for p in
    select pol.polname, pol.polrelid,
           pg_get_expr(pol.polqual, pol.polrelid) as using_expr,
           pg_get_expr(pol.polwithcheck, pol.polrelid) as check_expr
    from pg_policy pol
    join pg_class rel on rel.oid = pol.polrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public'
      and (
        coalesce(pg_get_expr(pol.polqual, pol.polrelid), '') like '%public.is_household_%'
        or coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '') like '%public.is_household_%'
      )
  loop
    v_using := p.using_expr;
    v_check := p.check_expr;
    if v_using is not null then
      v_using := replace(v_using, 'public.is_household_member', 'private.is_household_member');
      v_using := replace(v_using, 'public.is_household_owner', 'private.is_household_owner');
    end if;
    if v_check is not null then
      v_check := replace(v_check, 'public.is_household_member', 'private.is_household_member');
      v_check := replace(v_check, 'public.is_household_owner', 'private.is_household_owner');
    end if;
    v_sql := format('alter policy %I on %s', p.polname, p.polrelid::regclass);
    if v_using is not null then
      v_sql := v_sql || format(' using (%s)', v_using);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end;
$migration$;

-- Update SECURITY DEFINER/RPC function bodies that call the helpers. pg_get_functiondef
-- preserves each existing signature, body, grants, and other function attributes;
-- only the schema-qualified helper references are changed.
do $migration$
declare
  f record;
  v_definition text;
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and (
        p.prosrc like '%public.is_household_member%'
        or p.prosrc like '%public.is_household_owner%'
      )
  loop
    v_definition := pg_get_functiondef(f.oid);
    v_definition := replace(v_definition, 'public.is_household_member', 'private.is_household_member');
    v_definition := replace(v_definition, 'public.is_household_owner', 'private.is_household_owner');
    execute v_definition;
  end loop;
end;
$migration$;

-- Remove the public RPC endpoints only after all policies and function bodies
-- have been redirected to private.*.
revoke all on function public.is_household_member(uuid) from public, anon, authenticated;
revoke all on function public.is_household_owner(uuid) from public, anon, authenticated;
drop function public.is_household_member(uuid);
drop function public.is_household_owner(uuid);

commit;

-- Verification expectations:
-- 1. private.is_household_member(uuid) and private.is_household_owner(uuid) exist.
-- 2. No public policy/function definition references public.is_household_*.
-- 3. authenticated has USAGE on schema private and EXECUTE on both helpers.
-- 4. anon/PUBLIC have no schema USAGE or helper EXECUTE.
-- 5. "private" is absent from Supabase API Exposed schemas.
