// POST /api/cashfree-verify { orderId } → after the customer comes back from
// Cashfree: checks with Cashfree and adds the money if it was paid (only once).
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, supabaseConfigured } from './_supabase.js'
import { cashfreeConfigured, settleOrder } from './_cashfree.js'

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured() || !cashfreeConfigured()) throw httpError(503, 'not_configured')
  await userFromToken(bearer(req))                       // logged-in people only
  const { orderId } = await readJson(req)
  send(res, 200, await settleOrder(orderId))
})
