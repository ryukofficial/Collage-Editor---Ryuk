// POST /api/paytm — wallet top-ups by UPI to the owner's Paytm Business account.
// The payment is confirmed by the Paytm checker on the Ryuk relay server, which
// reads the Paytm for Business dashboard (the QR's order id comes back there as
// merchantTransId). Money is added only when ALL of these hold:
//   the order id matches exactly · the payment went to OUR Paytm MID ·
//   the amount equals the top-up · that Paytm payment hasn't paid another top-up.
//
//   { action: 'create', amount }   → { orderId, amount, link }        (logged-in user)
//   { action: 'check', orderId }   → { state: 'paid' | 'pending' | 'checker_down', balance? }
//   { action: 'status' }           → checker status                    (admin)
//   { action: 'login', cookie, ua }→ hands a fresh Paytm login to the checker (admin; never stored here)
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
async function check(o) {
  if (o.status === 'paid') return { state: 'paid' }
  let d
  try { d = await dash('find', { orderId: o.order_id }, 25_000) } catch { return { state: 'checker_down' } }
  if (d.state === 'logged_out') return { state: 'checker_down' }
  if (d.state !== 'ok') return { state: 'checker_down' }
  const f = d.found
  if (!f) return { state: 'pending' }
  if (String(f.orderId) !== o.order_id) return { state: 'pending' }
  if (String(f.mid || '') !== MID()) return { state: 'pending', note: 'paid to another Paytm account' }
  const paise = Number(f.paise)
  if (!Number.isInteger(paise) || paise <= 0 || !f.txnId) return { state: 'pending' }
  if (paise !== o.amount * 100) return { state: 'review', note: `paid ₹${paise / 100}, top-up was ₹${o.amount}` }
  try {
    const rows = await rpcService('svc_paytm_paid', { p_order: o.order_id, p_amount: paise / 100, p_payment: String(f.txnId) })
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
    try {
      const d = await dash('status', body.check ? { check: true } : {}, body.check ? 25_000 : 8_000)
      send(res, 200, { reachable: true, loggedIn: d.loggedIn === true, lastOkAt: d.lastOkAt || null, loggedOutAt: d.loggedOutAt || null, lastError: d.lastError ? String(d.lastError).slice(0, 200) : null })
    } catch (e) {
      // which key Vercel really has, without showing it: length, ends and a short fingerprint
      const k = DASH_KEY()
      const fp = `key in Vercel: ${k.length} chars, ${k.slice(0, 3)}…${k.slice(-3)}, sha ${crypto.createHash('sha256').update(k).digest('hex').slice(0, 8)}`
      send(res, 200, { reachable: false, loggedIn: false, lastError: `${String(e.message).slice(0, 160)} (${fp})` })
    }
    return
  }

  if (action === 'login') {
    const cookie = String(body.cookie || '').trim()
    if (cookie.length < 20 || cookie.length > 12_000) throw httpError(400, 'invalid_request')
    try {
      const d = await dash('login', { cookie, ua: String(body.ua || '').slice(0, 400) }, 60_000)
      send(res, 200, { ok: d.ok === true, message: String(d.message || '').slice(0, 300) })
    } catch (e) {
      send(res, 200, { ok: false, message: `Couldn't reach the checker: ${String(e.message).slice(0, 160)}` })
    }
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
