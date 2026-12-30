alter table public.site_content add column button_label text not null default ''
  check (length(button_label) <= 60);
comment on column public.site_content.button_label is 'Optional admin button text. An empty value uses the page-specific default action.';
