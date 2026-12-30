alter table public.site_content add column placement text not null default 'start'
  check (placement in ('start','end'));
comment on column public.site_content.placement is 'Display the publication at the start or end of its selected content page.';
