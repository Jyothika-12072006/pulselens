-- ============================================================================
-- PulseLens — Supabase schema, Row-Level Security and public brief RPC.
-- Idempotent: safe to re-run.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.analyses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  title            text not null,
  company_name     text not null default '',
  dataset_type     text not null check (dataset_type in ('reviews', 'personal')),
  analyst_note     text default '',
  share_token      text unique not null,
  is_shared        boolean not null default false,
  access_pin       text null,
  view_count       integer not null default 0,
  last_viewed_at   timestamptz null,
  quality_summary  jsonb default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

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

create index if not exists analyses_user_id_idx      on public.analyses (user_id);
create index if not exists analyses_share_token_idx  on public.analyses (share_token);
create index if not exists analysis_rows_analysis_idx on public.analysis_rows (analysis_id);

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
-- Row-Level Security — owner-only access via auth.uid()
-- ---------------------------------------------------------------------------
alter table public.analyses      enable row level security;
alter table public.analysis_rows enable row level security;

-- Drop any previous policies so the script can be re-applied cleanly.
drop policy if exists "analyses_owner_select" on public.analyses;
drop policy if exists "analyses_owner_insert" on public.analyses;
drop policy if exists "analyses_owner_update" on public.analyses;
drop policy if exists "analyses_owner_delete" on public.analyses;
drop policy if exists "analysis_rows_owner_select" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_insert" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_update" on public.analysis_rows;
drop policy if exists "analysis_rows_owner_delete" on public.analysis_rows;

create policy "analyses_owner_select" on public.analyses
  for select to authenticated
  using (auth.uid() = user_id);

create policy "analyses_owner_insert" on public.analyses
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "analyses_owner_update" on public.analyses
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "analyses_owner_delete" on public.analyses
  for delete to authenticated
  using (auth.uid() = user_id);

create policy "analysis_rows_owner_select" on public.analysis_rows
  for select to authenticated
  using (exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_owner_insert" on public.analysis_rows
  for insert to authenticated
  with check (exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_owner_update" on public.analysis_rows
  for update to authenticated
  using (exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

create policy "analysis_rows_owner_delete" on public.analysis_rows
  for delete to authenticated
  using (exists (
    select 1 from public.analyses a
    where a.id = analysis_rows.analysis_id and a.user_id = auth.uid()
  ));

-- Anonymous visitors get no direct table access at all (no policy = denied).
revoke all on public.analyses      from anon;
revoke all on public.analysis_rows from anon;
grant select, insert, update, delete on public.analyses      to authenticated;
grant select, insert, update, delete on public.analysis_rows to authenticated;

-- ---------------------------------------------------------------------------
-- Public brief RPC — the only anonymous read path.
-- SECURITY DEFINER bypasses RLS deliberately, but only ever returns data for
-- a single shared analysis matched by its unguessable share_token.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_brief(
  p_token text,
  p_pin   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a      public.analyses%rowtype;
  rows_json jsonb;
  meta   jsonb;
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

  -- PIN gate: nothing beyond the title/company is revealed without the PIN.
  if a.access_pin is not null and a.access_pin <> '' and (p_pin is null or p_pin <> a.access_pin) then
    return jsonb_build_object(
      'found', true,
      'requires_pin', true,
      'company_name', a.company_name,
      'title', a.title
    );
  end if;

  -- Valid access: record the engagement.
  update public.analyses
     set view_count = view_count + 1,
         last_viewed_at = now()
   where id = a.id
   returning * into a;

  -- Metadata without secrets (access_pin) or ownership (user_id).
  meta := to_jsonb(a) - 'access_pin' - 'user_id';

  select coalesce(jsonb_agg(to_jsonb(r) - 'analysis_id' order by r.record_date nulls last, r.id), '[]'::jsonb)
    into rows_json
  from public.analysis_rows r
  where r.analysis_id = a.id;

  return jsonb_build_object(
    'found', true,
    'requires_pin', false,
    'analysis', meta,
    'rows', rows_json
  );
end;
$$;

revoke all on function public.get_public_brief(text, text) from public;
grant execute on function public.get_public_brief(text, text) to anon, authenticated;
