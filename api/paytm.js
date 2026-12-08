// POST /api/paytm — wallet top-ups by UPI to the owner's Paytm Business account.
// The payment is confirmed by Paytm's keyless order-status lookup, made for us by
// the Ryuk relay server (Paytm blocks cloud servers, not the relay). Money is added only when ALL of these hold:
//   the order id matches exactly · the payment went to OUR Paytm MID ·
//   the amount equals the top-up · that Paytm payment hasn't paid another top-up.
//
//   { action: 'create', amount }   → { orderId, amount, link }        (logged-in user)
//   { action: 'check', orderId }   → { state: 'paid' | 'pending' | 'checker_down', balance? }
//   { action: 'status' }           → is the relay answering for this store (admin)
//   { action: 'recent' }           → last top-ups                      (admin)
//   { action: 'check', orderId }   from an admin may check anyone's top-up
import crypto from 'node:crypto'
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcService, rpcAsUser, supabaseConfigured } from './_supabase.js'

const DASH_URL = () => (process.env.PAYTM_DASH_URL || '').replace(/\/?$/, '/')
const DASH_KEY = () => (process.env.PAYTM_DASH_KEY || '').replace(/\s+/g, '')
const MID = () => (process.env.PAYTM_MID || '').trim()
const UPI = () => (process.env.PAYTM_UPI_ID || '').trim()
const PAYEE = () => process.env.PAYTM_PAYEE_NAME || 'Ryuk Creates'
const configured = () => !!(DASH_URL() !== '/' && DASH_KEY() && MID() && /^[\w.-]+@[\w.-]+$/.test(UPI()))

const SB = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const ORDER = /^RC[A-Z2-9]{14}$/
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newOrderId = () => 'RC' + Array.from(crypto.randomBytes(14), b => ALPHA[b % ALPHA.length]).join('')

async function dash(path, body, timeoutMs) {
  const headers = { 'Content-Type': 'application/json', 'X-Dash-Key': DASH_KEY() }
  if (process.env.PAYTM_RELAY_KEY) headers['X-Relay-Key'] = process.env.PAYTM_RELAY_KEY
  const r = await fetch(DASH_URL() + path, { method: 'POST', headers, body: JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) })
  const text = await r.text().catch(() => '')
  let d = null
  try { d = JSON.parse(text) } catch { /* not JSON */ }
  if (!r.ok || !d) {
    // the checker itself answers {"error":"forbidden"} for an unknown key; nginx answers with a web page
    const who = d?.error === 'forbidden' ? ' — the checker does not know this PAYTM_DASH_KEY'
      : r.status === 403 ? ' — blocked before the checker (relay key / nginx); set PAYTM_RELAY_KEY to the relay key Ryuk Games uses'
      : ''
    throw new Error(`checker answered HTTP ${r.status}${who}`)
  }
  return d
}

async function order(orderId) {
  const r = await fetch(`${SB()}/rest/v1/paytm_orders?select=*&order_id=eq.${orderId}&limit=1`, { headers: { apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}` } })
  if (!r.ok) throw httpError(502, 'server_error')
  return (await r.json())[0] || null
}

async function isAdmin(token) {
  try { return !!(await rpcAsUser(token, 'is_wallet_admin', {})) } catch { return false }
}

// Ask the checker about one top-up and add the money if every rule holds
// Ask Paytm (through the relay, keyless order-status) about one top-up and add the money
// only if Paytm says TXN_SUCCESS for OUR MID and THIS exact order id, for the exact amount.
// The order id Paytm knows is the one in the QR's UPI "tr" field: our RC… id.
async function orderStatus(orderId) {
  try {
    const d = await dash('order', { mid: MID(), orderId }, 25_000)
    if (d.state === 'ok' && d.paytm && typeof d.paytm === 'object') {
      const p = {}
      for (const [k, v] of Object.entries(d.paytm)) p[k] = String(v ?? '')
      return { state: 'ok', paytm: p }
    }
    return { state: 'error', message: String(d.message ?? 'unexpected answer').slice(0, 200) }
  } catch (e) {
    return { state: 'error', message: String(e.message).slice(0, 200) }
  }
}

async function check(o) {
  if (o.status === 'paid') return { state: 'paid' }
  const r = await orderStatus(o.order_id)
  if (r.state !== 'ok') return { state: 'checker_down', note: r.message }
  const p = r.paytm
  if (p.STATUS !== 'TXN_SUCCESS') {
    // 334 = Paytm hasn't seen this order yet; anything else failed is still "not paid" for the customer
    return p.STATUS === 'TXN_FAILURE' && p.RESPCODE !== '334' ? { state: 'pending', note: `Paytm: ${p.RESPMSG || 'failed'}` } : { state: 'pending' }
  }
  if (p.ORDERID !== o.order_id) return { state: 'pending', note: 'order id mismatch in Paytm reply' }
  if (p.MID !== MID()) return { state: 'pending', note: 'MID mismatch in Paytm reply' }
  if (!p.TXNID) return { state: 'pending' }
  const paise = Math.round(Number(p.TXNAMOUNT) * 100)
  if (!Number.isInteger(paise) || paise <= 0) return { state: 'pending' }
  if (paise !== o.amount * 100) return { state: 'review', note: `paid ₹${paise / 100}, top-up was ₹${o.amount}` }
  try {
    // svc_paytm_paid checks the amount again and that this Paytm txn hasn't paid another top-up
    const rows = await rpcService('svc_paytm_paid', { p_order: o.order_id, p_amount: paise / 100, p_payment: p.TXNID })
    const row = Array.isArray(rows) ? rows[0] : rows
    return { state: 'paid', balance: row?.balance ?? null }
  } catch {
    return { state: 'review', note: 'could not be added (that Paytm payment may already have paid another top-up)' }
  }
}

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured() || !configured()) throw httpError(503, 'not_configured')
  const token = bearer(req)
  const uid = await userFromToken(token)
  const body = await readJson(req, 16 * 1024)
  const action = String(body.action || '')

  if (action === 'create') {
    const n = Number(body.amount)
    if (!Number.isInteger(n) || n < 10 || n > 10000) throw httpError(400, 'invalid_request')
    const orderId = newOrderId()
    await rpcService('svc_paytm_create', { p_user: uid, p_order: orderId, p_amount: n })
    const p = new URLSearchParams({ pa: UPI(), pn: PAYEE(), am: n.toFixed(2), cu: 'INR', tr: orderId, tn: `Ryuk Creates ${orderId}` })
    send(res, 200, { orderId, amount: n, link: `upi://pay?${p.toString().replace(/\+/g, '%20')}` })
    return
  }

  if (action === 'check') {
    const id = String(body.orderId || '')
    if (!ORDER.test(id)) throw httpError(400, 'invalid_request')
    const o = await order(id)
    if (!o) throw httpError(404, 'unknown_order')
    if (o.user_id !== uid && !(await isAdmin(token))) throw httpError(404, 'unknown_order')
    const r = await check(o)
    // customers never see why a payment is held, only that it is being checked
    send(res, 200, o.user_id === uid ? { state: r.state === 'review' ? 'pending' : r.state, balance: r.balance ?? null } : r)
    return
  }

  // ── admin ─────────────────────────────────────────────────────────────────
  if (!(await isAdmin(token))) throw httpError(403, 'not_admin')

  if (action === 'status') {
    // no login any more: just check that the relay answers for this store
    const r = await orderStatus('RCZZZZZZZZZZZZZZ')
    send(res, 200, { reachable: r.state === 'ok', loggedIn: r.state === 'ok', keyless: true, lastError: r.state === 'ok' ? null : r.message })
    return
  }

  if (action === 'login') {
    send(res, 200, { ok: true, message: 'No Paytm login is needed any more — payments are confirmed automatically.' })
    return
  }

  if (action === 'recent') {
    const r = await fetch(`${SB()}/rest/v1/paytm_orders?select=order_id,user_id,amount,status,txn_id,created_at,paid_at&order=created_at.desc&limit=40`, { headers: { apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}` } })
    if (!r.ok) throw httpError(502, 'server_error')
    send(res, 200, { orders: await r.json() })
    return
  }

  throw httpError(400, 'invalid_request')
})
