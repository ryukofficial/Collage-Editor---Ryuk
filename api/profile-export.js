// POST /api/profile-export → takes ₹10 for one Ryuk Profile HD export
import { handler, send, bearer, httpError, readJson } from './_http.js'
import { userFromToken, rpcService, supabaseConfigured } from './_supabase.js'
import { planFor, planRefund } from './_plan.js'

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured()) throw httpError(503, 'not_configured')
  const uid = await userFromToken(bearer(req))
  const body = await readJson(req).catch(() => ({}))
  const p = await planFor(uid, body?.device)
  if (p.plan === 'premium') {
    const w = await rpcService('svc_wallet_balance', { p_user: uid }).catch(() => null)
    send(res, 200, { balance: (Array.isArray(w) ? w[0] : w)?.balance ?? null, charged: 0, plan: 'premium' })
    return
  }
  let rows
  try {
    rows = await rpcService('svc_charge_profile_export', { p_user: uid })
  } catch (err) {
    // the database function has not been added yet (supabase-ryuk-profile.sql)
    if (/PGRST202|Could not find the function|404/.test(err?.message || '')) throw httpError(503, 'not_configured')
    throw err
  }
  const row = Array.isArray(rows) ? rows[0] : rows
  let balance = row?.balance ?? null
  if (p.plan === 'basic' && /^[A-Za-z0-9_-]{8,64}$/.test(String(body?.req || ''))) {
    try { balance = (await planRefund(uid, 5, 'Basic plan · 50% off Profile HD', `pro:${body.req}`)) ?? balance } catch { /* keep the full charge */ }
  }
  send(res, 200, { balance })
})
