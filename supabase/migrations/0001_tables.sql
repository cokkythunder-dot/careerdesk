-- CareerDesk 0001: the ten tables and their relationships.

create schema if not exists private;

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'staff')),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null,
  student_number text check (student_number ~ '^[A-Za-z0-9./-]{3,30}$'),
  created_at timestamptz not null default now()
);
create unique index users_email_unique on public.users (lower(email));
create unique index users_student_number_unique on public.users (lower(student_number));

create table public.profiles (
  user_id uuid primary key references public.users (id) on delete cascade,
  summary text not null default '' check (char_length(summary) <= 2000),
  career_interest text not null default '' check (char_length(career_interest) <= 200),
  created_at timestamptz not null default now()
);

create table public.profile_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  type text not null check (type in ('education', 'experience', 'skill', 'link')),
  title text not null check (char_length(btrim(title)) between 1 and 150),
  organization text not null default '' check (char_length(organization) <= 150),
  start_date date,
  end_date date,
  description text not null default '' check (char_length(description) <= 2000),
  url text not null default '' check (url = '' or (url ~* '^https?://' and char_length(url) <= 500)),
  created_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index profile_entries_user on public.profile_entries (user_id);

create table public.cvs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  file_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 200),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  is_main boolean not null default false,
  created_at timestamptz not null default now()
);
create index cvs_user on public.cvs (user_id);
create unique index cvs_one_main on public.cvs (user_id) where is_main;

create table public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  position text not null check (char_length(btrim(position)) between 1 and 150),
  company text not null check (char_length(btrim(company)) between 1 and 150),
  link text not null default '' check (link = '' or (link ~* '^https?://' and char_length(link) <= 500)),
  deadline date,
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);
create index saved_jobs_user on public.saved_jobs (user_id);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete restrict,
  tracked_by text not null check (tracked_by in ('career_center', 'self')),
  assigned_staff_id uuid references public.users (id) on delete restrict,
  saved_job_id uuid references public.saved_jobs (id) on delete set null,
  position text not null default '' check (char_length(position) <= 150),
  company text not null default '' check (char_length(company) <= 150),
  motivation text not null default '' check (char_length(motivation) <= 3000),
  stage text not null check (stage in
    ('draft', 'submitted', 'under_review', 'document_revision', 'accepted', 'rejected')),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint personal_has_no_staff check (tracked_by = 'career_center' or assigned_staff_id is null),
  constraint personal_stages check (tracked_by = 'career_center'
    or stage in ('submitted', 'under_review', 'accepted', 'rejected')),
  constraint submitted_is_dated check ((stage = 'draft') = (submitted_at is null)),
  constraint submitted_is_filled check (stage = 'draft'
    or (btrim(position) <> '' and btrim(company) <> ''
        and (tracked_by = 'self' or btrim(motivation) <> '')))
);
create index applications_user on public.applications (user_id);
create index applications_staff_list on public.applications (stage, submitted_at desc) where tracked_by = 'career_center';
create unique index applications_one_draft on public.applications (user_id) where stage = 'draft';
create unique index applications_one_per_saved_job on public.applications (saved_job_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  type text not null check (type in ('cv', 'transcript', 'recommendation')),
  file_path text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 200),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  state text not null default 'complete' check (state in ('complete', 'missing')),
  created_at timestamptz not null default now(),
  unique (application_id, type)
);

create table public.stage_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  from_stage text,
  to_stage text not null check (to_stage in
    ('submitted', 'under_review', 'document_revision', 'accepted', 'rejected')),
  stage_date date not null,
  note text not null default '' check (char_length(note) <= 2000),
  changed_by uuid not null references public.users (id) on delete restrict,
  changed_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default now()
);
create index stage_history_application on public.stage_history (application_id, changed_at);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  area text not null check (area in ('preparation', 'development')),
  target_date date,
  created_at timestamptz not null default now()
);
create index goals_user on public.goals (user_id);

create table public.goal_tasks (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index goal_tasks_goal on public.goal_tasks (goal_id);

-- A new sign-in account always becomes a User. Any role sent by the browser is ignored.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, full_name, student_number)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(btrim(new.raw_user_meta_data ->> 'student_number'), '')
  );
  insert into public.profiles (user_id) values (new.id);
  return new;
end $$;

create trigger careerdesk_new_user after insert on auth.users
for each row execute function private.handle_new_user();

-- Closed at once; 0003 opens what each role needs.
alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_entries enable row level security;
alter table public.cvs enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.applications enable row level security;
alter table public.documents enable row level security;
alter table public.stage_history enable row level security;
alter table public.goals enable row level security;
alter table public.goal_tasks enable row level security;
