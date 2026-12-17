-- CareerDesk 0004: turns an account made by a project maintainer into a Staff account.
--
-- Steps: create the account in Supabase under Authentication > Users > Add user, with
-- "Auto Confirm User" on, then run in the SQL Editor:
--   select private.provision_staff('person@example.com', 'Full Name');
--
-- Why not promote any account: sign-up is open and emails are not verified, so a stranger
-- could register a staff member's email first and then be made staff by mistake. An account
-- from the Sign Up page has signed in or has an unconfirmed email, so it is refused here.

create function private.provision_staff(p_email text, p_full_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a record; r text;
begin
  if coalesce(btrim(p_full_name), '') = '' then raise exception 'Give the staff member''s full name.'; end if;
  select id, email_confirmed_at, last_sign_in_at into a from auth.users where lower(email) = lower(btrim(p_email)) for update;
  if a.id is null then
    raise exception 'No account with that email. Create it first under Authentication > Users > Add user.';
  end if;
  select role into r from public.users where id = a.id for update;
  if r is null then raise exception 'This account has no CareerDesk record.'; end if;
  if r = 'staff' then raise exception 'This account is already staff.'; end if;
  if a.last_sign_in_at is not null then
    raise exception 'This account has already been used, so it stays a User. Use a separate email for staff.';
  end if;
  if a.email_confirmed_at is null then
    raise exception 'This email is not confirmed. Create the account with "Auto Confirm User" on.';
  end if;
  update public.users set role = 'staff', full_name = btrim(p_full_name) where id = a.id;
  delete from public.profiles where user_id = a.id;
  return a.id;
end $$;

-- Only the database owner (the SQL Editor) may run it.
revoke all on function private.provision_staff(text, text) from public, anon, authenticated, service_role;
