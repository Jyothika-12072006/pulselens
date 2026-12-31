-- ============================================================================
-- PulseLens — Supabase schema, single-admin governance, RLS and RPCs.
-- Idempotent: safe to re-run. Never drops tables or data.
--
-- Single admin: only the account whose email matches the address below can
-- read or write any tenant data. Viewers never touch tables directly; they go
-- through SECURITY DEFINER RPCs that validate the share token (and PIN).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.analyses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title            text not null,
  company_name     text not null default '',
  dataset_type     text not null check (dataset_type in ('reviews', 'personal')),
  analyst_note     text default '',
  share_token      text unique not null,
  is_shared        boolean not null default false,
  access_pin       text null,
  require_checkin  boolean not null default false,
  analyst_recommendations text[] not null default '{}',
  view_count       integer not null default 0,
  last_viewed_at   timestamptz null,
  quality_summary  jsonb default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Upgrade path for databases created before these columns existed (additive only).
alter table public.analyses alter column user_id set default auth.uid();
alter table public.analyses add column if not exists require_checkin boolean not null default false;
alter table public.analyses add column if not exists analyst_recommendations text[] not null default '{}';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'analyses_recommendations_max3') then
    alter table public.analyses
      add constraint analyses_recommendations_max3 check (cardinality(analyst_recommendations) <= 3);
  end if;
end $$;

create table if not exists public.analysis_rows (
  id                 uuid primary key default gen_random_uuid(),
  analysis_id        uuid not null references public.analyses(id) on delete cascade,
  record_date        date null,
  rating_or_amount   numeric null,
  platform_or_method text default '',
  category           text default 'General',
  body_text          text default '',
  sentiment          text not null default 'neutral' check (sentiment in ('positive', 'neutral', 'negative')),
  keywords           text[] default '{}',
  is_cleaned         boolean not null default true
);

create table if not exists public.brief_views (
  id              uuid primary key default gen_random_uuid(),
  analysis_id     uuid not null references public.analyses(id) on delete cascade,
  viewer_name     text not null,
  viewer_email    text not null,
  viewer_company  text default '',
  device_type     text default 'Desktop',
  viewed_at       timestamptz not null default now()
);

create table if not exists public.change_requests (
  id                uuid primary key default gen_random_uuid(),
  analysis_id       uuid not null references public.analyses(id) on delete cascade,
  requester_name    text not null,
  requester_email   text not null,
  request_category  text not null default 'Data Update',
  requested_change  text not null,
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_response    text default '',
  created_at        timestamptz not null default now(),
  reviewed_at       timestamptz null
);

create index if not exists analyses_user_id_idx        on public.analyses (user_id);
create index if not exists analyses_share_token_idx    on public.analyses (share_token);
create index if not exists analysis_rows_analysis_idx  on public.analysis_rows (analysis_id);
create index if not exists brief_views_analysis_idx    on public.brief_views (analysis_id, viewed_at desc);
create index if not exists change_requests_analysis_idx on public.change_requests (analysis_id, status);
create index if not exists change_requests_email_idx   on public.change_requests (lower(requester_email));

-- Keep updated_at fresh on every update.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists analyses_touch_updated_at on public.analyses;
create trigger analyses_touch_updated_at
  before update on public.analyses
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Single-admin helper. The admin email is hard-wired here so that RLS does
-- not depend on any client-side value.
-- ---------------------------------------------------------------------------
create or replace function public.is_pulse_admin()
returns boolean
language sql
stable
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = lower('jyothikaariga26@gmail.com');
$$;

revoke all on function public.is_pulse_admin() from public, anon;
grant execute on function public.is_pulse_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Row-Level Security — admin-only via auth.uid() AND public.is_pulse_admin()
-- ---------------------------------------------------------------------------
alter table public.analyses       enable row level security;
alter table public.analysis_rows  enable row level security;
alter table public.brief_views    enable row level security;
alter table public.change_requests enable row level security;

-- Drop earlier policy names (from the owner-only version) and our own, so the
-- script can be re-applied cleanly.
drop policy if exists "analyses_owner_select" on public.analyses;
drop policy if exists "analyses_owner_insert" on public.analyses;
drop policy if exists "analyses_owner_update" on public.analyses;
drop policy if exists "analyses_owner_delete" on public.analyses;
drop policy if exists "analysis_rows_owner_select" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_insert" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_update" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_delete" on public.analysis_rows;
drop policy if exists "analyses_admin_select" on public.analyses;
drop policy if exists "analyses_admin_insert" on public.analyses;
drop policy if exists "analyses_admin_update" on public.analyses;
drop policy if exists "analyses_admin_delete" on public.analyses;
drop policy if exists "analysis_rows_admin_select" on public.analysis_rows;
drop policy if exists "analysis_rows_admin_insert" on public.analysis_rows;
drop policy if exists "analysis_rows_admin_update" on public.analysis_rows;
drop policy if exists "analysis_rows_admin_delete" on public.analysis_rows;
drop policy if exists "brief_views_admin_select" on public.brief_views;
drop policy if exists "change_requests_admin_select" on public.change_requests;
drop policy if exists "change_requests_admin_update" on public.change_requests;
drop policy if exists "change_requests_admin_delete" on public.change_requests;

create policy "analyses_admin_select" on public.analyses
  for select to authenticated
  using (auth.uid() = user_id and public.is_pulse_admin());

create policy "analyses_admin_insert" on public.analyses
  for insert to authenticated
  with check (auth.uid() = user_id and public.is_pulse_admin());

create policy "analyses_admin_update" on public.analyses
  for update to authenticated
  using (auth.uid() = user_id and public.is_pulse_admin())
  with check (auth.uid() = user_id and public.is_pulse_admin());

create policy "analyses_admin_delete" on public.analyses
  for delete to authenticated
  using (auth.uid() = user_id and public.is_pulse_admin());

create policy "analysis_rows_admin_select" on public.analysis_rows
  for select to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_admin_insert" on public.analysis_rows
  for insert to authenticated
  with check (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_admin_update" on public.analysis_rows
  for update to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ))
  with check (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_admin_delete" on public.analysis_rows
  for delete to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "brief_views_admin_select" on public.brief_views
  for select to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = brief_views.analysis_id and a.user_id = auth.uid()
  ));

create policy "change_requests_admin_select" on public.change_requests
  for select to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = change_requests.analysis_id and a.user_id = auth.uid()
  ));

create policy "change_requests_admin_update" on public.change_requests
  for update to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = change_requests.analysis_id and a.user_id = auth.uid()
  ))
  with check (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = change_requests.analysis_id and a.user_id = auth.uid()
  ));

create policy "change_requests_admin_delete" on public.change_requests
  for delete to authenticated
  using (public.is_pulse_admin() and exists (
    select 1 from public.analyses a
    where a.id = change_requests.analysis_id and a.user_id = auth.uid()
  ));

-- Table privileges. Anonymous visitors get nothing directly. Authenticated
-- users get only what the admin policies allow. Viewer writes (brief_views,
-- change_requests) happen exclusively inside SECURITY DEFINER RPCs.
revoke all on public.analyses        from anon, authenticated;
revoke all on public.analysis_rows   from anon, authenticated;
revoke all on public.brief_views     from anon, authenticated;
revoke all on public.change_requests from anon, authenticated;

grant select, insert, update, delete on public.analyses       to authenticated;
grant select, insert, update, delete on public.analysis_rows  to authenticated;
grant select                          on public.brief_views   to authenticated;
grant select, update, delete          on public.change_requests to authenticated;

-- ---------------------------------------------------------------------------
-- get_public_brief — the viewer read path.
-- Returns nothing but the check-in prompt until name + work email (and the
-- PIN, when set) are valid. Each successful unlock is logged to brief_views.
-- ---------------------------------------------------------------------------
drop function if exists public.get_public_brief(text, text);
drop function if exists public.get_public_brief(text, text, text, text, text, text);

create or replace function public.get_public_brief(
  p_token          text,
  p_pin            text default null,
  p_viewer_name    text default null,
  p_viewer_email   text default null,
  p_viewer_company text default null,
  p_device_type    text default 'Desktop'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a           public.analyses%rowtype;
  v_name      text := left(btrim(coalesce(p_viewer_name, '')), 120);
  v_email     text := lower(left(btrim(coalesce(p_viewer_email, '')), 254));
  v_company   text := left(btrim(coalesce(p_viewer_company, '')), 160);
  v_device    text := left(coalesce(nullif(btrim(coalesce(p_device_type, '')), ''), 'Desktop'), 30);
  pin_set     boolean;
  pin_ok      boolean;
  identity_ok boolean;
  rows_json   jsonb;
  meta        jsonb;
  cr          jsonb;
begin
  if p_token is null or length(p_token) = 0 then
    return jsonb_build_object('found', false);
  end if;

  select * into a
  from public.analyses
  where share_token = p_token and is_shared = true
  limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  pin_set     := a.access_pin is not null and a.access_pin <> '';
  pin_ok      := (not pin_set) or (p_pin is not null and p_pin = a.access_pin);
  identity_ok := v_name <> '' and v_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$';

  -- Gate only when a toggle is on. With both off, the brief opens straight away.
  if (not pin_ok) or (a.require_checkin and not identity_ok) then
    return jsonb_build_object(
      'found', true,
      'requires_checkin', true,
      'requires_pin', pin_set,
      'requires_identity', a.require_checkin,
      'pin_invalid', (pin_set and p_pin is not null and p_pin <> '' and not pin_ok),
      'company_name', a.company_name,
      'title', a.title
    );
  end if;

  -- Identified visitors are recorded for the admin. Every open counts as a view.
  if identity_ok then
    insert into public.brief_views (analysis_id, viewer_name, viewer_email, viewer_company, device_type)
    values (a.id, v_name, v_email, v_company, v_device);
  end if;

  update public.analyses
     set view_count = view_count + 1,
         last_viewed_at = now()
   where id = a.id
   returning * into a;

  meta := to_jsonb(a) - 'access_pin' - 'user_id';

  select coalesce(jsonb_agg(to_jsonb(r) - 'analysis_id' order by r.record_date nulls last, r.id), '[]'::jsonb)
    into rows_json
  from public.analysis_rows r
  where r.analysis_id = a.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'request_category', c.request_category,
           'requested_change', c.requested_change,
           'status', c.status,
           'admin_response', c.admin_response,
           'created_at', c.created_at,
           'reviewed_at', c.reviewed_at
         ) order by c.created_at desc), '[]'::jsonb)
    into cr
  from public.change_requests c
  where c.analysis_id = a.id and identity_ok and lower(c.requester_email) = v_email;

  return jsonb_build_object(
    'found', true,
    'requires_checkin', false,
    'requires_pin', pin_set,
    'requires_identity', a.require_checkin,
    'analysis', meta,
    'rows', rows_json,
    'change_requests', cr,
    'viewer', jsonb_build_object('name', v_name, 'email', v_email)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- submit_change_request — viewers propose a change. Lands as 'pending'.
-- ---------------------------------------------------------------------------
create or replace function public.submit_change_request(
  p_token           text,
  p_pin             text default null,
  p_requester_name  text default null,
  p_requester_email text default null,
  p_request_category text default 'Data Update',
  p_requested_change text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a        public.analyses%rowtype;
  v_name   text := left(btrim(coalesce(p_requester_name, '')), 120);
  v_email  text := lower(left(btrim(coalesce(p_requester_email, '')), 254));
  v_cat    text := coalesce(p_request_category, '');
  v_change text := left(btrim(coalesce(p_requested_change, '')), 2000);
  v_open   integer;
  v_row    public.change_requests%rowtype;
begin
  select * into a
  from public.analyses
  where share_token = p_token and is_shared = true
  limit 1;

  if not found then
    raise exception 'This brief is not available.';
  end if;

  if a.access_pin is not null and a.access_pin <> '' and (p_pin is null or p_pin <> a.access_pin) then
    raise exception 'Enter the correct 4-digit PIN to send a request.';
  end if;

  if v_name = '' then
    raise exception 'Please enter your name.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.';
  end if;
  if v_cat not in ('Data Update', 'Filter / Scope', 'Note Correction', 'Add New Dataset') then
    raise exception 'Choose a valid request category.';
  end if;
  if char_length(v_change) < 10 then
    raise exception 'Describe the requested change in at least 10 characters.';
  end if;

  -- Light spam guard: at most 10 open requests per viewer per brief.
  select count(*) into v_open
  from public.change_requests c
  where c.analysis_id = a.id and lower(c.requester_email) = v_email and c.status = 'pending';
  if v_open >= 10 then
    raise exception 'You already have 10 requests awaiting review. Please wait for a response first.';
  end if;

  insert into public.change_requests (analysis_id, requester_name, requester_email, request_category, requested_change)
  values (a.id, v_name, v_email, v_cat, v_change)
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'request', jsonb_build_object(
      'id', v_row.id,
      'request_category', v_row.request_category,
      'requested_change', v_row.requested_change,
      'status', v_row.status,
      'admin_response', v_row.admin_response,
      'created_at', v_row.created_at,
      'reviewed_at', v_row.reviewed_at
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- get_viewer_change_requests — lets a checked-in viewer refresh their request
-- statuses without logging another brief view.
-- ---------------------------------------------------------------------------
create or replace function public.get_viewer_change_requests(
  p_token        text,
  p_pin          text default null,
  p_viewer_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a       public.analyses%rowtype;
  v_email text := lower(left(btrim(coalesce(p_viewer_email, '')), 254));
  result  jsonb;
begin
  select * into a
  from public.analyses
  where share_token = p_token and is_shared = true
  limit 1;

  if not found then
    raise exception 'This brief is not available.';
  end if;
  if a.access_pin is not null and a.access_pin <> '' and (p_pin is null or p_pin <> a.access_pin) then
    raise exception 'Enter the correct 4-digit PIN.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'request_category', c.request_category,
           'requested_change', c.requested_change,
           'status', c.status,
           'admin_response', c.admin_response,
           'created_at', c.created_at,
           'reviewed_at', c.reviewed_at
         ) order by c.created_at desc), '[]'::jsonb)
    into result
  from public.change_requests c
  where c.analysis_id = a.id and lower(c.requester_email) = v_email;

  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke all on function public.get_public_brief(text, text, text, text, text, text) from public;
revoke all on function public.submit_change_request(text, text, text, text, text, text) from public;
revoke all on function public.get_viewer_change_requests(text, text, text) from public;
grant execute on function public.get_public_brief(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_change_request(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_viewer_change_requests(text, text, text) to anon, authenticated;
