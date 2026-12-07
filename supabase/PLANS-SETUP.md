# Plans — setup (once)

1. Supabase → SQL Editor → run `supabase/plans.sql`. It ends with "Plans: ready".
2. Deploy. "Plans" appears in the side menu and the wallet.

Prices are in `plans.sql` (`plan_price`) and, for display, in `src/lib/wallet.js` (`PLANS`). Change both together.
Admin → Users → a user → Plan: give a plan free, end it, or reset their 2 devices.
