-- UUID based roles; Supabase Auth remains the identity source.
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon;
grant select, insert, update, delete on public.user_roles to authenticated;

-- Replace claim-only checks with the protected UUID role table. SECURITY DEFINER avoids RLS recursion.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = 'admin'
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "user roles select self or admin" on public.user_roles;
create policy "user roles select self or admin" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "user roles admin write" on public.user_roles;
create policy "user roles admin write" on public.user_roles
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Existing accounts start as members; no one receives admin rights from email or user metadata.
insert into public.user_roles (user_id, role)
select id, 'member' from auth.users on conflict (user_id) do nothing;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, delivery_email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''), new.email)
  on conflict (id) do nothing;
  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'member') on conflict (user_id) do nothing;
  return new;
end;
$$;

-- Administrators can manage every private Storage object used by this project.
drop policy if exists "admins manage all project files" on storage.objects;
create policy "admins manage all project files" on storage.objects
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
