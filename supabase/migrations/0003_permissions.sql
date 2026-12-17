-- CareerDesk 0003: who can read and change what. Nothing is open unless listed here.

do $$ declare t text; begin
  foreach t in array array['users','profiles','profile_entries','cvs','saved_jobs','applications',
                           'documents','stage_history','goals','goal_tasks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- Direct changes are allowed only on simple personal records, never on owner or id columns.
grant update (summary, career_interest) on public.profiles to authenticated;
grant insert, delete on public.profile_entries, public.saved_jobs, public.goals, public.goal_tasks to authenticated;
grant update (type, title, organization, start_date, end_date, description, url) on public.profile_entries to authenticated;
grant update (position, company, link, deadline, note) on public.saved_jobs to authenticated;
grant update (title, area, target_date) on public.goals to authenticated;
grant update (title, due_date, completed_at) on public.goal_tasks to authenticated;

grant usage on schema private to authenticated;

create policy own_record on public.users for select to authenticated using (id = (select auth.uid()));
create policy own_profile on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy edit_own_profile on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_entries on public.profile_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_cvs on public.cvs for select to authenticated using (user_id = (select auth.uid()));
create policy own_saved_jobs on public.saved_jobs for all to authenticated
  using (user_id = (select auth.uid()) and not (select private.is_staff()))
  with check (user_id = (select auth.uid()) and not (select private.is_staff()));
create policy own_goals on public.goals for all to authenticated
  using (user_id = (select auth.uid()) and not (select private.is_staff()))
  with check (user_id = (select auth.uid()) and not (select private.is_staff()));
create policy own_goal_tasks on public.goal_tasks for all to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
  with check (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())));

create policy read_applications on public.applications for select to authenticated
  using (user_id = (select auth.uid())
    or ((select private.is_staff()) and tracked_by = 'career_center' and stage <> 'draft'));
create policy read_documents on public.documents for select to authenticated
  using (exists (select 1 from public.applications a where a.id = application_id));
create policy read_history on public.stage_history for select to authenticated
  using (exists (select 1 from public.applications a where a.id = application_id));

-- Functions: closed to everyone, then opened one by one.
revoke all on all functions in schema public, private from public, anon, authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function
  public.save_draft(text, text, text, uuid), public.submit_application(uuid), public.resubmit_application(uuid),
  public.create_personal_application(text, text, text, date, text, uuid),
  public.update_personal_details(uuid, text, text, text), public.update_personal_stage(uuid, text, date, text),
  public.delete_application(uuid), public.staff_list_applications(text, text), public.staff_stage_counts(),
  public.staff_application_detail(uuid), public.staff_save_update(uuid, text, text, text, uuid[]),
  public.rename_cv(uuid, text), public.set_main_cv(uuid), public.delete_cv(uuid),
  public.check_upload(uuid, text), public.document_file(uuid), public.cv_file(uuid),
  public.my_applications(), public.my_saved_jobs(), public.my_goals()
  to authenticated;
grant execute on function
  public.attach_document(uuid, uuid, text, text, text, integer), public.add_cv(uuid, text, text, text, integer),
  public.referenced_files(uuid)
  to service_role;
-- Needed at Sign Up, before anyone is signed in. It answers only yes or no.
grant execute on function public.student_number_taken(text) to anon, authenticated;

-- One private bucket. It has no access rules for browsers, so only the file service,
-- after a permission check, can create a link to a file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('career-files', 'career-files', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];
