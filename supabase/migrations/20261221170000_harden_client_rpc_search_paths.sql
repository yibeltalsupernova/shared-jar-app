-- Shared Jar App — harden client-callable SECURITY DEFINER search paths.
-- Forward-only migration. The seven RPCs remain intentionally callable by
-- authenticated users, but all built-in functions resolve from pg_catalog first.
-- Application tables are schema-qualified; auth and private helpers are also
-- schema-qualified in the function bodies.

begin;

alter function public.accept_household_invitation(text, text)
  set search_path = pg_catalog, public;
alter function public.create_household(text, text, text, text)
  set search_path = pg_catalog, public;
alter function public.create_household_invitation(uuid, text)
  set search_path = pg_catalog, public;
alter function public.post_bucket_transaction(uuid, uuid, numeric, text, text)
  set search_path = pg_catalog, public;
alter function public.remove_household_member(uuid, uuid)
  set search_path = pg_catalog, public;
alter function public.revoke_household_invitation(uuid)
  set search_path = pg_catalog, public;
alter function public.transfer_household_ownership(uuid, uuid)
  set search_path = pg_catalog, public;

commit;
