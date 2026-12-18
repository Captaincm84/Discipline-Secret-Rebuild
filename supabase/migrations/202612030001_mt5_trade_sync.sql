-- Idempotent identity for trades imported by the local MT5 bridge.
-- Existing manual trades keep external_id NULL and are unaffected.
alter table public.trades add column if not exists external_id text;
create unique index if not exists trades_user_source_external_id_uidx
  on public.trades (user_id, source, external_id);

comment on column public.trades.external_id is
  'Stable provider trade identifier used for safe upserts; NULL for manually entered trades.';
