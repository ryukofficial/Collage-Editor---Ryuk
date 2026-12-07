-- ─────────────────────────────────────────────────────────────────────────────
-- Paytm UPI wallet top-ups for Ryuk Creates (confirmed by the Paytm checker on the relay).
-- Run once in Supabase → SQL Editor (the project with the `wallets` table).
-- Safe to run again. It adds one table and two server-only functions; it does
-- not change your existing tables.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.paytm_orders (
  order_id      text primary key,
  user_id       uuid not null,
  amount        integer not null check (amount between 1 and 100000),
  status        text not null default 'created' check (status in ('created', 'paid')),
  txn_id        text unique,                 -- one Paytm payment pays one top-up only
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);
create index if not exists paytm_orders_user_created on public.paytm_orders (user_id, created_at desc);
-- nobody but the server may read or write it
alter table public.paytm_orders enable row level security;
revoke all on public.paytm_orders from public, anon, authenticated;

do $setup$
declare
  w_owner   text;
  t_owner   text;
  kind_val  text := 'topup';
  kind_ok   boolean;
  has_after boolean;
  missing   text;
  body      text;
begin
  select column_name into w_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallets'
     and column_name in ('user_id', 'owner', 'uid', 'id') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','id'], column_name::text) limit 1;
  if w_owner is null then
    raise exception 'Paytm setup: could not find the user column in public.wallets. Nothing was created.';
  end if;

  select column_name into t_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and column_name in ('user_id', 'owner', 'uid', 'wallet_user') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','wallet_user'], column_name::text) limit 1;
  if t_owner is null then
    raise exception 'Paytm setup: could not find the user column in public.wallet_transactions. Nothing was created.';
  end if;

  select string_agg(column_name, ', ') into missing from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and is_nullable = 'NO' and column_default is null and is_identity = 'NO'
     and column_name not in (t_owner, 'amount', 'kind', 'note', 'balance_after');
  if missing is not null then
    raise exception 'Paytm setup: wallet_transactions also needs: %. Nothing was created.', missing;
  end if;

  select exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'wallet_transactions'
                    and column_name = 'balance_after') into has_after;

  -- if "kind" only allows certain words and 'topup' isn't one, use 'admin'
  select bool_and(pg_get_constraintdef(c.oid) ilike '%topup%') into kind_ok
    from pg_constraint c
   where c.conrelid = 'public.wallet_transactions'::regclass and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%kind%';
  if kind_ok is false then kind_val := 'admin'; end if;

  -- 1. a new payment: remembers who it is for and how much
  body := format($f$
    create or replace function public.svc_paytm_create(p_user uuid, p_order text, p_amount integer)
    returns table (phone text)
    language plpgsql security definer set search_path = public
    as $fn$
    #variable_conflict use_column
    declare
      w_phone text;
      recent integer;
    begin
      if p_amount is null or p_amount < 10 or p_amount > 10000 then raise exception 'invalid_request'; end if;
      if p_order !~ '^RC[A-Z2-9]{14}$' then raise exception 'invalid_request'; end if;
      select wallets.phone into w_phone from wallets where %1$I = p_user;
      if not found then raise exception 'not_logged_in'; end if;
      select count(*) into recent from paytm_orders
       where user_id = p_user and created_at > now() - interval '1 hour';
      if recent >= 15 then raise exception 'too_many_orders'; end if;
      insert into paytm_orders (order_id, user_id, amount) values (p_order, p_user, p_amount);
      return query select w_phone::text;
    end
    $fn$;
  $f$, w_owner);
  execute body;

  -- 2. the Paytm checker confirmed the payment: add the money, only once per order
  body := format($f$
    create or replace function public.svc_paytm_paid(p_order text, p_amount numeric, p_payment text)
    returns table (balance integer, credited boolean)
    language plpgsql security definer set search_path = public
    as $fn$
    #variable_conflict use_column
    declare
      o paytm_orders%%rowtype;
      new_balance integer;
    begin
      select * into o from paytm_orders where order_id = p_order for update;
      if not found then raise exception 'unknown_order'; end if;
      if o.status = 'paid' then
        return query select w.balance::integer, false from wallets w where w.%1$I = o.user_id;
        return;
      end if;
      if p_amount is null or p_amount <> o.amount then raise exception 'amount_mismatch'; end if;

      update wallets set balance = balance + o.amount where %1$I = o.user_id
      returning wallets.balance into new_balance;
      if new_balance is null then raise exception 'not_logged_in'; end if;

      insert into wallet_transactions (%2$I, amount, kind, note%4$s)
      values (o.user_id, o.amount, %3$L, 'Paytm UPI top-up'%5$s);

      update paytm_orders set status = 'paid', paid_at = now(), txn_id = left(p_payment, 64)
       where order_id = p_order;
      return query select new_balance, true;
    end
    $fn$;
  $f$, w_owner, t_owner, kind_val,
     case when has_after then ', balance_after' else '' end,
     case when has_after then ', new_balance' else '' end);
  execute body;

  revoke all on function public.svc_paytm_create(uuid, text, integer) from public, anon, authenticated;
  revoke all on function public.svc_paytm_paid(text, numeric, text) from public, anon, authenticated;
  grant execute on function public.svc_paytm_create(uuid, text, integer) to service_role;
  grant execute on function public.svc_paytm_paid(text, numeric, text) to service_role;

  raise notice 'Paytm: ready (wallets.%, wallet_transactions.%, kind=%).', w_owner, t_owner, kind_val;
end
$setup$;
