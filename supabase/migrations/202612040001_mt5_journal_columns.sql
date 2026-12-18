-- Add journal-compatible columns for data imported from MT5. Provider fields
-- remain nullable so older/manual trade rows are unchanged.
alter table public.trades
  add column if not exists stop_loss numeric(20,8),
  add column if not exists take_profit numeric(20,8),
  add column if not exists trading_session text,
  add column if not exists reason text,
  add column if not exists confirmation text,
  add column if not exists correction text,
  add column if not exists exit_type text;
