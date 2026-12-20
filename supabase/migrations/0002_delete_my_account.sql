-- scout-iq: let a signed-in user delete their own account (the app's Delete account button).
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- The browser has only the public key, which can't delete users, so this function runs with its
-- owner's rights (security definer) but only ever deletes the caller: auth.uid() comes from the
-- caller's own sign-in token. Deleting the auth user deletes their profile and events too
-- (on delete cascade, 0001). Called from the app as supabase.rpc('delete_my_account').

create or replace function public.delete_my_account() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
