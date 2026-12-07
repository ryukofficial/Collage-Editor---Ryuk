// POST /api/admin-users            → { stats, users: [...] }   every account, newest first
// POST /api/admin-users { id }     → { user, transactions: [...] }   one account in detail
// Admin only. Reads accounts and wallets with the server key, so nothing here
// is reachable from the browser without an admin login.
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcAsUser, supabaseConfigured } from './_supabase.js'

const URL_ = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const H = () => ({ apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}` })
const UUID = /^[0-9a-f-]{36}$/i
const DAY = 86_400_000
const IST = 330 * 60_000

// 12 am India time, today
const istDayStart = (t = Date.now()) => Math.floor((t + IST) / DAY) * DAY - IST

async function getJson(path) {
  const r = await fetch(`${URL_()}${path}`, { headers: H() })
  if (!r.ok) { const e = new Error(`supabase ${path.split('?')[0]} ${r.status}`); e.status = r.status; throw e }
  return r.json()
}

// every sign-in account (Supabase Auth), up to 20,000
async function allAccounts() {
  const out = []
  for (let page = 1; page <= 20; page++) {
    const d = await getJson(`/auth/v1/admin/users?page=${page}&per_page=1000`)
    const list = d?.users || []
    out.push(...list)
    if (list.length < 1000) break
  }
  return out
}

// every row of a table, 1,000 at a time
async function allRows(table, select = '*') {
  const out = []
  for (let from = 0; from < 50_000; from += 1000) {
    const rows = await getJson(`/rest/v1/${table}?select=${select}&limit=1000&offset=${from}`)
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

const OWNER_COLS = ['user_id', 'owner', 'uid', 'wallet_user', 'id']
const ownerOf = row => { for (const c of OWNER_COLS) if (row && UUID.test(String(row[c] || ''))) return c; return null }

// which column of wallet_transactions holds the account id
let txCol = null
async function transactionsOf(id, limit = 100) {
  const cols = txCol ? [txCol] : OWNER_COLS.filter(c => c !== 'id')
  for (const c of cols) {
    try {
      const rows = await getJson(`/rest/v1/wallet_transactions?select=*&${c}=eq.${id}&order=created_at.desc&limit=${limit}`)
      txCol = c
      return rows
    } catch (e) { if (e.status !== 400) throw e }
  }
  return []
}

const phoneOf = u => String(u.user_metadata?.phone || u.phone || (u.email || '').split('@')[0] || '').replace(/\D/g, '').slice(-10)

function summary(u, wallet) {
  return {
    id: u.id,
    phone: phoneOf(u),
    name: String(u.user_metadata?.name || '').slice(0, 40),
    email: u.email || '',
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at || null,
    active_at: u.last_sign_in_at || null,
    banned: !!(u.banned_until && Date.parse(u.banned_until) > Date.now()),
    balance: wallet ? Number(wallet.balance) || 0 : null,
  }
}

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured()) throw httpError(503, 'not_configured')
  const token = bearer(req)
  await userFromToken(token)
  if (!(await rpcAsUser(token, 'is_wallet_admin', {}))) throw httpError(403, 'not_admin')
  const { id } = await readJson(req, 4096)

  // ── one account ───────────────────────────────────────────────────────────
  if (id) {
    if (typeof id !== 'string' || !UUID.test(id)) throw httpError(400, 'invalid_request')
    const u = await getJson(`/auth/v1/admin/users/${id}`)
    let wallet = null
    for (const c of OWNER_COLS) {
      try { const rows = await getJson(`/rest/v1/wallets?select=*&${c}=eq.${id}&limit=1`); if (rows.length) { wallet = rows[0]; break } }
      catch (e) { if (e.status !== 400) throw e }
    }
    const tx = await transactionsOf(id, 100)
    const added = tx.filter(t => t.amount > 0).reduce((s, t) => s + Number(t.amount), 0)
    const spent = tx.filter(t => t.amount < 0).reduce((s, t) => s - Number(t.amount), 0)
    send(res, 200, {
      user: { ...summary(u, wallet), added, spent, scans: tx.filter(t => t.kind === 'charge' && !/plan|export/i.test(t.note || '')).length,
        active_at: [u.last_sign_in_at, tx[0]?.created_at].filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null },
      transactions: tx.map(t => ({ id: t.id, amount: Number(t.amount), kind: t.kind || '', note: t.note || '', created_at: t.created_at, balance_after: t.balance_after ?? null })),
    })
    return
  }

  // ── everyone ──────────────────────────────────────────────────────────────
  const [accounts, wallets] = await Promise.all([allAccounts(), allRows('wallets')])
  const col = ownerOf(wallets[0])
  const byUser = new Map(col ? wallets.map(w => [String(w[col]), w]) : [])
  const users = accounts
    .map(u => summary(u, byUser.get(u.id)))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

  const today = istDayStart()
  const at = s => Date.parse(s || 0)
  let txToday = []
  try { txToday = await getJson(`/rest/v1/wallet_transactions?select=amount,kind&created_at=gte.${new Date(today).toISOString()}&limit=5000`) } catch { /* table differs: skip */ }

  // "active" = the later of the last log-in and the last thing they paid for or added
  // (phones stay logged in, so the log-in time alone goes stale)
  try {
    const since = new Date(Date.now() - 60 * DAY).toISOString()
    const recent = await getJson(`/rest/v1/wallet_transactions?select=*&created_at=gte.${since}&order=created_at.desc&limit=10000`)
    const c = recent.length ? OWNER_COLS.filter(k => k !== 'id').find(k => UUID.test(String(recent[0][k] || ''))) : null
    if (c) {
      const last = new Map()
      for (const t of recent) if (!last.has(String(t[c]))) last.set(String(t[c]), t.created_at)
      for (const u of users) { const l = last.get(u.id); if (l && at(l) > at(u.active_at)) u.active_at = l }
    }
  } catch { /* keep log-in times */ }

  send(res, 200, {
    stats: {
      total: users.length,
      newToday: users.filter(u => at(u.created_at) >= today).length,
      newYesterday: users.filter(u => at(u.created_at) >= today - DAY && at(u.created_at) < today).length,
      new7: users.filter(u => at(u.created_at) >= today - 6 * DAY).length,
      activeToday: users.filter(u => at(u.active_at) >= today).length,
      withBalance: users.filter(u => u.balance > 0).length,
      onPlan: users.filter(u => u.plan).length,
      walletTotal: users.reduce((s, u) => s + (u.balance || 0), 0),
      addedToday: txToday.filter(t => t.amount > 0).reduce((s, t) => s + Number(t.amount), 0),
      spentToday: txToday.filter(t => t.amount < 0).reduce((s, t) => s - Number(t.amount), 0),
    },
    users,
  })
})
