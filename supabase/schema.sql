-- Employee Evaluation System (Supabase/Postgres)
-- Apply in Supabase SQL editor (single file: schema + RLS + seed).
--
-- Note: If you previously created `app_role` with different values, you'll need to
-- migrate it manually (enums cannot be replaced via `create type if not exists`).

create extension if not exists "pgcrypto";

-- Enums
do $$ begin
  create type app_role as enum ('ADMIN','MANAGER');
exception when duplicate_object then null; end $$;

do $$ begin
  create type employee_status as enum ('ACTIVE','INACTIVE','ON_LEAVE','TERMINATED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type period_status as enum ('PLANNED','ACTIVE','CLOSED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type evaluation_status as enum ('DRAFT','SUBMITTED','REVIEWED','APPROVED','REJECTED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type rating_scale as enum ('FIVE_POINT','TEN_POINT','CUSTOM');
exception when duplicate_object then null; end $$;

do $$ begin
  create type criterion_type as enum (
    'SCALE',
    'SHORT_ANSWER',
    'PARAGRAPH',
    'MULTIPLE_CHOICE',
    'CHECKBOXES',
    'DROPDOWN',
    'FILE_UPLOAD',
    'LINEAR_SCALE',
    'RATING',
    'MULTIPLE_CHOICE_GRID',
    'CHECKBOX_GRID',
    'DATE',
    'TIME'
  );
exception when duplicate_object then null; end $$;

-- Profiles (1:1 with auth.users)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role app_role not null default 'MANAGER',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on profiles(role);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on profiles;
create trigger profiles_set_updated_at
before update on profiles
for each row execute function public.set_updated_at();

-- Auto-create profile on sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', null))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

-- Ensure SECURITY DEFINER functions are not publicly executable.
revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Organization
create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text,
  created_at timestamptz not null default now()
);

create table if not exists positions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- Migrations (safe to re-run)
alter table public.departments add column if not exists code text;
create unique index if not exists departments_code_key on public.departments(code);
alter table public.positions drop column if exists code;

-- Template criteria migrations (safe to re-run)
do $$ begin
  alter type public.criterion_type add value if not exists 'SHORT_ANSWER';
  alter type public.criterion_type add value if not exists 'PARAGRAPH';
  alter type public.criterion_type add value if not exists 'DROPDOWN';
  alter type public.criterion_type add value if not exists 'FILE_UPLOAD';
  alter type public.criterion_type add value if not exists 'LINEAR_SCALE';
  alter type public.criterion_type add value if not exists 'RATING';
  alter type public.criterion_type add value if not exists 'MULTIPLE_CHOICE_GRID';
  alter type public.criterion_type add value if not exists 'CHECKBOX_GRID';
  alter type public.criterion_type add value if not exists 'DATE';
  alter type public.criterion_type add value if not exists 'TIME';
exception when duplicate_object then null; end $$;

alter table public.evaluation_template_criteria
  add column if not exists question_type public.criterion_type not null default 'SCALE';
alter table public.evaluation_template_criteria
  add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.evaluation_template_criteria
  add column if not exists archived_at timestamptz;

-- Employees (can optionally map to an auth user)
create table if not exists employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  employee_no text,
  full_name text not null,
  email text,
  department_id uuid references departments(id) on delete set null,
  position_id uuid references positions(id) on delete set null,
  manager_id uuid references employees(id) on delete set null,
  status employee_status not null default 'ACTIVE',
  hired_at date,
  created_at timestamptz not null default now()
);

create index if not exists employees_department_idx on employees(department_id);
create index if not exists employees_position_idx on employees(position_id);
create index if not exists employees_manager_idx on employees(manager_id);

-- Evaluations
create table if not exists evaluation_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at date not null,
  ends_at date not null,
  status period_status not null default 'PLANNED',
  created_at timestamptz not null default now()
);

create index if not exists evaluation_periods_status_idx on evaluation_periods(status);

create table if not exists evaluation_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  rating_scale rating_scale not null default 'FIVE_POINT',
  created_at timestamptz not null default now()
);

-- Criteria/KPIs per template (weights should sum to 100 for a template)
create table if not exists evaluation_template_criteria (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references evaluation_templates(id) on delete cascade,
  name text not null,
  description text,
  weight numeric not null default 0,
  kpi_code text,
  question_type criterion_type not null default 'SCALE',
  options jsonb not null default '[]'::jsonb,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (template_id, name)
);

create index if not exists eval_template_criteria_template_idx on evaluation_template_criteria(template_id);
create index if not exists eval_template_criteria_active_idx
  on evaluation_template_criteria(template_id)
  where archived_at is null;

-- Evaluation assignments/instances
create table if not exists evaluations (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references evaluation_periods(id) on delete restrict,
  template_id uuid not null references evaluation_templates(id) on delete restrict,
  employee_id uuid not null references employees(id) on delete restrict,
  evaluator_id uuid references employees(id) on delete set null,
  status evaluation_status not null default 'DRAFT',
  total_score numeric,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (period_id, template_id, employee_id)
);

create index if not exists evaluations_period_idx on evaluations(period_id);
create index if not exists evaluations_employee_idx on evaluations(employee_id);
create index if not exists evaluations_evaluator_idx on evaluations(evaluator_id);

-- Individual criterion scores (self/peer/manager can be supported by adding evaluator_type)
create table if not exists evaluation_scores (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references evaluations(id) on delete cascade,
  criterion_id uuid not null references evaluation_template_criteria(id) on delete restrict,
  scorer_employee_id uuid references employees(id) on delete set null,
  score numeric not null,
  comment text,
  created_at timestamptz not null default now(),
  unique (evaluation_id, criterion_id, scorer_employee_id)
);

create index if not exists evaluation_scores_eval_idx on evaluation_scores(evaluation_id);

-- Comments / feedback thread
create table if not exists evaluation_comments (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references evaluations(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists evaluation_comments_eval_idx on evaluation_comments(evaluation_id);

-- Activity logs / audit trails
create table if not exists activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists activity_logs_actor_idx on activity_logs(actor_user_id);
create index if not exists activity_logs_entity_idx on activity_logs(entity, entity_id);

-- Notifications (in-app). Email notifications are typically done via Edge Functions or external service.
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on notifications(user_id);

-- =============================================================
-- Row Level Security (RLS)
-- =============================================================

-- Enable Row Level Security and define policies.

-- Ensure RLS is actually evaluated (otherwise Postgres may throw:
-- "query would be affected by row-level security policy for table ...").
alter role anon set row_security = on;
alter role authenticated set row_security = on;
alter role authenticator set row_security = on;

-- IMPORTANT:
-- If you previously ran an older version of this file that executed:
--   alter database postgres set row_security = on;
-- it will KEEP affecting your project until you explicitly reset it.
-- Reset it here to avoid breaking privileged/server-side workflows.
alter database postgres reset row_security;

-- Helpers
-- NOTE:
-- These helpers MUST NOT query tables that have RLS policies depending on them,
-- otherwise you can hit recursion ("stack depth limit exceeded").
--
-- We keep these as SECURITY DEFINER and bypass RLS when reading `profiles`.
create or replace function public.current_role()
returns app_role
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r app_role;
begin
  -- Bypass RLS inside this function to avoid policy recursion.
  perform set_config('row_security', 'off', true);

  select p.role into r
  from public.profiles p
  where p.id = auth.uid()
  limit 1;

  return coalesce(r, 'MANAGER'::app_role);
end;
$$;

revoke all on function public.current_role() from public;

-- Accepts text[] to avoid enum casting issues in policy definitions like: array['ADMIN'].
create or replace function public.has_role(required text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role()::text = any(required);
$$;

revoke all on function public.has_role(text[]) from public;

-- Bootstrap the very first ADMIN user.
-- This prevents "locked out" scenarios where every new user defaults to MANAGER
-- and no one can perform ADMIN-only actions due to RLS.
create or replace function public.bootstrap_first_admin()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Bypass RLS inside this function.
  perform set_config('row_security', 'off', true);

  -- If any ADMIN already exists, do nothing.
  if exists (select 1 from public.profiles p where p.role = 'ADMIN'::app_role) then
    return false;
  end if;

  update public.profiles
  set role = 'ADMIN'::app_role
  where id = auth.uid();

  return true;
end;
$$;

revoke all on function public.bootstrap_first_admin() from public;
grant execute on function public.bootstrap_first_admin() to authenticated;

-- Profiles
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles for select
to authenticated
using (id = auth.uid() or public.has_role(array['ADMIN']));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update
to authenticated
using (id = auth.uid() or public.has_role(array['ADMIN']))
with check (id = auth.uid() or public.has_role(array['ADMIN']));

-- Organization
alter table public.departments enable row level security;
alter table public.positions enable row level security;

drop policy if exists "departments_read_authenticated" on public.departments;
create policy "departments_read_authenticated"
on public.departments for select
to authenticated
using (true);

drop policy if exists "departments_write_admin" on public.departments;
create policy "departments_write_admin"
on public.departments for all
to authenticated
using (public.has_role(array['ADMIN','MANAGER']))
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "positions_read_authenticated" on public.positions;
create policy "positions_read_authenticated"
on public.positions for select
to authenticated
using (true);

drop policy if exists "positions_write_admin" on public.positions;
create policy "positions_write_admin"
on public.positions for all
to authenticated
using (public.has_role(array['ADMIN','MANAGER']))
with check (public.has_role(array['ADMIN','MANAGER']));

-- Employees
alter table public.employees enable row level security;

drop policy if exists "employees_read" on public.employees;
create policy "employees_read"
on public.employees for select
to authenticated
using (
  public.has_role(array['ADMIN','MANAGER'])
  or user_id = auth.uid()
);

drop policy if exists "employees_write_admin" on public.employees;
drop policy if exists "employees_insert_admin" on public.employees;
create policy "employees_insert_admin"
on public.employees for insert
to authenticated
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "employees_update_admin" on public.employees;
create policy "employees_update_admin"
on public.employees for update
to authenticated
using (public.has_role(array['ADMIN','MANAGER']))
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "employees_delete_admin" on public.employees;
create policy "employees_delete_admin"
on public.employees for delete
to authenticated
using (public.has_role(array['ADMIN','MANAGER']));

-- Periods & templates
alter table public.evaluation_periods enable row level security;
alter table public.evaluation_templates enable row level security;
alter table public.evaluation_template_criteria enable row level security;

drop policy if exists "periods_read_authenticated" on public.evaluation_periods;
create policy "periods_read_authenticated"
on public.evaluation_periods for select
to authenticated
using (true);

drop policy if exists "periods_write_admin" on public.evaluation_periods;
drop policy if exists "periods_insert_admin" on public.evaluation_periods;
create policy "periods_insert_admin"
on public.evaluation_periods for insert
to authenticated
with check (public.has_role(array['ADMIN']));

drop policy if exists "periods_update_admin" on public.evaluation_periods;
create policy "periods_update_admin"
on public.evaluation_periods for update
to authenticated
using (public.has_role(array['ADMIN']))
with check (public.has_role(array['ADMIN']));

drop policy if exists "periods_delete_admin" on public.evaluation_periods;
create policy "periods_delete_admin"
on public.evaluation_periods for delete
to authenticated
using (public.has_role(array['ADMIN']));

drop policy if exists "templates_read_authenticated" on public.evaluation_templates;
create policy "templates_read_authenticated"
on public.evaluation_templates for select
to authenticated
using (true);

drop policy if exists "templates_write_admin" on public.evaluation_templates;
drop policy if exists "templates_insert_admin" on public.evaluation_templates;
create policy "templates_insert_admin"
on public.evaluation_templates for insert
to authenticated
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "templates_update_admin" on public.evaluation_templates;
create policy "templates_update_admin"
on public.evaluation_templates for update
to authenticated
using (public.has_role(array['ADMIN','MANAGER']))
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "templates_delete_admin" on public.evaluation_templates;
create policy "templates_delete_admin"
on public.evaluation_templates for delete
to authenticated
using (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "criteria_read_authenticated" on public.evaluation_template_criteria;
create policy "criteria_read_authenticated"
on public.evaluation_template_criteria for select
to authenticated
using (true);

drop policy if exists "criteria_write_admin" on public.evaluation_template_criteria;
drop policy if exists "criteria_insert_admin" on public.evaluation_template_criteria;
create policy "criteria_insert_admin"
on public.evaluation_template_criteria for insert
to authenticated
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "criteria_update_admin" on public.evaluation_template_criteria;
create policy "criteria_update_admin"
on public.evaluation_template_criteria for update
to authenticated
using (public.has_role(array['ADMIN','MANAGER']))
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "criteria_delete_admin" on public.evaluation_template_criteria;
create policy "criteria_delete_admin"
on public.evaluation_template_criteria for delete
to authenticated
using (public.has_role(array['ADMIN','MANAGER']));

-- Evaluations
alter table public.evaluations enable row level security;

-- Helper: current employee id (if mapped)
create or replace function public.current_employee_id()
returns uuid
language sql
stable
as $$
  select id from public.employees where user_id = auth.uid() limit 1;
$$;

drop policy if exists "evaluations_read" on public.evaluations;
create policy "evaluations_read"
on public.evaluations for select
to authenticated
using (
  public.has_role(array['ADMIN'])
  or employee_id = public.current_employee_id()
  or evaluator_id = public.current_employee_id()
  or employee_id in (select id from public.employees where manager_id = public.current_employee_id())
);

drop policy if exists "evaluations_insert_admin" on public.evaluations;
create policy "evaluations_insert_admin"
on public.evaluations for insert
to authenticated
with check (public.has_role(array['ADMIN','MANAGER']));

drop policy if exists "evaluations_update_reviewers" on public.evaluations;
create policy "evaluations_update_reviewers"
on public.evaluations for update
to authenticated
using (
  public.has_role(array['ADMIN'])
  or evaluator_id = public.current_employee_id()
  or employee_id = public.current_employee_id()
  or employee_id in (select id from public.employees where manager_id = public.current_employee_id())
)
with check (
  public.has_role(array['ADMIN'])
  or evaluator_id = public.current_employee_id()
  or employee_id = public.current_employee_id()
  or employee_id in (select id from public.employees where manager_id = public.current_employee_id())
);

drop policy if exists "evaluations_delete_admin" on public.evaluations;
create policy "evaluations_delete_admin"
on public.evaluations for delete
to authenticated
using (public.has_role(array['ADMIN']));

-- Scores
alter table public.evaluation_scores enable row level security;

drop policy if exists "scores_read" on public.evaluation_scores;
create policy "scores_read"
on public.evaluation_scores for select
to authenticated
using (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        public.has_role(array['ADMIN'])
        or e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or e.employee_id in (select id from public.employees where manager_id = public.current_employee_id())
      )
  )
);

drop policy if exists "scores_write" on public.evaluation_scores;
drop policy if exists "scores_insert" on public.evaluation_scores;
create policy "scores_insert"
on public.evaluation_scores for insert
to authenticated
with check (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or public.has_role(array['ADMIN'])
      )
  )
);

drop policy if exists "scores_update" on public.evaluation_scores;
create policy "scores_update"
on public.evaluation_scores for update
to authenticated
using (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or public.has_role(array['ADMIN'])
      )
  )
)
with check (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or public.has_role(array['ADMIN'])
      )
  )
);

drop policy if exists "scores_delete" on public.evaluation_scores;
create policy "scores_delete"
on public.evaluation_scores for delete
to authenticated
using (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or public.has_role(array['ADMIN'])
      )
  )
);

-- Comments
alter table public.evaluation_comments enable row level security;

drop policy if exists "comments_read" on public.evaluation_comments;
create policy "comments_read"
on public.evaluation_comments for select
to authenticated
using (
  exists (
    select 1 from public.evaluations e
    where e.id = evaluation_id
      and (
        public.has_role(array['ADMIN'])
        or e.employee_id = public.current_employee_id()
        or e.evaluator_id = public.current_employee_id()
        or e.employee_id in (select id from public.employees where manager_id = public.current_employee_id())
      )
  )
);

drop policy if exists "comments_write" on public.evaluation_comments;
drop policy if exists "comments_insert" on public.evaluation_comments;
create policy "comments_insert"
on public.evaluation_comments for insert
to authenticated
with check (author_user_id = auth.uid());

drop policy if exists "comments_update" on public.evaluation_comments;
create policy "comments_update"
on public.evaluation_comments for update
to authenticated
using (author_user_id = auth.uid())
with check (author_user_id = auth.uid());

drop policy if exists "comments_delete" on public.evaluation_comments;
create policy "comments_delete"
on public.evaluation_comments for delete
to authenticated
using (author_user_id = auth.uid());

-- Activity logs (read admins, insert via app/edge functions)
alter table public.activity_logs enable row level security;

drop policy if exists "activity_read_admin" on public.activity_logs;
create policy "activity_read_admin"
on public.activity_logs for select
to authenticated
using (public.has_role(array['ADMIN']));

drop policy if exists "activity_insert_authenticated" on public.activity_logs;
create policy "activity_insert_authenticated"
on public.activity_logs for insert
to authenticated
with check (actor_user_id = auth.uid());

-- Notifications (per-user)
alter table public.notifications enable row level security;

drop policy if exists "notifications_read_own" on public.notifications;
create policy "notifications_read_own"
on public.notifications for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
on public.notifications for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- =============================================================
-- Seed data
-- =============================================================
-- (Intentionally left blank)

-- =============================================================
-- Default admin user (DEV ONLY)
-- =============================================================
-- WARNING:
-- Direct writes to `auth.users` / `auth.identities` are not recommended for production.
-- Prefer `supabase.auth.admin.createUser()` (service-role key) instead.
--
-- This block creates (or resets) a default ADMIN account:
--   email:    admin@admin.com
--   password: Admin123
--
-- NOTE:
-- If the user already exists, this block will NOT reset the password.
-- It will only ensure an email identity exists and set the profile role to ADMIN.

create or replace function public.bcrypt_hash(password text)
returns text
language plpgsql
stable
as $$
declare
  out_hash text;
begin
  if to_regprocedure('extensions.crypt(text,text)') is not null then
    execute 'select extensions.crypt($1, extensions.gen_salt(''bf''))' into out_hash using password;
  else
    execute 'select crypt($1, gen_salt(''bf''))' into out_hash using password;
  end if;
  return out_hash;
end;
$$;

revoke all on function public.bcrypt_hash(text) from public;

do $$
declare
  admin_email text := 'admin@admin.com';
  admin_password text := 'Admin123';
  uid uuid;
  inst uuid := '00000000-0000-0000-0000-000000000000'::uuid;
begin
  if to_regclass('auth.instances') is not null then
    select id into inst from auth.instances limit 1;
    if inst is null then
      inst := '00000000-0000-0000-0000-000000000000'::uuid;
    end if;
  end if;

  select id into uid from auth.users where email = admin_email limit 1;

  if uid is null then
    uid := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      recovery_sent_at,
      last_sign_in_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token,
      is_super_admin
    )
    values (
      inst,
      uid,
      'authenticated',
      'authenticated',
      admin_email,
      public.bcrypt_hash(admin_password),
      now(),
      now(),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'Admin'),
      now(),
      now(),
      '',
      '',
      '',
      '',
      false
    );
  else
    update auth.users
    set email_confirmed_at = coalesce(email_confirmed_at, now()),
        raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', 'Admin'),
        updated_at = now()
    where id = uid;
  end if;

  -- Ensure an email identity exists (required for password sign-in)
  if not exists (
    select 1 from auth.identities
    where user_id = uid and provider = 'email'
  ) then
    insert into auth.identities (
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      uid,
      uid,
      jsonb_build_object('sub', uid::text, 'email', admin_email),
      'email',
      now(),
      now(),
      now()
    );
  end if;

  -- Promote profile role (trigger should create the profile row)
  update public.profiles
  set role = 'ADMIN'
  where id = uid;
end $$;
