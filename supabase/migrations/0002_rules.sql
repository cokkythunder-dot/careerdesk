-- CareerDesk 0002: business rules. Everything that changes an application, a document
-- or a CV goes through these functions, so the rules hold even without the web app.
-- Error codes: CD400 invalid input, CD403 not allowed, CD404 not found, CD409 conflict.

create function private.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Jakarta')::date $$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users where id = auth.uid() and role = 'staff') $$;

create function private.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.users where id = auth.uid() and role = 'user') then
    raise exception 'Only a User account can do this.' using errcode = 'CD403';
  end if;
  return auth.uid();
end $$;

create function private.require_staff() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'Only Career Center staff can do this.' using errcode = 'CD403';
  end if;
  return auth.uid();
end $$;

-- Locks and returns an application of the given owner.
create function private.own_application(p_user uuid, p_id uuid) returns public.applications
language plpgsql security definer set search_path = '' as $$
declare a public.applications;
begin
  select * into a from public.applications where id = p_id and user_id = p_user for update;
  if not found then
    raise exception 'Application not found.' using errcode = 'CD404';
  end if;
  return a;
end $$;

create function private.check_saved_job(p_user uuid, p_job uuid, p_application uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_job is null then return; end if;
  if not exists (select 1 from public.saved_jobs where id = p_job and user_id = p_user) then
    raise exception 'Saved job not found.' using errcode = 'CD404';
  end if;
  if exists (select 1 from public.applications
             where saved_job_id = p_job and id is distinct from p_application) then
    raise exception 'This saved job already has an application.' using errcode = 'CD409';
  end if;
end $$;

-- Who may add or replace a file: the owner, in a draft, a personal application,
-- or for a flagged document (including one replaced in the current revision).
create function private.check_attach(p_user uuid, p_application uuid, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.applications := private.own_application(p_user, p_application);
  d public.documents;
  revision_started timestamptz;
begin
  if p_type is null or p_type not in ('cv', 'transcript', 'recommendation') then
    raise exception 'Unknown document type.' using errcode = 'CD400';
  end if;
  if a.tracked_by = 'self' or a.stage = 'draft' then return; end if;
  if a.stage = 'document_revision' then
    select * into d from public.documents where application_id = a.id and type = p_type;
    select max(changed_at) into revision_started from public.stage_history
      where application_id = a.id and to_stage = 'document_revision';
    if d.state = 'missing' or d.created_at > revision_started then return; end if;
    raise exception 'Only a flagged document can be replaced.' using errcode = 'CD403';
  end if;
  raise exception 'Documents cannot be changed at this stage.' using errcode = 'CD403';
end $$;

-- ---------- User: Career Center applications ----------

create function public.save_draft(p_position text, p_company text, p_motivation text, p_saved_job uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); d uuid;
begin
  select id into d from public.applications where user_id = uid and stage = 'draft' for update;
  perform private.check_saved_job(uid, p_saved_job, d);
  if d is null then
    insert into public.applications (user_id, tracked_by, saved_job_id, position, company, motivation, stage)
    values (uid, 'career_center', p_saved_job, coalesce(btrim(p_position), ''), coalesce(btrim(p_company), ''),
            coalesce(btrim(p_motivation), ''), 'draft')
    returning id into d;
  else
    update public.applications set saved_job_id = p_saved_job, position = coalesce(btrim(p_position), ''),
      company = coalesce(btrim(p_company), ''), motivation = coalesce(btrim(p_motivation), ''), updated_at = now()
    where id = d;
  end if;
  return d;
end $$;

create function public.submit_application(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  a public.applications := private.own_application(uid, p_id);
  gaps text[] := '{}';
begin
  if a.stage <> 'draft' then
    raise exception 'This application was already submitted.' using errcode = 'CD409';
  end if;
  if btrim(a.position) = '' then gaps := gaps || 'Position'::text; end if;
  if btrim(a.company) = '' then gaps := gaps || 'Company / program'::text; end if;
  if btrim(a.motivation) = '' then gaps := gaps || 'Motivation'::text; end if;
  select gaps || coalesce(array_agg(t.label order by t.n), '{}') into gaps
  from (values (1, 'cv', 'CV'), (2, 'transcript', 'Transcript'), (3, 'recommendation', 'Recommendation letter')) t (n, type, label)
  where not exists (select 1 from public.documents d where d.application_id = a.id and d.type = t.type);
  if cardinality(gaps) > 0 then
    raise exception 'Still missing: %.', array_to_string(gaps, ', ') using errcode = 'CD400';
  end if;
  update public.applications set stage = 'submitted', submitted_at = now(), updated_at = now() where id = a.id;
  insert into public.stage_history (application_id, to_stage, stage_date, changed_by)
  values (a.id, 'submitted', private.today(), uid);
end $$;

create function public.resubmit_application(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); a public.applications := private.own_application(uid, p_id);
begin
  if a.stage <> 'document_revision' then
    raise exception 'This application is not waiting for a revision.' using errcode = 'CD409';
  end if;
  if exists (select 1 from public.documents where application_id = a.id and state = 'missing') then
    raise exception 'Replace every flagged document first.' using errcode = 'CD400';
  end if;
  update public.applications set stage = 'under_review', updated_at = now() where id = a.id;
  insert into public.stage_history (application_id, from_stage, to_stage, stage_date, changed_by)
  values (a.id, a.stage, 'under_review', private.today(), uid);
end $$;

-- ---------- User: personal applications ----------

create function public.create_personal_application(
  p_position text, p_company text, p_motivation text, p_date date, p_note text, p_saved_job uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); new_id uuid;
begin
  if coalesce(btrim(p_position), '') = '' or coalesce(btrim(p_company), '') = '' then
    raise exception 'Position and company are required.' using errcode = 'CD400';
  end if;
  if p_date is null or p_date > private.today() then
    raise exception 'The date applied cannot be in the future.' using errcode = 'CD400';
  end if;
  perform private.check_saved_job(uid, p_saved_job, null);
  insert into public.applications (user_id, tracked_by, saved_job_id, position, company, motivation, stage, submitted_at)
  values (uid, 'self', p_saved_job, btrim(p_position), btrim(p_company), coalesce(btrim(p_motivation), ''),
          'submitted', p_date::timestamp at time zone 'Asia/Jakarta')
  returning id into new_id;
  insert into public.stage_history (application_id, to_stage, stage_date, note, changed_by)
  values (new_id, 'submitted', p_date, coalesce(btrim(p_note), ''), uid);
  return new_id;
end $$;

create function public.update_personal_details(p_id uuid, p_position text, p_company text, p_motivation text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); a public.applications := private.own_application(uid, p_id);
begin
  if a.tracked_by <> 'self' then
    raise exception 'A submitted Career Center application cannot be edited.' using errcode = 'CD403';
  end if;
  if coalesce(btrim(p_position), '') = '' or coalesce(btrim(p_company), '') = '' then
    raise exception 'Position and company are required.' using errcode = 'CD400';
  end if;
  update public.applications set position = btrim(p_position), company = btrim(p_company),
    motivation = coalesce(btrim(p_motivation), ''), updated_at = now() where id = a.id;
end $$;

create function public.update_personal_stage(p_id uuid, p_stage text, p_date date, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); a public.applications := private.own_application(uid, p_id);
begin
  if a.tracked_by <> 'self' then
    raise exception 'Only Career Center staff can change this stage.' using errcode = 'CD403';
  end if;
  if p_stage is null or p_stage not in ('submitted', 'under_review', 'accepted', 'rejected') then
    raise exception 'Choose a valid stage.' using errcode = 'CD400';
  end if;
  if p_date is null or p_date > private.today() then
    raise exception 'The date cannot be in the future.' using errcode = 'CD400';
  end if;
  update public.applications set stage = p_stage, updated_at = now(),
    submitted_at = case when p_stage = 'submitted' then p_date::timestamp at time zone 'Asia/Jakarta' else submitted_at end
  where id = a.id;
  insert into public.stage_history (application_id, from_stage, to_stage, stage_date, note, changed_by)
  values (a.id, a.stage, p_stage, p_date, coalesce(btrim(p_note), ''), uid);
end $$;

-- Deletes a draft or personal application and returns its file paths for removal.
create function public.delete_application(p_id uuid) returns setof text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); a public.applications := private.own_application(uid, p_id);
begin
  if a.tracked_by = 'career_center' and a.stage <> 'draft' then
    raise exception 'A submitted Career Center application cannot be deleted.' using errcode = 'CD403';
  end if;
  return query select file_path from public.documents where application_id = a.id;
  delete from public.applications where id = a.id;
end $$;

-- ---------- Career Center staff ----------

create function public.staff_list_applications(p_search text default '', p_stage text default '')
returns table (id uuid, full_name text, "position" text, company text, submitted_on date, stage text, assignee text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
  select a.id, u.full_name, a.position, a.company, (a.submitted_at at time zone 'Asia/Jakarta')::date, a.stage, s.full_name
  from public.applications a
  join public.users u on u.id = a.user_id
  left join public.users s on s.id = a.assigned_staff_id
  where a.tracked_by = 'career_center' and a.stage <> 'draft'
    and (coalesce(p_stage, '') = '' or a.stage = p_stage)
    and (coalesce(btrim(p_search), '') = ''
         or strpos(lower(u.full_name), lower(btrim(p_search))) > 0
         or strpos(lower(a.position), lower(btrim(p_search))) > 0)
  order by a.submitted_at desc, a.id;
end $$;

create function public.staff_stage_counts()
returns table (submitted bigint, under_review bigint, document_revision bigint, completed bigint, unassigned bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return query
  select count(*) filter (where a.stage = 'submitted'),
         count(*) filter (where a.stage = 'under_review'),
         count(*) filter (where a.stage = 'document_revision'),
         count(*) filter (where a.stage in ('accepted', 'rejected')),
         count(*) filter (where a.assigned_staff_id is null)
  from public.applications a where a.tracked_by = 'career_center' and a.stage <> 'draft';
end $$;

create function public.staff_application_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform private.require_staff();
  select jsonb_build_object(
    'id', a.id, 'position', a.position, 'company', a.company, 'motivation', a.motivation, 'stage', a.stage,
    'submitted_on', (a.submitted_at at time zone 'Asia/Jakarta')::date,
    'full_name', u.full_name, 'student_number', u.student_number, 'assignee', s.full_name,
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.type,
        'original_name', d.original_name, 'state', d.state)
        order by array_position(array['cv','transcript','recommendation'], d.type))
      from public.documents d where d.application_id = a.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'to_stage', h.to_stage,
        'stage_date', h.stage_date, 'note', h.note, 'by', hu.full_name) order by h.changed_at)
      from public.stage_history h join public.users hu on hu.id = h.changed_by where h.application_id = a.id), '[]'))
  into result
  from public.applications a
  join public.users u on u.id = a.user_id
  left join public.users s on s.id = a.assigned_staff_id
  where a.id = p_id and a.tracked_by = 'career_center' and a.stage <> 'draft';
  if result is null then raise exception 'Application not found.' using errcode = 'CD404'; end if;
  return result;
end $$;

-- "Save Update": flags, stage and note are saved together.
create function public.staff_save_update(
  p_id uuid, p_expected_stage text, p_stage text, p_note text, p_flagged uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  staff uuid := private.require_staff();
  a public.applications;
  note text := coalesce(btrim(p_note), '');
  flags uuid[] := coalesce(p_flagged, '{}');
begin
  select * into a from public.applications
  where id = p_id and tracked_by = 'career_center' and stage <> 'draft' for update;
  if not found then raise exception 'Application not found.' using errcode = 'CD404'; end if;
  if a.stage is distinct from p_expected_stage then
    raise exception 'This application was changed by someone else. Reload the page.' using errcode = 'CD409';
  end if;
  if not ((a.stage = 'submitted' and p_stage = 'under_review')
       or (a.stage = 'under_review' and p_stage in ('document_revision', 'accepted', 'rejected'))) then
    raise exception 'This stage change is not allowed.' using errcode = 'CD400';
  end if;
  if p_stage = 'document_revision' then
    if cardinality(flags) = 0 then
      raise exception 'Flag at least one document.' using errcode = 'CD400';
    end if;
    if exists (select 1 from unnest(flags) f
               where not exists (select 1 from public.documents d where d.id = f and d.application_id = a.id)) then
      raise exception 'Unknown document.' using errcode = 'CD400';
    end if;
  elsif cardinality(flags) > 0 then
    raise exception 'Flagged documents need the Document Revision stage.' using errcode = 'CD400';
  end if;
  if p_stage in ('document_revision', 'rejected') and note = '' then
    raise exception 'Write a note for the User.' using errcode = 'CD400';
  end if;
  update public.documents set state = 'missing' where application_id = a.id and id = any (flags);
  update public.applications set stage = p_stage, assigned_staff_id = coalesce(assigned_staff_id, staff), updated_at = now()
  where id = a.id;
  insert into public.stage_history (application_id, from_stage, to_stage, stage_date, note, changed_by)
  values (a.id, a.stage, p_stage, private.today(), note, staff);
end $$;

-- ---------- CVs ----------

create function public.rename_cv(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if coalesce(btrim(p_name), '') = '' then raise exception 'Give the CV a name.' using errcode = 'CD400'; end if;
  update public.cvs set name = btrim(p_name) where id = p_id and user_id = uid;
  if not found then raise exception 'CV not found.' using errcode = 'CD404'; end if;
end $$;

create function public.set_main_cv(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  perform 1 from public.users where id = uid for update;
  if not exists (select 1 from public.cvs where id = p_id and user_id = uid) then
    raise exception 'CV not found.' using errcode = 'CD404';
  end if;
  update public.cvs set is_main = false where user_id = uid and is_main and id <> p_id;
  update public.cvs set is_main = true where id = p_id;
end $$;

create function public.delete_cv(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); gone public.cvs;
begin
  perform 1 from public.users where id = uid for update;
  delete from public.cvs where id = p_id and user_id = uid returning * into gone;
  if gone.id is null then raise exception 'CV not found.' using errcode = 'CD404'; end if;
  if gone.is_main then
    update public.cvs set is_main = true
    where id = (select id from public.cvs where user_id = uid order by created_at desc, id limit 1);
  end if;
  return gone.file_path;
end $$;

-- ---------- Files ----------

-- Checked before an upload link is created.
create function public.check_upload(p_application uuid, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if p_application is null then
    if (select count(*) from public.cvs where user_id = uid) >= 5 then
      raise exception 'You can keep up to 5 CVs. Delete one first.' using errcode = 'CD409';
    end if;
  else
    perform private.check_attach(uid, p_application, p_type);
  end if;
end $$;

-- Returns where a file is, only to someone allowed to open it.
create function public.document_file(p_id uuid) returns table (file_path text, original_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query select d.file_path, d.original_name
  from public.documents d join public.applications a on a.id = d.application_id
  where d.id = p_id and (a.user_id = auth.uid()
    or (private.is_staff() and a.tracked_by = 'career_center' and a.stage <> 'draft'));
  if not found then raise exception 'Document not found.' using errcode = 'CD404'; end if;
end $$;

create function public.cv_file(p_id uuid) returns table (file_path text, original_name text, size_bytes integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query select c.file_path, c.original_name, c.size_bytes from public.cvs c where c.id = p_id and c.user_id = auth.uid();
  if not found then raise exception 'CV not found.' using errcode = 'CD404'; end if;
end $$;

-- The next three run only for the file service, after it has checked the stored file itself.
create function public.attach_document(
  p_user uuid, p_application uuid, p_type text, p_path text, p_name text, p_size integer)
returns text language plpgsql security definer set search_path = '' as $$
declare old_path text;
begin
  perform private.check_attach(p_user, p_application, p_type);
  if p_path not like 'documents/' || p_user || '/%' then
    raise exception 'Wrong file location.' using errcode = 'CD400';
  end if;
  select file_path into old_path from public.documents where application_id = p_application and type = p_type;
  insert into public.documents (application_id, type, file_path, original_name, size_bytes, created_at)
  values (p_application, p_type, p_path, p_name, p_size, clock_timestamp())
  on conflict (application_id, type) do update set file_path = excluded.file_path,
    original_name = excluded.original_name, size_bytes = excluded.size_bytes, state = 'complete',
    created_at = excluded.created_at;
  update public.applications set updated_at = now() where id = p_application;
  return old_path;
end $$;

create function public.add_cv(p_user uuid, p_name text, p_path text, p_original text, p_size integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare n integer; new_id uuid;
begin
  perform 1 from public.users where id = p_user and role = 'user' for update;
  if not found then raise exception 'Only a User account can do this.' using errcode = 'CD403'; end if;
  if p_path not like 'cvs/' || p_user || '/%' then
    raise exception 'Wrong file location.' using errcode = 'CD400';
  end if;
  select count(*) into n from public.cvs where user_id = p_user;
  if n >= 5 then raise exception 'You can keep up to 5 CVs. Delete one first.' using errcode = 'CD409'; end if;
  insert into public.cvs (user_id, name, file_path, original_name, size_bytes, is_main)
  values (p_user, btrim(p_name), p_path, p_original, p_size, n = 0) returning id into new_id;
  return new_id;
end $$;

create function public.referenced_files(p_user uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select file_path from public.cvs where user_id = p_user
  union all
  select d.file_path from public.documents d join public.applications a on a.id = d.application_id where a.user_id = p_user
$$;

create function public.student_number_taken(p_number text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users where lower(student_number) = lower(btrim(p_number))) $$;

-- ---------- Reading own records (row-level security applies) ----------

create function public.my_applications() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'tracked_by', a.tracked_by, 'position', a.position, 'company', a.company,
    'motivation', a.motivation, 'stage', a.stage, 'saved_job_id', a.saved_job_id,
    'submitted_on', (a.submitted_at at time zone 'Asia/Jakarta')::date,
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.type,
        'original_name', d.original_name, 'state', d.state, 'uploaded_at', d.created_at)
        order by array_position(array['cv','transcript','recommendation'], d.type))
      from public.documents d where d.application_id = a.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'to_stage', h.to_stage,
        'stage_date', h.stage_date, 'note', h.note, 'changed_at', h.changed_at) order by h.changed_at)
      from public.stage_history h where h.application_id = a.id), '[]')
    ) order by (a.stage = 'draft') desc, a.submitted_at desc, a.created_at desc), '[]')
  from public.applications a where a.user_id = auth.uid()
$$;

create function public.my_saved_jobs() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(j) || jsonb_build_object('applied', exists (
      select 1 from public.applications a where a.saved_job_id = j.id and a.stage <> 'draft'))
    order by j.deadline nulls last, j.created_at), '[]')
  from public.saved_jobs j where j.user_id = auth.uid()
$$;

create function public.my_goals() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('tasks', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.due_date nulls last, t.created_at)
      from public.goal_tasks t where t.goal_id = g.id), '[]'))
    order by g.target_date nulls last, g.created_at), '[]')
  from public.goals g where g.user_id = auth.uid()
$$;

-- For the project team only, in the Supabase SQL editor or the admin script.
create function private.make_staff(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  select id into uid from public.users where lower(email) = lower(btrim(p_email)) for update;
  if uid is null then raise exception 'No account with that email.'; end if;
  if exists (select 1 from public.applications where user_id = uid) then
    raise exception 'This account has applications. Create a separate staff account.';
  end if;
  update public.users set role = 'staff' where id = uid;
  delete from public.profiles where user_id = uid;
end $$;
