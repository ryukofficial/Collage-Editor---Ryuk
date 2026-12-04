// POST /api/cashfree-order { amount } → starts a Cashfree payment to add money
// to the wallet. Returns the session id the Cashfree checkout needs.
import crypto from 'node:crypto'
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcService, supabaseConfigured } from './_supabase.js'
import { cashfree, cashfreeConfigured, cashfreeMode } from './_cashfree.js'

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured() || !cashfreeConfigured()) throw httpError(503, 'not_configured')
  const uid = await userFromToken(bearer(req))
  const { amount } = await readJson(req)
  const n = Number(amount)
  if (!Number.isInteger(n) || n < 10 || n > 10000) throw httpError(400, 'invalid_request')

  const orderId = `rc_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`
  const rows = await rpcService('svc_cashfree_create', { p_user: uid, p_order: orderId, p_amount: n })
  const phone = String((Array.isArray(rows) ? rows[0] : rows)?.phone || '').replace(/\D/g, '').slice(-10)

  // a fixed address, never taken from request headers
  const site = (process.env.SITE_URL || 'https://www.ryukcreates.shop').replace(/\/+$/, '')
  const order = await cashfree('/orders', {
    method: 'POST',
    body: {
      order_id: orderId,
      order_amount: n,
      order_currency: 'INR',
      customer_details: { customer_id: `u_${uid.replace(/-/g, '')}`, customer_phone: /^[6-9]\d{9}$/.test(phone) ? phone : '9999999999' },
      order_meta: {
        return_url: `${site}/?cf_order=${orderId}`,
        notify_url: `${site}/api/cashfree-webhook`,
      },
      order_note: 'Ryuk Creates wallet top-up',
    },
  })
  if (!order?.payment_session_id) throw httpError(502, 'payment_failed')
  send(res, 200, { orderId, sessionId: order.payment_session_id, mode: cashfreeMode() })
})
