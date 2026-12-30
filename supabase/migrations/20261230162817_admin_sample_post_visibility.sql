-- Sample cards are built into the application. Keep reversible visibility markers
-- so admin deletion applies consistently across devices without removing source data.
create table public.site_hidden_samples (
  page text not null check (page in ('Tutorials','E-Book Store','Blog')),
  sample_key text not null check (length(sample_key) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (page,sample_key)
);
alter table public.site_hidden_samples enable row level security;
revoke all on public.site_hidden_samples from anon, authenticated;
grant select, insert, delete on public.site_hidden_samples to authenticated;
create policy "members read sample visibility" on public.site_hidden_samples
  for select to authenticated using (true);
create policy "admins hide sample posts" on public.site_hidden_samples
  for insert to authenticated with check ((select public.is_admin()));
create policy "admins restore sample posts" on public.site_hidden_samples
  for delete to authenticated using ((select public.is_admin()));
