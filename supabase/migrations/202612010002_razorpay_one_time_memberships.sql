-- Razorpay one-time membership checkout. Recurring/automatic debit is intentionally not implemented.
alter table public.payments
  add column if not exists gateway_order_id text,
  add column if not exists gateway_payment_id text,
  add column if not exists billing_details jsonb not null default '{}'::jsonb,
  add column if not exists failure_code text,
  add column if not exists failure_description text,
  add column if not exists receipt_number text;

create unique index if not exists payments_gateway_order_id_uidx
  on public.payments (gateway_order_id) where gateway_order_id is not null;
create unique index if not exists payments_gateway_payment_id_uidx
  on public.payments (gateway_payment_id) where gateway_payment_id is not null;
create index if not exists memberships_user_expiry_idx
  on public.memberships (user_id, status, ends_at desc);
create index if not exists payments_user_created_idx
  on public.payments (user_id, created_at desc);

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider = 'razorpay'),
  event_id text not null,
  event_type text not null,
  processing_status text not null default 'processed' check (processing_status in ('processed','ignored')),
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);
alter table public.payment_webhook_events enable row level security;
drop policy if exists "payment webhook events admin read" on public.payment_webhook_events;
create policy "payment webhook events admin read" on public.payment_webhook_events
  for select to authenticated using ((select public.is_admin()));
grant select on public.payment_webhook_events to authenticated;
revoke insert, update, delete on public.payment_webhook_events from anon, authenticated;

create or replace function public.expire_memberships()
returns integer language plpgsql security definer set search_path = '' as $$
declare affected integer;
begin
  update public.memberships
  set status = 'expired', updated_at = now()
  where status = 'active' and ends_at is not null and ends_at <= now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.expire_memberships() from public, anon, authenticated;
grant execute on function public.expire_memberships() to service_role;

comment on table public.payment_webhook_events is 'Razorpay webhook idempotency record; stores event IDs only, never raw payment payloads.';
comment on column public.payments.billing_details is 'Minimal receipt billing details; never stores card, bank, UPI PIN, or payment credentials.';
comment on function public.expire_memberships() is 'Run from a trusted scheduled job. Renewals remain manual; no automatic debit is enabled.';

-- Lock and activate the matching one-time payment atomically. A concurrent webhook
-- and browser verification callback can therefore never extend the same purchase twice.
create or replace function public.confirm_razorpay_membership(p_order_id text, p_payment_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare pay public.payments%rowtype; member public.memberships%rowtype; current_end timestamptz; start_at timestamptz;
begin
  select * into pay from public.payments where gateway_order_id = p_order_id for update;
  if not found then raise exception 'Payment order not found'; end if;
  if pay.gateway_payment_id is not null and pay.gateway_payment_id <> p_payment_id then raise exception 'Order already linked to a different payment'; end if;
  select * into member from public.memberships where id = pay.membership_id for update;
  if not found then raise exception 'Membership not found'; end if;
  if pay.status <> 'succeeded' then
    update public.payments set status = 'succeeded', gateway_payment_id = p_payment_id, failure_code = null, failure_description = null where id = pay.id;
    select ends_at into current_end from public.memberships where user_id = pay.user_id and status = 'active' and ends_at > now() order by ends_at desc limit 1;
    start_at := greatest(now(), coalesce(current_end, now()));
    update public.memberships set status = 'active', starts_at = start_at, ends_at = start_at + interval '1 month', updated_at = now() where id = member.id returning * into member;
  end if;
  return jsonb_build_object('id', member.id, 'plan', member.plan, 'status', member.status, 'starts_at', member.starts_at, 'ends_at', member.ends_at);
end;
$$;
revoke all on function public.confirm_razorpay_membership(text,text) from public, anon, authenticated;
grant execute on function public.confirm_razorpay_membership(text,text) to service_role;
comment on function public.confirm_razorpay_membership(text,text) is 'Idempotently activate a one-time Razorpay membership after trusted payment verification.';
