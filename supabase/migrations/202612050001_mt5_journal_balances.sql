-- Keep journal trade fields and the most recent local MT5 account balance.
-- initial_balance is captured at the first successful bridge sync for an account.
alter table public.trades
  add column if not exists stop_loss numeric(20,8),
  add column if not exists take_profit numeric(20,8),
  add column if not exists trading_session text,
  add column if not exists reason text,
  add column if not exists confirmation text,
  add column if not exists correction text,
  add column if not exists exit_type text;

alter table public.api_connections
  add column if not exists mt5_login text,
  add column if not exists mt5_server text,
  add column if not exists currency text,
  add column if not exists initial_balance numeric(20,8),
  add column if not exists current_balance numeric(20,8),
  add column if not exists equity numeric(20,8);
