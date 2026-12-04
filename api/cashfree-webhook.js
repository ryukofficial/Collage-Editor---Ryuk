// POST /api/cashfree-webhook ← Cashfree tells us a payment finished, even if
// the customer closed the page. The signature is checked, then the order is
// confirmed with Cashfree itself before any money is added (only once).
import { handler, readBody, send, httpError } from './_http.js'
import { supabaseConfigured } from './_supabase.js'
import { cashfreeConfigured, validSignature, settleOrder } from './_cashfree.js'

export const config = { api: { bodyParser: false } }

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured() || !cashfreeConfigured()) throw httpError(503, 'not_configured')
  const raw = await readBody(req, 64 * 1024)
  if (!validSignature(raw, req.headers['x-webhook-timestamp'], req.headers['x-webhook-signature'])) throw httpError(401, 'forbidden')
  let event
  try { event = JSON.parse(raw.toString('utf8')) } catch { throw httpError(400, 'bad_json') }
  const orderId = event?.data?.order?.order_id
  if (/^PAYMENT_SUCCESS/.test(String(event?.type || '')) && orderId) {
    try { await settleOrder(orderId) } catch (err) {
      if (err?.code !== 'unknown_order') throw err      // not one of ours: say OK so Cashfree stops retrying
    }
  }
  send(res, 200, { ok: true })
}, { checkOrigin: false })
