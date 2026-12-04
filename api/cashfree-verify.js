// POST /api/cashfree-verify { orderId } → after the customer comes back from
// Cashfree: checks with Cashfree and adds the money if it was paid (only once).
// Only the person who started the payment can ask about it.
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, supabaseConfigured } from './_supabase.js'
import { cashfreeConfigured, settleOrder } from './_cashfree.js'

const URL_ = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured() || !cashfreeConfigured()) throw httpError(503, 'not_configured')
  const uid = await userFromToken(bearer(req))
  const { orderId } = await readJson(req, 1024)
  if (!/^[A-Za-z0-9_-]{10,45}$/.test(String(orderId || ''))) throw httpError(400, 'invalid_request')
  const r = await fetch(`${URL_()}/rest/v1/cashfree_orders?select=user_id&order_id=eq.${encodeURIComponent(orderId)}&limit=1`,
    { headers: { apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}` } })
  if (!r.ok) throw new Error(`cashfree_orders lookup ${r.status}`)
  const rows = await r.json()
  if (!rows.length || rows[0].user_id !== uid) throw httpError(404, 'unknown_order')
  send(res, 200, await settleOrder(orderId))
})
