-- CMS metadata and uploads are separate from customer journals, products and payments.
create table public.site_content (
  id uuid primary key default gen_random_uuid(),
  page text not null check (page in ('Tutorials','E-Book Store','Blog')),
  title text not null check (length(btrim(title)) between 1 and 200),
  subtitle text not null default '' check (length(subtitle)<=200),
  caption text not null default '' check (length(caption)<=1000),
  body text not null default '' check (length(body)<=100000),
  category text not null default '' check (length(category)<=80),
  media_type text not null default 'image' check (media_type in ('image','video')),
  cover_path text not null default '',
  media_path text not null default '',
  document_path text not null default '',
  price numeric(12,2) not null default 0 check (price between 0 and 1000000),
  checkout_url text not null default '' check (checkout_url='' or (length(checkout_url)<=2000 and checkout_url ~* '^https://[^[:space:]]+$')),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cms_page_media check (page='Tutorials' or (media_type='image' and media_path='')),
  constraint cms_page_price check (page='E-Book Store' or (price=0 and checkout_url='' and document_path='')),
  constraint cms_publish_requirements check (status<>'published' or (
    length(btrim(caption))>0 and
    (case when media_type='video' then media_path<>'' else cover_path<>'' end) and
    (page<>'Blog' or length(btrim(body))>0) and
    (page<>'E-Book Store' or (case when price>0 then checkout_url<>'' else document_path<>'' end))
  ))
);
create index site_content_page_status_created on public.site_content(page,status,created_at desc,id desc);
alter table public.site_content enable row level security;
revoke all on public.site_content from anon, authenticated;
grant select, insert, update on public.site_content to authenticated;
create policy "members read published cms content" on public.site_content for select to authenticated
  using (status='published' or (select public.is_admin()));
create policy "admins insert cms content" on public.site_content for insert to authenticated
  with check ((select public.is_admin()));
create policy "admins update cms content" on public.site_content for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.stamp_site_content_update() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at=clock_timestamp();
  new.created_at=old.created_at;
  return new;
end;
$$;
revoke all on function public.stamp_site_content_update() from public;
create trigger site_content_update before update on public.site_content
for each row execute function public.stamp_site_content_update();

-- Private bucket: unpublished uploads and paid PDFs never become public URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cms-media','cms-media',false,52428800,array['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','application/pdf']);
create policy "admins manage cms media" on storage.objects for all to authenticated
  using (bucket_id='cms-media' and (select public.is_admin()))
  with check (bucket_id='cms-media' and (select public.is_admin()));
create policy "members read published cms media" on storage.objects for select to authenticated
  using (bucket_id='cms-media' and exists (
    select 1 from public.site_content c where c.status='published' and (
      name=c.cover_path or (c.page='Tutorials' and c.media_type='video' and name=c.media_path)
      or (c.page='E-Book Store' and c.price=0 and name=c.document_path)
    )
  ));
comment on table public.site_content is 'Admin-managed Tutorials, E-Book Store and Blog publications. Archive is reversible. Paid checkout and delivery remain with the configured external provider.';
