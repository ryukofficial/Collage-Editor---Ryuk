// POST /api/plans — Basic / Premium plans paid from the wallet, used on up to 2 devices.
//   { action: 'status', device }                → { plan, endsAt, deviceOk, devices: [...], canRemove }
//   { action: 'buy', plan, period, device }     → { balance, plan, endsAt, deviceOk }
//   { action: 'remove', device, deviceId }      → frees one device slot (once a week)
//   admin: { action: 'admin-get', userId } · { action: 'grant', userId, plan, days } · { action: 'reset', userId }
// Prices are in the database (supabase/plans.sql), never taken from the page.
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcService, rpcAsUser, supabaseConfigured } from './_supabase.js'
import { planFor, DEVICE } from './_plan.js'

const SB = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const SERVICE = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const UUID = /^[0-9a-f-]{36}$/i
const one = rows => (Array.isArray(rows) ? rows[0] : rows)

async function rest(path) {
  const r = await fetch(`${SB()}/rest/v1/${path}`, { headers: { apikey: SERVICE(), Authorization: `Bearer ${SERVICE()}` } })
  if (!r.ok) throw httpError(r.status === 404 ? 503 : 502, r.status === 404 ? 'not_configured' : 'server_error')
  return r.json()
}

async function devicesOf(uid, current) {
  const rows = await rest(`plan_devices?select=device_id,label,first_seen,last_seen&user_id=eq.${uid}&order=first_seen.asc`)
  return rows.map(d => ({ id: d.device_id, label: d.label || 'Device', firstSeen: d.first_seen, lastSeen: d.last_seen, thisDevice: d.device_id === current }))
}

async function canRemove(uid) {
  const since = new Date(Date.now() - 7 * 86400e3).toISOString()
  const rows = await rest(`plan_device_removals?select=removed_at&user_id=eq.${uid}&removed_at=gt.${since}&limit=1`)
  return !rows.length
}

// a readable name for this phone, from its browser (shown to the owner and the admin)
function deviceLabel(ua = '') {
  const m = /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(ua)
  if (m) return m[1].trim().slice(0, 40)
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Windows/.test(ua)) return 'Windows computer'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Android/.test(ua)) return 'Android phone'
  return 'Device'
}

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured()) throw httpError(503, 'not_configured')
  const token = bearer(req)
  const uid = await userFromToken(token)
  const body = await readJson(req, 4096)
  const action = String(body.action || '')
  const device = DEVICE.test(String(body.device || '')) ? body.device : null
  const label = deviceLabel(req.headers['user-agent'])

  if (action === 'status') {
    const p = await planFor(uid, device, label)
    const [devices, removable] = await Promise.all([devicesOf(uid, device).catch(() => []), canRemove(uid).catch(() => false)])
    send(res, 200, { plan: p.anyPlan || null, endsAt: p.endsAt || null, deviceOk: p.deviceOk, devices, canRemove: removable })
    return
  }

  if (action === 'buy') {
    const plan = String(body.plan || ''), period = String(body.period || '')
    if (!['basic', 'premium'].includes(plan) || !['week', 'month'].includes(period)) throw httpError(400, 'invalid_request')
    const row = one(await rpcService('svc_buy_plan', { p_user: uid, p_plan: plan, p_period: period }))
    const p = await planFor(uid, device, label)
    send(res, 200, { balance: row?.balance ?? null, plan: row?.plan, endsAt: row?.ends_at, deviceOk: p.deviceOk })
    return
  }

  if (action === 'remove') {
    const id = String(body.deviceId || '')
    if (!DEVICE.test(id)) throw httpError(400, 'invalid_request')
    await rpcService('svc_plan_remove_device', { p_user: uid, p_device: id })
    send(res, 200, { ok: true })
    return
  }

  // ── admin ─────────────────────────────────────────────────────────────────
  let admin = false
  try { admin = !!(await rpcAsUser(token, 'is_wallet_admin', {})) } catch { /* not admin */ }
  if (!admin) throw httpError(403, 'not_admin')
  const userId = String(body.userId || '')
  if (!UUID.test(userId)) throw httpError(400, 'invalid_request')

  if (action === 'admin-get') {
    const [plans, devices] = await Promise.all([
      rest(`wallet_plans?select=plan,ends_at&user_id=eq.${userId}&limit=1`),
      devicesOf(userId, null),
    ])
    const p = plans[0] && Date.parse(plans[0].ends_at) > Date.now() ? plans[0] : null
    send(res, 200, { plan: p?.plan || null, endsAt: p?.ends_at || null, devices })
    return
  }
  if (action === 'grant') {
    const plan = String(body.plan || ''), days = Number(body.days)
    if (!['basic', 'premium'].includes(plan) || !Number.isInteger(days) || days < 0 || days > 365) throw httpError(400, 'invalid_request')
    const endsAt = await rpcService('svc_grant_plan', { p_user: userId, p_plan: plan, p_days: days })
    send(res, 200, { endsAt: one(endsAt) ?? null })
    return
  }
  if (action === 'reset') {
    await rpcService('svc_plan_reset_devices', { p_user: userId })
    send(res, 200, { ok: true })
    return
  }
  throw httpError(400, 'invalid_request')
})
