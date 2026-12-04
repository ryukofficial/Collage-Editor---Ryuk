// Talks to Cashfree from the server. The secret key never leaves the server.
//   CASHFREE_APP_ID      Vercel → Environment Variables (Secret)
//   CASHFREE_SECRET_KEY  Vercel → Environment Variables (Secret)
//   CASHFREE_ENV         "production" (default) or "sandbox" for testing
import crypto from 'node:crypto'
import { httpError } from './_http.js'
import { rpcService } from './_supabase.js'

const APP_ID = () => process.env.CASHFREE_APP_ID || ''
const SECRET = () => process.env.CASHFREE_SECRET_KEY || ''
export const cashfreeMode = () => (process.env.CASHFREE_ENV === 'sandbox' ? 'sandbox' : 'production')
const BASE = () => (cashfreeMode() === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg')

export const cashfreeConfigured = () => !!(APP_ID() && SECRET())

export async function cashfree(path, { method = 'GET', body } = {}) {
  const r = await fetch(`${BASE()}${path}`, {
    method,
    headers: {
      'x-client-id': APP_ID(), 'x-client-secret': SECRET(), 'x-api-version': '2023-08-01',
      'Content-Type': 'application/json', Accept: 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = httpError(r.status === 404 ? 404 : 502, r.status === 404 ? 'unknown_order' : 'payment_failed')
    e.message = `cashfree ${method} ${path.split('/').slice(0, 3).join('/')} → ${r.status} ${String(data?.message || '').slice(0, 120)}`
    throw e
  }
  return data
}

// Webhook check: base64(HMAC-SHA256(secret, timestamp + raw body))
export function validSignature(raw, timestamp, signature) {
  if (!timestamp || !signature || !SECRET()) return false
  const want = crypto.createHmac('sha256', SECRET()).update(String(timestamp) + raw.toString('utf8')).digest()
  let got
  try { got = Buffer.from(String(signature), 'base64') } catch { return false }
  return got.length === want.length && crypto.timingSafeEqual(got, want)
}

// Asks Cashfree whether the order is paid; if so, adds the money (once).
// Never trusts the browser or the webhook body for the amount.
export async function settleOrder(orderId) {
  if (!/^[A-Za-z0-9_-]{10,45}$/.test(String(orderId || ''))) throw httpError(400, 'invalid_request')
  const order = await cashfree(`/orders/${encodeURIComponent(orderId)}`)
  if (order.order_status !== 'PAID') return { paid: false, status: order.order_status || 'ACTIVE' }
  let paymentId = ''
  try {
    const pays = await cashfree(`/orders/${encodeURIComponent(orderId)}/payments`)
    paymentId = String((pays || []).find(p => p.payment_status === 'SUCCESS')?.cf_payment_id || '')
  } catch { /* the payment id is only for your records */ }
  const rows = await rpcService('svc_cashfree_paid', { p_order: orderId, p_amount: order.order_amount, p_payment: paymentId })
  const row = Array.isArray(rows) ? rows[0] : rows
  return { paid: true, balance: row?.balance ?? null, credited: !!row?.credited }
}
