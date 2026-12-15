-- 0004_billing_ledger.sql — sổ cái credit + RPC nguyên tử cho webhook SePay.
-- Chạy trong Supabase SQL Editor sau 0003. Chỉ service_role được gọi 2 RPC này
-- (webhook dùng admin client); browser bị chặn bởi guard auth.role().

-- Sổ cái: mọi lần cộng/trừ credit đều ghi 1 dòng để đối soát.
create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null,
  ref_order_code text,
  balance_after integer not null check (balance_after >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_transactions_user_id
  on public.credit_transactions (user_id);

alter table public.credit_transactions enable row level security;

drop policy if exists "Users view own credit transactions"
  on public.credit_transactions;
create policy "Users view own credit transactions" on public.credit_transactions
  for select using (auth.uid() = user_id);
-- Không có policy insert/update/delete → chỉ service_role ghi được.

-- Chốt đơn paid + cộng credit/gia hạn plan trong 1 transaction.
-- Idempotent theo gateway_tx_id và theo trạng thái đơn.
create or replace function public.apply_billing_order(
  p_order_code text,
  p_gateway_tx_id text,
  p_plan text,
  p_credits integer,
  p_duration_days integer,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  v_order public.billing_orders%rowtype;
  v_profile public.profiles%rowtype;
  v_new_expires timestamptz;
  v_new_balance integer;
  v_base timestamptz;
begin
  if coalesce(auth.role(), 'anon') <> 'service_role' then
    raise exception 'Forbidden';
  end if;
  if p_gateway_tx_id is null or p_gateway_tx_id = '' then
    raise exception 'Thiếu gateway_tx_id';
  end if;
  if p_credits is null or p_credits < 0 then
    raise exception 'Số credit không hợp lệ';
  end if;

  -- Giao dịch đã xử lý rồi → trả ok để webhook không retry.
  perform 1 from public.billing_orders where gateway_tx_id = p_gateway_tx_id;
  if found then
    return jsonb_build_object('ok', true, 'deduped', true);
  end if;

  select * into v_order from public.billing_orders
    where order_code = p_order_code for update;
  if not found then
    raise exception 'Đơn % không tồn tại', p_order_code;
  end if;
  if v_order.status = 'paid' then
    return jsonb_build_object('ok', true, 'deduped', true);
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Đơn % không ở trạng thái pending', p_order_code;
  end if;

  update public.billing_orders
    set status = 'paid',
        gateway_tx_id = p_gateway_tx_id,
        webhook_payload = p_payload,
        paid_at = now()
    where id = v_order.id;

  select * into v_profile from public.profiles
    where id = v_order.user_id for update;
  if not found then
    raise exception 'Profile không tồn tại';
  end if;

  v_new_balance := v_profile.credits_balance + p_credits;
  v_new_expires := v_profile.plan_expires_at;

  if p_plan is not null and p_plan <> '' then
    -- Cộng dồn: nếu gói cũ còn hạn thì nối tiếp, hết hạn thì tính từ nay.
    v_base := now();
    if v_profile.plan_expires_at is not null and v_profile.plan_expires_at > now()
       and v_profile.plan = p_plan then
      v_base := v_profile.plan_expires_at;
    end if;
    v_new_expires := v_base + (p_duration_days || ' days')::interval;
    update public.profiles
      set plan = p_plan,
          credits_balance = v_new_balance,
          plan_expires_at = v_new_expires,
          updated_at = now()
      where id = v_profile.id;
  else
    -- Gói nạp lẻ: chỉ cộng credit, giữ nguyên plan/hạn.
    update public.profiles
      set credits_balance = v_new_balance,
          updated_at = now()
      where id = v_profile.id;
  end if;

  insert into public.credit_transactions
    (user_id, delta, reason, ref_order_code, balance_after)
    values (v_profile.id, p_credits, 'billing:' || v_order.package_id,
            v_order.order_code, v_new_balance);

  return jsonb_build_object(
    'ok', true,
    'order_code', v_order.order_code,
    'plan', coalesce(p_plan, v_profile.plan),
    'balance_after', v_new_balance
  );
end;
$$;

-- Trừ credit khi chạy AI (Chặng 3) — khóa dòng profile, không bao giờ âm.
create or replace function public.spend_credits(
  p_user_id uuid,
  p_amount integer,
  p_reason text
)
returns integer
language plpgsql
security definer set search_path = ''
as $$
declare
  v_balance integer;
  v_new_balance integer;
begin
  if coalesce(auth.role(), 'anon') <> 'service_role' then
    raise exception 'Forbidden';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Số credit trừ không hợp lệ';
  end if;

  select credits_balance into v_balance from public.profiles
    where id = p_user_id for update;
  if not found then
    raise exception 'Profile không tồn tại';
  end if;
  if v_balance < p_amount then
    raise exception 'Hết credit (còn %, cần %)', v_balance, p_amount;
  end if;

  v_new_balance := v_balance - p_amount;
  update public.profiles
    set credits_balance = v_new_balance,
        updated_at = now()
    where id = p_user_id;

  insert into public.credit_transactions
    (user_id, delta, reason, balance_after)
    values (p_user_id, -p_amount, p_reason, v_new_balance);

  return v_new_balance;
end;
$$;
