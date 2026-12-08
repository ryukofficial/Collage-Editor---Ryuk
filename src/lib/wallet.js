// ─────────────────────────────────────────────────────────────────────────────
// Wallet — phone + password accounts, ₹ balance. Customers pay you by UPI and
// message you on WhatsApp; you add the money from the admin panel.
//
// The browser only ever gets PUBLIC settings (Vercel → Settings → Environment
// Variables):
//   VITE_SUPABASE_URL        https://xxxx.supabase.co
//   VITE_SUPABASE_ANON_KEY   the "anon public" key (safe to be public)
//   VITE_UPI_ID              your UPI ID, e.g. ryuk@okaxis
//   VITE_UPI_NAME            the name shown in UPI apps, e.g. Ryuk Creates
//   VITE_WHATSAPP_NUMBER     your WhatsApp number with country code, e.g. 918453899194
// Everything secret (Supabase service key, GitHub token) lives
// only on the server, in the /api functions. Money only changes on the server.
//
// Until the two settings above exist, the wallet is switched off and Auto
// Collage stays free (and reads screenshots on the device), so nothing breaks.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY  = import.meta.env.VITE_SUPABASE_ANON_KEY
export const AUTO_COLLAGE_PRICE = 10            // shown in the app; the real price is in the database
export const walletEnabled = !!(URL_ && KEY)
export const UPI_ID = import.meta.env.VITE_UPI_ID || ''
export const UPI_NAME = import.meta.env.VITE_UPI_NAME || 'Ryuk Creates'
export const WHATSAPP_NUMBER = String(import.meta.env.VITE_WHATSAPP_NUMBER || '918453899194').replace(/\D/g, '')

// Opens Google Pay / PhonePe / Paytm with the payment filled in (amount optional).
export function upiLink(amount) {
  const p = new URLSearchParams({ pa: UPI_ID, pn: UPI_NAME, cu: 'INR', tn: 'Ryuk Creates wallet' })
  if (amount > 0) p.set('am', String(amount))
  return `upi://pay?${p.toString()}`
}
export const whatsappLink = text => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`

// Phone numbers become a private login name; no email or SMS is ever sent.
const EMAIL_DOMAIN = 'phone.ryukcreates.app'
export const cleanPhone = p => String(p || '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '')
export const validPhone = p => /^[6-9]\d{9}$/.test(cleanPhone(p))
const phoneToEmail = p => `${cleanPhone(p)}@${EMAIL_DOMAIN}`

// supabase-js is only downloaded when the wallet is actually used
let _client = null
async function client() {
  if (!walletEnabled) throw new Error('The wallet is not set up yet.')
  if (!_client) {
    const { createClient } = await import('@supabase/supabase-js')
    _client = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true } })
    _client.auth.onAuthStateChange((_event, session) => {
      setState({ user: session?.user || null })
      // (Supabase asks not to call it again from inside this callback, hence the timeout)
      if (session?.user) setTimeout(() => { refreshWallet().catch(() => {}); refreshPlan().catch(() => {}) }, 0)
      else { setState({ balance: null, phone: '', admin: false }); setPlan({ loaded: true, plan: null, endsAt: null, deviceOk: false, devices: [] }) }
    })
  }
  return _client
}

// ── Shared state (every component using useWallet() sees the same values) ────
let state = { ready: !walletEnabled, user: null, phone: '', balance: null, admin: false }
const listeners = new Set()
function setState(patch) {
  state = { ...state, ...patch }
  listeners.forEach(fn => fn(state))
}
export const walletState = () => state

export function useWallet() {
  const [s, set] = useState(state)
  useEffect(() => {
    listeners.add(set)
    set(state)
    if (walletEnabled && !state.ready) initWallet()
    return () => { listeners.delete(set) }
  }, [])
  return s
}

let _init = null
function initWallet() {
  if (!_init) {
    _init = (async () => {
      try {
        const sb = await client()
        const { data } = await sb.auth.getSession()
        setState({ user: data.session?.user || null })
        if (data.session?.user) await refreshWallet()
      } catch (err) {
        console.warn('[wallet] could not start', err?.message)
      } finally {
        setState({ ready: true })
      }
    })()
  }
  return _init
}

export async function refreshWallet() {
  const sb = await client()
  const [{ data: w }, { data: admin }] = await Promise.all([
    sb.from('wallets').select('phone, balance').maybeSingle(),
    sb.rpc('is_wallet_admin'),
  ])
  setState({ phone: w?.phone || '', balance: w ? w.balance : null, admin: !!admin })
  return w
}

// ── Friendly error messages ──────────────────────────────────────────────────
const MESSAGES = {
  not_logged_in:        'Please log in first.',
  insufficient_balance: 'Not enough balance in your wallet. Add money to continue.',
  too_many_scans:       'Too many scans in the last hour. Please try again later.',
  invalid_request:      'Something in the request was not valid. Please try again.',
  scan_closed:          'This scan has ended. Please start a new scan.',
  scan_used_up:         'This scan has no screenshots left.',
  unknown_scan:         'This scan could not be found. Please start a new scan.',
  too_large:            'That screenshot is too large.',
  bad_image:            'That file is not a screenshot we can read (use PNG or JPG).',
  busy:                 'The server is busy. Please try again in a moment.',
  scan_busy:            'Your screenshots are still being read. Please wait a moment.',
  scan_refunded:        'That scan was refunded, so a re-scan counts as a new scan.',
  too_many_retries:     'No free re-scans left for this scan.',
  not_admin:            'Only the admin can do this.',
  too_many_cleared:     'Publish stopped: it would have removed most skin tiers.',
  not_configured:       'This feature is not switched on yet.',
  no_such_user:         'No account with that phone number.',
  server_error:         'Something went wrong on the server. Please try again.',
  too_many_exports:     'Too many exports in the last hour. Please try again later.',
  export_closed:        'This export has ended. Please export again.',
  export_used_up:       'This export is already complete.',
  unknown_export:       'This export could not be found. Please export again.',
  too_many_orders:      'Too many payments started in the last hour. Please try again later.',
  unknown_order:        'That payment could not be found.',
  amount_mismatch:      'The amount paid does not match. Contact us on WhatsApp.',
  payment_failed:       'The payment could not be started. Please try again.',
  device_change_limit:  'You can change a device once a week. Try again later or contact us.',
}
export function walletError(err) {
  const msg = `${err?.code || ''} ${err?.message || (typeof err === 'string' ? err : '')}`
  for (const [code, text] of Object.entries(MESSAGES)) if (new RegExp(`\\b${code}\\b`).test(msg)) return text
  if (/invalid login credentials/i.test(msg)) return 'Wrong phone number or password.'
  if (/already registered|already been registered|user already exists/i.test(msg)) return 'This phone number already has an account. Log in instead.'
  if (/password should be at least|weak password/i.test(msg)) return 'Password must be at least 6 characters.'
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Could not reach the server. Check your internet and try again.'
  if (/rate limit|too many requests/i.test(msg)) return 'Too many attempts. Please wait a few minutes and try again.'
  return 'Something went wrong. Please try again.'
}

// ── Accounts ─────────────────────────────────────────────────────────────────
export const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40)
export const validName = n => cleanName(n).length >= 2

export async function signUp(phone, password, name) {
  if (!validName(name)) throw new Error('Enter your name.')
  if (!validPhone(phone)) throw new Error('Enter a valid 10-digit mobile number.')
  const sb = await client()
  const { data, error } = await sb.auth.signUp({
    email: phoneToEmail(phone), password,
    options: { data: { phone: cleanPhone(phone), name: cleanName(name) } },
  })
  if (error) throw error
  if (!data.session) {
    throw new Error('Your account was created. Please try logging in again in a minute.')
  }
  await refreshWallet()
}

export async function logIn(phone, password) {
  if (!validPhone(phone)) throw new Error('Enter a valid 10-digit mobile number.')
  const sb = await client()
  const { error } = await sb.auth.signInWithPassword({ email: phoneToEmail(phone), password })
  if (error) throw error
  await refreshWallet()
}

export async function logOut() {
  const sb = await client()
  await sb.auth.signOut()
  try { sessionStorage.removeItem('admin-opened') } catch { /* ignore */ }
  setState({ user: null, phone: '', balance: null, admin: false })
}

async function accessToken() {
  const sb = await client()
  const { data } = await sb.auth.getSession()
  const token = data.session?.access_token
  if (!token) { const e = new Error('not_logged_in'); e.code = 'not_logged_in'; throw e }
  return token
}

// Calls one of our own /api functions as the logged-in person.
async function api(path, { json, body, headers = {}, signal } = {}) {
  const token = await accessToken()
  const r = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json ? JSON.stringify(json) : body,
    signal,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new Error(data?.error || `http_${r.status}`)
    e.code = data?.error || (r.status === 413 ? 'too_large' : 'server_error')
    throw e
  }
  return data
}

// ── Money ────────────────────────────────────────────────────────────────────
export async function walletHistory() {
  const sb = await client()
  const { data, error } = await sb.from('wallet_transactions')
    .select('id, amount, kind, note, created_at, balance_after').order('created_at', { ascending: false }).limit(30)
  if (error) throw error
  return data || []
}

// ── Paying for Auto Collage (₹10) and Ryuk exports ─────────────────────
// The work happens on the phone; the server is only asked to take the money,
// once, when the result is ready. On a dropped connection we check the wallet
// history before trying again, so nobody is ever charged twice.
async function latestCharge(note) {
  try {
    const list = await walletHistory()
    return list.find(t => t.kind === 'charge' && (!note || t.note === note)) || null
  } catch { return null }
}
async function chargeOnce(path, json, note) {
  const before = await latestCharge(note)
  for (let attempt = 0; ; attempt++) {
    try {
      const out = await api(path, { json })
      if (out.balance != null) setState({ balance: out.balance })
      return out
    } catch (err) {
      // a real answer from the server (e.g. not enough balance): stop here
      if (err?.code && err.code !== 'server_error' && !/failed to fetch|network|load failed|abort/i.test(err.message)) throw err
      // the request may have gone through: look before asking again
      const now = await latestCharge(note)
      if (now && now.id !== before?.id) { await refreshWallet().catch(() => {}); return { balance: now.balance_after ?? state.balance } }
      if (attempt >= 3) throw err
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)))
    }
  }
}

export const PRO_EXPORT_PRICE = 20          // the lowest Ryuk export price (see exportPrice)
// Auto Collage price for a number of skins (the server works out the real
// charge; rescans within 30 minutes only pay the difference)
export const autoCollagePrice = n => (n <= 0 ? 0 : n <= 200 ? 10 : Math.min(40, 10 + 5 * Math.ceil((n - 200) / 100)))
const newReq = () => (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '')
export const chargeAutoCollage = found => chargeOnce('scan-charge', { found, req: newReq(), device: deviceId() }, 'Auto Collage')
// Ryuk export price for a collage of n skins (the server works out the real
// charge; the same collage again within 30 minutes only pays the difference)
export const exportPrice = n => (n <= 0 ? 0 : n <= 200 ? 20 : Math.min(60, 20 + 10 * Math.ceil((n - 200) / 100)))
export const chargeProExport = (skins, collage) => chargeOnce('pro-export-charge', { skins, collage, req: newReq(), device: deviceId() }, 'Export for editing')

// ── Paid Ryuk Profile HD export (₹10) ────────────────────────────────────────
export const PROFILE_EXPORT_PRICE = 10          // shown in the app; the real price is in the database
export const chargeProfileExport = () => chargeOnce('profile-export', { req: newReq(), device: deviceId() }, null)

// ── Add money with Cashfree (UPI, cards, net banking) ───────────────────────
// Switched on by VITE_CASHFREE=1 in Vercel once the server keys are set.
// The money is added by the server only after Cashfree confirms the payment.
export const cashfreeEnabled = walletEnabled && /^(1|on|true|yes)$/i.test(String(import.meta.env.VITE_CASHFREE || ''))
export const CASHFREE_MIN = 10, CASHFREE_MAX = 10000
let _sdk = null
function cashfreeSdk() {
  if (!_sdk) {
    _sdk = new Promise((resolve, reject) => {
      if (window.Cashfree) return resolve(window.Cashfree)
      const s = document.createElement('script')
      s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js'
      s.async = true
      s.onload = () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error('payment_failed')))
      s.onerror = () => { _sdk = null; reject(new Error('Could not load the payment page. Check your internet and try again.')) }
      document.head.appendChild(s)
    })
  }
  return _sdk
}
export async function startCashfreeTopUp(amount) {
  const n = Math.round(Number(amount))
  if (!Number.isInteger(n) || n < CASHFREE_MIN || n > CASHFREE_MAX) throw new Error(`Enter an amount from ₹${CASHFREE_MIN} to ₹${CASHFREE_MAX}.`)
  const [order, Cashfree] = await Promise.all([api('cashfree-order', { json: { amount: n } }), cashfreeSdk()])
  try { sessionStorage.setItem('cf_order', order.orderId) } catch { /* only a backup */ }
  const cf = Cashfree({ mode: order.mode === 'sandbox' ? 'sandbox' : 'production' })
  await cf.checkout({ paymentSessionId: order.sessionId, redirectTarget: '_self' })
}
// After coming back from Cashfree (…/?cf_order=…). Asks the server a few times,
// because the bank can take a moment to confirm.
export async function finishCashfreeReturn(orderId) {
  for (let i = 0; i < 5; i++) {
    const out = await api('cashfree-verify', { json: { orderId } })
    if (out.paid) { await refreshWallet().catch(() => {}); return out }
    if (/^(EXPIRED|TERMINATED|TERMINATION_REQUESTED)$/.test(out.status)) return out
    await new Promise(r => setTimeout(r, 2500))
  }
  return { paid: false, status: 'PENDING' }
}

// ── Admin ────────────────────────────────────────────────────────────────────
async function rpc(fn, args) {
  const sb = await client()
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw error
  return data
}
export async function adminAdjustBalance(phone, amount, note) {
  const bal = await rpc('admin_adjust_balance', { p_phone: cleanPhone(phone), p_amount: Math.round(Number(amount)), p_note: note || null })
  if (cleanPhone(phone) === state.phone) setState({ balance: bal })
  return bal
}
export const adminFindWallet = async phone => ((await rpc('admin_find_wallet', { p_phone: cleanPhone(phone) })) || [])[0] || null
export const adminRecentAdjustments = async () => (await rpc('admin_recent_adjustments', {})) || []
export const adminUsers = () => api('admin-users', { json: {} })
export const adminUser = id => api('admin-users', { json: { id } })

// For accounts made before names were asked for
export async function setMyName(name) {
  if (!validName(name)) throw new Error('Enter your name.')
  const sb = await client()
  const { data, error } = await sb.auth.updateUser({ data: { name: cleanName(name) } })
  if (error) throw error
  setState({ user: data.user })
}

// ── Add money by UPI to the Paytm Business account (confirmed automatically) ─
// Switched on by VITE_PAYTM=1 in Vercel once the checker key is set (see supabase/paytm.sql).
export const paytmEnabled = walletEnabled && /^(1|on|true|yes)$/i.test(String(import.meta.env.VITE_PAYTM || ''))
export const PAYTM_MIN = 10
export const PAYTM_MAX = 10000
export const paytmCreate = amount => api('paytm', { json: { action: 'create', amount } })
export const paytmCheck = orderId => api('paytm', { json: { action: 'check', orderId } })
export const paytmAdmin = (action, extra = {}) => api('paytm', { json: { action, ...extra } })

// ── Plans: Basic / Premium, weekly or monthly, on up to 2 devices ───────────
// Prices shown here; the server (supabase/plans.sql) decides what is charged.
export const PLANS = {
  basic:   { name: 'Basic',   week: 199, month: 700,  perks: ['Unlimited Auto Collage', '50% off Ryuk exports', '50% off Ryuk Profile HD', 'Free PNG export', 'Use on 2 devices'] },
  premium: { name: 'Premium', week: 299, month: 999,  perks: ['Unlimited Auto Collage', 'Unlimited Ryuk exports', 'Unlimited Ryuk Profile HD', 'Free PNG export', 'Use on 2 devices'] },
}
// a random id for this browser, kept on the phone; the server allows 2 per plan
export function deviceId() {
  try {
    let id = localStorage.getItem('rc-device')
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(id || '')) {
      id = (crypto.randomUUID?.() || `${Date.now()}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9]/g, '')
      localStorage.setItem('rc-device', id)
    }
    return id
  } catch { return '' }
}
let planState = { loaded: false, plan: null, endsAt: null, deviceOk: false, devices: [], canRemove: false }
const planListeners = new Set()
const setPlan = patch => { planState = { ...planState, ...patch }; planListeners.forEach(f => f(planState)) }
export async function refreshPlan() {
  if (!state.user) { setPlan({ loaded: true, plan: null, endsAt: null, deviceOk: false, devices: [] }); return planState }
  try {
    const d = await api('plans', { json: { action: 'status', device: deviceId() } })
    setPlan({ loaded: true, plan: d.plan, endsAt: d.endsAt, deviceOk: !!d.deviceOk, devices: d.devices || [], canRemove: !!d.canRemove })
  } catch { setPlan({ loaded: true }) }
  return planState
}
export async function buyPlan(plan, period) {
  const d = await api('plans', { json: { action: 'buy', plan, period, device: deviceId() } })
  if (d.balance != null) setState({ balance: d.balance })
  await refreshPlan()
  return d
}
export const removePlanDevice = id => api('plans', { json: { action: 'remove', deviceId: id, device: deviceId() } }).then(refreshPlan)
export const adminPlan = (action, extra) => api('plans', { json: { action, ...extra } })
// the plan that works on THIS device right now ('basic' | 'premium' | null)
export const activePlan = p => (p.plan && p.deviceOk && Date.parse(p.endsAt) > Date.now() ? p.plan : null)
export function usePlan() {
  const [p, set] = useState(planState)
  useEffect(() => {
    planListeners.add(set)
    if (!planState.loaded) refreshPlan()
    return () => planListeners.delete(set)
  }, [])
  return p
}
