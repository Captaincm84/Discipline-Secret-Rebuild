-- RUN ONLY AFTER reviewing the target account UUID and confirming the promotion.
-- Requires 202612020001_user_roles_admin_rls.sql to have been applied.
do $$
declare target_id uuid;
begin
  select id into target_id
  from auth.users
  where lower(email) = lower('Chetan.visualwork@gmail.com');

  if target_id is null then
    raise exception 'No Supabase Auth user found for Chetan.visualwork@gmail.com. They must sign in or create an account first.';
  end if;

  insert into public.user_roles (user_id, role)
  values (target_id, 'admin')
  on conflict (user_id) do update set role = 'admin', updated_at = now();

  raise notice 'Admin role assigned to UUID %', target_id;
end;
$$;
