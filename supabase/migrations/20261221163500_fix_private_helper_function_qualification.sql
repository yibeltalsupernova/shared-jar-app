-- Correct helper qualification in PL/pgSQL function bodies after moving helpers.
-- Forward-only corrective migration; safe to re-run.
begin;

do $fix$
declare f record; v_definition text;
begin
  for f in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public'
      and p.prokind='f'
      and (
        p.prosrc like '%public.private.is_household_member%'
        or p.prosrc like '%public.private.is_household_owner%'
      )
  loop
    v_definition := pg_get_functiondef(f.oid);
    v_definition := replace(v_definition, 'public.private.is_household_member', 'private.is_household_member');
    v_definition := replace(v_definition, 'public.private.is_household_owner', 'private.is_household_owner');
    execute v_definition;
  end loop;
end;
$fix$;

commit;
