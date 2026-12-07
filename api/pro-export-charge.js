// POST /api/pro-export-charge { skins, collage, req } → takes the Ryuk export
// price from the wallet, after the picture is ready:
//   up to 200 skins ₹20, then ₹10 for every extra 100 skins, at most ₹60.
// Exporting the same collage again within 30 minutes only costs the
// difference (the database keeps count). `req` makes a retry safe.
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcService, supabaseConfigured } from './_supabase.js'
import { planFor, planRefund } from './_plan.js'

const one = rows => (Array.isArray(rows) ? rows[0] : rows)
const ID = /^[A-Za-z0-9_-]{8,64}$/

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured()) throw httpError(503, 'not_configured')
  const uid = await userFromToken(bearer(req))
  const body = await readJson(req).catch(() => ({}))
  const n = Number(body?.skins)

  const p = await planFor(uid, body?.device)
  if (p.plan === 'premium') {
    const w = one(await rpcService('svc_wallet_balance', { p_user: uid }).catch(() => null))
    send(res, 200, { balance: w?.balance ?? null, charged: 0, plan: 'premium' })
    return
  }
  // Basic: charged as usual, then half given back (once per request)
  const halfBack = async (charged, balance) => {
    if (p.plan !== 'basic' || !(charged > 0)) return { balance, charged }
    try {
      const back = Math.floor(charged / 2)
      const b = await planRefund(uid, back, 'Basic plan · 50% off export', `exp:${String(body?.req || '').slice(0, 64)}`)
      return { balance: b ?? balance, charged: charged - back, plan: 'basic' }
    } catch { return { balance, charged } }
  }

  if (Number.isInteger(n) && n >= 1 && n <= 5000 && ID.test(String(body?.collage || '')) && ID.test(String(body?.req || ''))) {
    try {
      const row = one(await rpcService('svc_charge_export', { p_user: uid, p_skins: n, p_collage: body.collage, p_req: body.req }))
      send(res, 200, await halfBack(row?.charged ?? 0, row?.balance))
      return
    } catch (err) {
      // the pricing SQL hasn't been run yet: keep the old flat price so nothing breaks
      if (!(err?.code === 'server_error' && /svc_charge_export|function|schema cache|PGRST202/i.test(String(err?.message)))) throw err
    }
  }
  const row = one(await rpcService('svc_start_pro_export', { p_user: uid, p_pieces: 1 }))
  await rpcService('svc_use_pro_piece', { p_export: row.export_id, p_user: uid })
  await rpcService('svc_pro_piece_done', { p_export: row.export_id, p_user: uid })
  const fin = one(await rpcService('svc_finish_pro_export', { p_export: row.export_id, p_user: uid, p_failed: false }))
  send(res, 200, { balance: fin?.balance ?? row.balance })
})
