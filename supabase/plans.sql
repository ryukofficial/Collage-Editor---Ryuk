-- ─────────────────────────────────────────────────────────────────────────────
-- Plans (Basic / Premium, weekly or monthly) for Ryuk Creates.
-- Run once in Supabase → SQL Editor (the project with the `wallets` table).
-- Safe to run again.
--
--   Basic    ₹299 / 7 days · ₹999 / 30 days   unlimited Auto Collage, 50% off exports
--   Premium  ₹599 / 7 days · ₹1499 / 30 days  everything unlimited
--   Free PNG export is always free, plan or not.
--
-- A plan is paid from the wallet. It works on up to 2 devices per account; a
-- third device pays as usual. A customer may free one device slot once a week;
-- the admin can reset devices any time. Prices live HERE (the server), never
-- in the page.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.wallet_plans (
  user_id    uuid primary key,
  plan       text not null check (plan in ('basic', 'premium')),
  ends_at    timestamptz not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.plan_devices (
  user_id    uuid not null,
  device_id  text not null check (device_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  label      text not null default '',
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (user_id, device_id)
);
create table if not exists public.plan_device_removals (
  user_id    uuid not null,
  removed_at timestamptz not null default now()
);
create table if not exists public.plan_refunds (
  key        text primary key,          -- one refund per export request, so a retry never pays twice
  user_id    uuid not null,
  amount     integer not null,
  created_at timestamptz not null default now()
);
alter table public.plan_refunds enable row level security;
revoke all on public.plan_refunds from public, anon, authenticated;
create index if not exists plan_device_removals_user on public.plan_device_removals (user_id, removed_at desc);
alter table public.wallet_plans enable row level security;
alter table public.plan_devices enable row level security;
alter table public.plan_device_removals enable row level security;
revoke all on public.wallet_plans, public.plan_devices, public.plan_device_removals from public, anon, authenticated;

create or replace function public.plan_price(p_plan text, p_period text)
returns integer language sql immutable as $$
  select case p_plan || ':' || p_period
    when 'basic:week'    then 299
    when 'basic:month'   then 999
    when 'premium:week'  then 599
    when 'premium:month' then 1499
  end
$$;
create or replace function public.plan_days(p_period text)
returns integer language sql immutable as $$
  select case p_period when 'week' then 7 when 'month' then 30 end
$$;

-- The plan that applies to this user ON THIS DEVICE (registers the device if a
-- slot is free). Returns null plan when there is no active plan or the device
-- isn't one of the two.
create or replace function public.svc_plan_for(p_user uuid, p_device text, p_label text default '')
returns table (plan text, ends_at timestamptz, device_ok boolean, devices integer)
language plpgsql security definer set search_path = public
as $fn$
#variable_conflict use_column
declare
  p wallet_plans%rowtype;
  n integer;
  ok boolean := false;
begin
  select * into p from wallet_plans where user_id = p_user and wallet_plans.ends_at > now();
  if p_device is null or p_device !~ '^[A-Za-z0-9_-]{16,64}$' then
    select count(*) into n from plan_devices where user_id = p_user;
    return query select p.plan, p.ends_at, false, n; return;
  end if;
  perform 1 from plan_devices where user_id = p_user and device_id = p_device;
  if found then
    update plan_devices set last_seen = now() where user_id = p_user and device_id = p_device;
    ok := true;
  elsif p.plan is not null then
    -- only devices that use a plan take a slot
    perform pg_advisory_xact_lock(hashtext('plan_devices:' || p_user::text));
    select count(*) into n from plan_devices where user_id = p_user;
    if n < 2 then
      insert into plan_devices (user_id, device_id, label) values (p_user, p_device, left(coalesce(p_label, ''), 80))
      on conflict do nothing;
      ok := true;
    end if;
  end if;
  select count(*) into n from plan_devices where user_id = p_user;
  return query select p.plan, p.ends_at, (ok and p.plan is not null), n;
end
$fn$;

-- Customer frees one of their device slots (once a week)
create or replace function public.svc_plan_remove_device(p_user uuid, p_device text)
returns integer language plpgsql security definer set search_path = public
as $fn$
declare n integer;
begin
  if exists (select 1 from plan_device_removals where user_id = p_user and removed_at > now() - interval '7 days') then
    raise exception 'device_change_limit';
  end if;
  delete from plan_devices where user_id = p_user and device_id = p_device;
  if not found then raise exception 'invalid_request'; end if;
  insert into plan_device_removals (user_id) values (p_user);
  select count(*) into n from plan_devices where user_id = p_user;
  return n;
end
$fn$;

-- Admin: clear all devices of a user
create or replace function public.svc_plan_reset_devices(p_user uuid)
returns void language sql security definer set search_path = public
as $$ delete from plan_devices where user_id = p_user $$;

do $setup$
declare
  w_owner   text;
  t_owner   text;
  kind_val  text := 'charge';
  kind_ok   boolean;
  has_after boolean;
  missing   text;
  body      text;
begin
  select column_name into w_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallets'
     and column_name in ('user_id', 'owner', 'uid', 'id') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','id'], column_name::text) limit 1;
  if w_owner is null then raise exception 'Plans setup: could not find the user column in public.wallets. Nothing was created.'; end if;

  select column_name into t_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and column_name in ('user_id', 'owner', 'uid', 'wallet_user') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','wallet_user'], column_name::text) limit 1;
  if t_owner is null then raise exception 'Plans setup: could not find the user column in public.wallet_transactions. Nothing was created.'; end if;

  select string_agg(column_name, ', ') into missing from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and is_nullable = 'NO' and column_default is null and is_identity = 'NO'
     and column_name not in (t_owner, 'amount', 'kind', 'note', 'balance_after');
  if missing is not null then raise exception 'Plans setup: wallet_transactions also needs: %. Nothing was created.', missing; end if;

  select exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'wallet_transactions'
                    and column_name = 'balance_after') into has_after;

  -- the 'kind' a refund may use (some setups only allow a fixed list)
  select bool_and(pg_get_constraintdef(c.oid) ilike '%refund%') into kind_ok
    from pg_constraint c
   where c.conrelid = 'public.wallet_transactions'::regclass and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%kind%';

  -- buy (or extend) a plan from the wallet
  body := format($f$
    create or replace function public.svc_buy_plan(p_user uuid, p_plan text, p_period text)
    returns table (balance integer, plan text, ends_at timestamptz)
    language plpgsql security definer set search_path = public
    as $b$
    #variable_conflict use_column
    declare
      price integer := plan_price(p_plan, p_period);
      days  integer := plan_days(p_period);
      cur   wallet_plans%%rowtype;
      start timestamptz;
      new_balance integer;
      new_end timestamptz;
    begin
      if price is null or days is null then raise exception 'invalid_request'; end if;
      update wallets set balance = balance - price where %1$I = p_user and balance >= price
      returning wallets.balance into new_balance;
      if new_balance is null then
        if exists (select 1 from wallets where %1$I = p_user) then raise exception 'insufficient_balance'; end if;
        raise exception 'not_logged_in';
      end if;
      select * into cur from wallet_plans where user_id = p_user for update;
      -- same plan still running: add the days on top; otherwise start now
      start := case when cur.plan = p_plan and cur.ends_at > now() then cur.ends_at else now() end;
      new_end := start + make_interval(days => days);
      insert into wallet_plans (user_id, plan, ends_at, updated_at) values (p_user, p_plan, new_end, now())
      on conflict (user_id) do update set plan = excluded.plan, ends_at = excluded.ends_at, updated_at = now();
      insert into wallet_transactions (%2$I, amount, kind, note%3$s)
      values (p_user, -price, 'charge',
              initcap(p_plan) || ' plan · ' || case p_period when 'week' then '1 week' else '1 month' end%4$s);
      return query select new_balance, p_plan, new_end;
    end
    $b$;
  $f$, w_owner, t_owner,
     case when has_after then ', balance_after' else '' end,
     case when has_after then ', new_balance' else '' end);
  execute body;

  -- give back part of a charge (Basic: half of an export)
  body := format($f$
    create or replace function public.svc_plan_refund(p_user uuid, p_amount integer, p_note text, p_key text)
    returns table (balance integer)
    language plpgsql security definer set search_path = public
    as $b$
    #variable_conflict use_column
    declare new_balance integer;
    begin
      if p_amount is null or p_amount < 1 or p_amount > 100 then raise exception 'invalid_request'; end if;
      if p_key is null or p_key !~ '^[A-Za-z0-9_:-]{8,80}$' then raise exception 'invalid_request'; end if;
      insert into plan_refunds (key, user_id, amount) values (p_key, p_user, p_amount) on conflict do nothing;
      if not found then
        return query select w.balance::integer from wallets w where w.%1$I = p_user; return;
      end if;
      update wallets set balance = balance + p_amount where %1$I = p_user
      returning wallets.balance into new_balance;
      if new_balance is null then raise exception 'not_logged_in'; end if;
      insert into wallet_transactions (%2$I, amount, kind, note%4$s)
      values (p_user, p_amount, %3$L, left(p_note, 80)%5$s);
      return query select new_balance;
    end
    $b$;
  $f$, w_owner, t_owner, case when kind_ok is false then 'admin' else 'refund' end,
     case when has_after then ', balance_after' else '' end,
     case when has_after then ', new_balance' else '' end);
  execute body;

  -- current balance (used when a plan makes something free)
  body := format($f$
    create or replace function public.svc_wallet_balance(p_user uuid)
    returns table (balance integer)
    language sql security definer set search_path = public
    as $b$ select w.balance::integer from wallets w where w.%1$I = p_user $b$;
  $f$, w_owner);
  execute body;

  -- admin: give a plan for free
  body := $g$
    create or replace function public.svc_grant_plan(p_user uuid, p_plan text, p_days integer)
    returns timestamptz language plpgsql security definer set search_path = public
    as $b$
    declare cur wallet_plans%rowtype; new_end timestamptz;
    begin
      if p_plan not in ('basic', 'premium') or p_days is null or p_days < 0 or p_days > 365 then raise exception 'invalid_request'; end if;
      if p_days = 0 then delete from wallet_plans where user_id = p_user; return null; end if;
      select * into cur from wallet_plans where user_id = p_user for update;
      new_end := (case when cur.plan = p_plan and cur.ends_at > now() then cur.ends_at else now() end) + make_interval(days => p_days);
      insert into wallet_plans (user_id, plan, ends_at, updated_at) values (p_user, p_plan, new_end, now())
      on conflict (user_id) do update set plan = excluded.plan, ends_at = excluded.ends_at, updated_at = now();
      return new_end;
    end
    $b$;
  $g$;
  execute body;

  revoke all on function public.svc_wallet_balance(uuid) from public, anon, authenticated;
  grant execute on function public.svc_wallet_balance(uuid) to service_role;
  revoke all on function public.svc_plan_for(uuid, text, text) from public, anon, authenticated;
  revoke all on function public.svc_plan_remove_device(uuid, text) from public, anon, authenticated;
  revoke all on function public.svc_plan_reset_devices(uuid) from public, anon, authenticated;
  revoke all on function public.svc_buy_plan(uuid, text, text) from public, anon, authenticated;
  revoke all on function public.svc_plan_refund(uuid, integer, text, text) from public, anon, authenticated;
  revoke all on function public.svc_grant_plan(uuid, text, integer) from public, anon, authenticated;
  grant execute on function public.svc_plan_for(uuid, text, text) to service_role;
  grant execute on function public.svc_plan_remove_device(uuid, text) to service_role;
  grant execute on function public.svc_plan_reset_devices(uuid) to service_role;
  grant execute on function public.svc_buy_plan(uuid, text, text) to service_role;
  grant execute on function public.svc_plan_refund(uuid, integer, text, text) to service_role;
  grant execute on function public.svc_grant_plan(uuid, text, integer) to service_role;

  raise notice 'Plans: ready (wallets.%, wallet_transactions.%).', w_owner, t_owner;
end
$setup$;
