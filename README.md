# Collage-Editor---Ryuk
## Cashfree (add money to the wallet automatically)

1. Supabase → SQL Editor: run `supabase/cashfree.sql` once (the project with the `wallets` table).
2. Vercel → Settings → Environment Variables:
   - `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` (from Cashfree → Developers → API Keys), type **Secret**
   - `CASHFREE_ENV` = `production` (or `sandbox` with test keys)
   - `VITE_CASHFREE` = `1` (shows the "Add money" Cashfree box)
3. Redeploy. Payments are confirmed by `/api/cashfree-webhook` (signature checked) and when the customer
   returns to the site; money is added once per order, for the amount Cashfree says was paid.
