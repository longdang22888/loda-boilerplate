-- 0008_admin_credits.sql — RPC cộng/trừ credit thủ công cho admin.
-- Khóa dòng profile + ghi credit_transactions (reason "admin:<note>"),
-- không sửa chay số dư. Chỉ service_role gọi được.

create or replace function public.grant_credits(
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
  if p_amount is null or p_amount = 0 then
    raise exception 'Số credit điều chỉnh không hợp lệ';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Thiếu lý do điều chỉnh';
  end if;

  select credits_balance into v_balance from public.profiles
    where id = p_user_id for update;
  if not found then
    raise exception 'Profile không tồn tại';
  end if;

  v_new_balance := v_balance + p_amount;
  if v_new_balance < 0 then
    raise exception 'Số dư không đủ (còn %, điều chỉnh %)', v_balance, p_amount;
  end if;

  update public.profiles
    set credits_balance = v_new_balance,
        updated_at = now()
    where id = p_user_id;

  insert into public.credit_transactions
    (user_id, delta, reason, balance_after)
    values (p_user_id, p_amount, p_reason, v_new_balance);

  return v_new_balance;
end;
$$;
