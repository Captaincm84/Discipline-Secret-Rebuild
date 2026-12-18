-- Discipline Secrets core schema. Apply with Supabase SQL editor or CLI.
-- Supabase Auth owns the Users entity (auth.users); profiles stores app-facing fields.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  contact_email text,
  mobile_number text,
  timezone text not null default 'Asia/Kolkata',
  delivery_email text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  trading_profile jsonb not null default '{}'::jsonb,
  journal_preferences jsonb not null default '{}'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, delivery_email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''), new.email)
  on conflict (id) do nothing;
  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('long','short','buy','sell')),
  quantity numeric(20,8), entry_price numeric(20,8), exit_price numeric(20,8),
  fees numeric(20,8) not null default 0, pnl numeric(20,8),
  opened_at timestamptz, closed_at timestamptz, notes text,
  source text not null default 'manual',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid references public.trades(id) on delete set null,
  entry_date date not null default current_date,
  title text not null default '', content text not null default '',
  mood text, tags text[] not null default '{}', attachment_paths text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('Free','Pro','Elite')),
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','expired')),
  starts_at timestamptz, ends_at timestamptz, provider_reference text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  membership_id uuid references public.memberships(id) on delete set null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'INR',
  status text not null check (status in ('pending','succeeded','failed','refunded')),
  provider text, provider_reference text, invoice_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique, title text not null, description text not null default '',
  product_type text not null check (product_type in ('ebook','audiobook','course','other')),
  price numeric(12,2) not null default 0 check (price >= 0),
  currency text not null default 'INR', cover_path text, file_path text,
  required_plan text check (required_plan in ('Free','Pro','Elite')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  payment_id uuid references public.payments(id) on delete set null,
  quantity integer not null default 1 check (quantity > 0),
  amount numeric(12,2) not null check (amount >= 0), currency text not null default 'INR',
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled','refunded')),
  delivery_email text, created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null default '', category text not null default 'general',
  read_at timestamptz, created_at timestamptz not null default now()
);

-- Store provider/account metadata only. Never store broker passwords or API tokens here.
create table if not exists public.api_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('Zerodha','MT5','Angel One','Delta Exchange')),
  account_label text,
  status text not null default 'disconnected' check (status in ('disconnected','pending','connected','error')),
  last_sync_at timestamptz, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, account_label)
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null, channel text not null default 'in_app',
  status text not null default 'draft' check (status in ('draft','scheduled','active','paused','completed')),
  starts_at timestamptz, ends_at timestamptz,
  audience jsonb not null default '{}'::jsonb, content jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

do $$
declare t text;
begin
  foreach t in array array['profiles','trades','journal_entries','memberships','payments','products','orders','user_settings','notifications','api_connections','campaigns'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists "profile select own or admin" on public.profiles;
create policy "profile select own or admin" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "profile insert self" on public.profiles;
create policy "profile insert self" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "profile update self or admin" on public.profiles;
create policy "profile update self or admin" on public.profiles for update to authenticated using (id = (select auth.uid()) or (select public.is_admin())) with check (id = (select auth.uid()) or (select public.is_admin()));

-- Row ownership policies for user-scoped records.
do $$
declare t text;
begin
  foreach t in array array['trades','journal_entries','memberships','payments','orders','user_settings','notifications','api_connections'] loop
    execute format('drop policy if exists %I on public.%I', t || ' select own/admin', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t || ' select own/admin', t);
    execute format('drop policy if exists %I on public.%I', t || ' insert own/admin', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()) or (select public.is_admin()))', t || ' insert own/admin', t);
    execute format('drop policy if exists %I on public.%I', t || ' update own/admin', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid()) or (select public.is_admin())) with check (user_id = (select auth.uid()) or (select public.is_admin()))', t || ' update own/admin', t);
    execute format('drop policy if exists %I on public.%I', t || ' delete own/admin', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t || ' delete own/admin', t);
  end loop;
end $$;
-- Financial/membership/order mutations are server-owned: never let a user self-upgrade or fake payment.
drop policy if exists "memberships insert own/admin" on public.memberships;
drop policy if exists "memberships update own/admin" on public.memberships;
drop policy if exists "memberships delete own/admin" on public.memberships;
create policy "memberships admin write" on public.memberships for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "payments insert own/admin" on public.payments;
drop policy if exists "payments update own/admin" on public.payments;
drop policy if exists "payments delete own/admin" on public.payments;
create policy "payments admin write" on public.payments for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "orders insert own/admin" on public.orders;
drop policy if exists "orders update own/admin" on public.orders;
drop policy if exists "orders delete own/admin" on public.orders;
create policy "orders admin write" on public.orders for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "active products readable" on public.products;
create policy "active products readable" on public.products for select to anon, authenticated using (is_active or (select public.is_admin()));
drop policy if exists "products admin write" on public.products;
create policy "products admin write" on public.products for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "campaigns admin only" on public.campaigns;
create policy "campaigns admin only" on public.campaigns for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

grant select, insert, update, delete on public.profiles, public.trades, public.journal_entries, public.user_settings, public.notifications, public.api_connections to authenticated;
grant select, insert, update, delete on public.memberships, public.payments, public.orders to authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products, public.campaigns to authenticated;
grant select on public.campaigns to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-media','profile-media',false,5242880,array['image/png','image/jpeg','image/webp']),
  ('journal-attachments','journal-attachments',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf']),
  ('product-files','product-files',false,52428800,array['application/pdf','audio/mpeg','audio/mp4'])
on conflict (id) do nothing;

drop policy if exists "users manage own profile media" on storage.objects;
create policy "users manage own profile media" on storage.objects for all to authenticated using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "users manage own journal attachments" on storage.objects;
create policy "users manage own journal attachments" on storage.objects for all to authenticated using (bucket_id = 'journal-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'journal-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "admins manage product files" on storage.objects;
create policy "admins manage product files" on storage.objects for all to authenticated using (bucket_id = 'product-files' and (select public.is_admin())) with check (bucket_id = 'product-files' and (select public.is_admin()));
drop policy if exists "members download entitled product files" on storage.objects;
create policy "members download entitled product files" on storage.objects for select to authenticated using (
  bucket_id = 'product-files' and exists (
    select 1 from public.products p
    where p.file_path = name and p.is_active and (
      p.required_plan is null or p.required_plan = 'Free' or exists (
        select 1 from public.memberships m
        where m.user_id = (select auth.uid()) and m.status = 'active'
          and (m.ends_at is null or m.ends_at > now())
          and case p.required_plan when 'Pro' then m.plan in ('Pro','Elite') when 'Elite' then m.plan = 'Elite' else false end
      )
    )
  )
);

comment on table public.api_connections is 'Provider and sync metadata only; broker secrets belong in encrypted server-side secret storage.';
comment on table public.payments is 'Write only from trusted server/billing functions; never trust a browser payment result.';
