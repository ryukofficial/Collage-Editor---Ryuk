# Paytm UPI top-ups — setup (once)

Customers pay a UPI QR with the exact amount; the Paytm checker on the Ryuk relay server confirms it from the
Paytm for Business dashboard and the wallet is credited automatically.

1. **Relay:** the store needs a key on the shared relay (`sudo /opt/ptmdash/add-store.sh creates`). No Paytm login is needed: the relay asks Paytm's keyless order-status for us.
2. **Supabase → SQL Editor:** run `supabase/paytm.sql` once.
3. **Vercel → Settings → Environment Variables (Production):**
   - `PAYTM_DASH_URL` = `https://relay.ryukgames.com/ptmdash/`
   - `PAYTM_DASH_KEY` = the key from step 1
   - `PAYTM_MID` = your Paytm Business MID
   - `PAYTM_UPI_ID` = your Paytm Business UPI ID (the `paytmqr…` one Ryuk Games uses)
   - `PAYTM_PAYEE_NAME` = name shown in the UPI app (optional)
   - `VITE_PAYTM` = `1`
   Then redeploy.
4. Nothing else: payments confirm automatically.


Money is added only when the order id matches exactly, the payment went to `PAYTM_MID`, the amount is exact, and
that Paytm transaction hasn't paid another top-up. A different amount is held for you (Admin → Recent top-ups).
