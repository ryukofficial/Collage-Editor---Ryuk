-- ─────────────────────────────────────────────────────────────────────────────
-- Ryuk export pricing by number of skins in the collage, for Ryuk Creates.
-- Run once in Supabase → SQL Editor (the project with the `wallets` table).
-- Safe to run again. Adds one table and one server-only function.
--
--   up to 200 skins ₹20, then ₹10 for every extra 100 skins (or part), at most ₹60
--   e.g. 150 → ₹20 · 300 → ₹30 · 500 → ₹50 · 1000 → ₹60
--
-- Exporting the SAME collage again within 30 minutes only costs the difference
-- (free if it didn't grow). A different collage is a new export.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.export_sessions (
  user_id      uuid primary key,
  collage      text not null default '',
  started_at   timestamptz not null default now(),
  skins        integer not null default 0,
  paid         integer not null default 0,
  last_req     text,
  last_charged integer not null default 0,
  updated_at   timestamptz not null default now()
);
alter table public.export_sessions enable row level security;
revoke all on public.export_sessions from public, anon, authenticated;

create or replace function public.export_price(p_skins integer)
returns integer language sql immutable as $$
  select case when p_skins <= 0 then 0
              when p_skins <= 200 then 20
              else least(60, 20 + 10 * ceil((p_skins - 200) / 100.0)::integer) end
$$;

do $setup$
declare
  w_owner   text;
  t_owner   text;
  has_after boolean;
  missing   text;
  body      text;
begin
  select column_name into w_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallets'
     and column_name in ('user_id', 'owner', 'uid', 'id') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','id'], column_name::text) limit 1;
  if w_owner is null then
    raise exception 'Export setup: could not find the user column in public.wallets. Nothing was created.';
  end if;
  select column_name into t_owner from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and column_name in ('user_id', 'owner', 'uid', 'wallet_user') and data_type = 'uuid'
   order by array_position(array['user_id','owner','uid','wallet_user'], column_name::text) limit 1;
  if t_owner is null then
    raise exception 'Export setup: could not find the user column in public.wallet_transactions. Nothing was created.';
  end if;
  select string_agg(column_name, ', ') into missing from information_schema.columns
   where table_schema = 'public' and table_name = 'wallet_transactions'
     and is_nullable = 'NO' and column_default is null and is_identity = 'NO'
     and column_name not in (t_owner, 'amount', 'kind', 'note', 'balance_after');
  if missing is not null then
    raise exception 'Export setup: wallet_transactions also needs: %. Nothing was created.', missing;
  end if;
  select exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'wallet_transactions'
                    and column_name = 'balance_after') into has_after;

  body := format($f$
    create or replace function public.svc_charge_export(p_user uuid, p_skins integer, p_collage text, p_req text)
    returns table (balance integer, charged integer, session_skins integer)
    language plpgsql security definer set search_path = public
    as $fn$
    #variable_conflict use_column
    declare
      s export_sessions%%rowtype;
      due integer;
      total integer;
      new_balance integer;
      recent integer;
    begin
      if p_skins is null or p_skins < 1 or p_skins > 5000 then raise exception 'invalid_request'; end if;
      if p_req is null or length(p_req) < 8 or length(p_req) > 64 then raise exception 'invalid_request'; end if;
      if p_collage is null or length(p_collage) < 8 or length(p_collage) > 64 then raise exception 'invalid_request'; end if;

      insert into export_sessions (user_id, started_at, skins, paid)
      values (p_user, now() - interval '1 day', 0, 0) on conflict (user_id) do nothing;
      select * into s from export_sessions where user_id = p_user for update;

      -- the same request again (a retry after a dropped connection): same answer, no new charge
      if s.last_req = p_req then
        return query select w.balance::integer, s.last_charged, s.skins from wallets w where w.%1$I = p_user;
        return;
      end if;

      -- a different collage, or more than 30 minutes later: a new export
      if s.collage is distinct from p_collage or s.started_at < now() - interval '30 minutes' then
        s.started_at := now(); s.skins := 0; s.paid := 0;
      end if;

      total := greatest(s.skins, p_skins);
      due := greatest(0, export_price(total) - s.paid);

      if due > 0 then
        select count(*) into recent from wallet_transactions
         where %2$I = p_user and note = 'Export for editing' and created_at > now() - interval '1 hour';
        if recent >= 30 then raise exception 'too_many_exports'; end if;

        update wallets set balance = balance - due where %1$I = p_user and balance >= due
        returning wallets.balance into new_balance;
        if new_balance is null then
          if exists (select 1 from wallets where %1$I = p_user) then raise exception 'insufficient_balance'; end if;
          raise exception 'not_logged_in';
        end if;
        insert into wallet_transactions (%2$I, amount, kind, note%3$s)
        values (p_user, -due, 'charge', 'Export for editing'%4$s);
      else
        select w.balance into new_balance from wallets w where w.%1$I = p_user;
        if new_balance is null then raise exception 'not_logged_in'; end if;
      end if;

      update export_sessions
         set collage = p_collage, started_at = s.started_at, skins = total, paid = s.paid + due,
             last_req = p_req, last_charged = due, updated_at = now()
       where user_id = p_user;
      return query select new_balance, due, total;
    end
    $fn$;
  $f$, w_owner, t_owner,
     case when has_after then ', balance_after' else '' end,
     case when has_after then ', new_balance' else '' end);
  execute body;

  revoke all on function public.svc_charge_export(uuid, integer, text, text) from public, anon, authenticated;
  grant execute on function public.svc_charge_export(uuid, integer, text, text) to service_role;
  raise notice 'Export pricing: ready (wallets.%, wallet_transactions.%).', w_owner, t_owner;
end
$setup$;
