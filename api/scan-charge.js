// POST /api/scan-charge { found, req } → takes the Auto Collage price from the wallet.
//   up to 200 skins ₹10, then ₹5 for every extra 100 skins, at most ₹40.
//   Scanning again within 30 minutes only costs the difference (the database
//   counts the skins of the whole session). `req` makes a retry safe: the same
//   request is never charged twice.
// Screenshots are read on the customer's phone; the app only calls this when
// at least one skin is being added, so nobody pays for an empty scan.
import { handler, readJson, send, bearer, httpError } from './_http.js'
import { userFromToken, rpcService, supabaseConfigured } from './_supabase.js'
import { planFor } from './_plan.js'

const one = rows => (Array.isArray(rows) ? rows[0] : rows)

export default handler(['POST'], async (req, res) => {
  if (!supabaseConfigured()) throw httpError(503, 'not_configured')
  const uid = await userFromToken(bearer(req))
  const { found, req: reqId, device } = await readJson(req)
  const n = Number(found)
  if (!Number.isInteger(n) || n < 1 || n > 5000) throw httpError(400, 'invalid_request')
  if (typeof reqId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(reqId)) throw httpError(400, 'invalid_request')

  // Basic and Premium: Auto Collage is unlimited (on the account's 2 devices)
  const p = await planFor(uid, device)
  if (p.plan) {
    const w = one(await rpcService('svc_wallet_balance', { p_user: uid }).catch(() => null))
    send(res, 200, { balance: w?.balance ?? null, charged: 0, plan: p.plan })
    return
  }

  try {
    const row = one(await rpcService('svc_charge_auto_collage', { p_user: uid, p_skins: n, p_req: reqId }))
    send(res, 200, { balance: row?.balance, charged: row?.charged ?? 0, sessionSkins: row?.session_skins ?? n, devicesFull: !!p.anyPlan && !p.deviceOk })
    return
  } catch (err) {
    // the pricing SQL hasn't been run yet: keep the old flat ₹10 so nothing breaks
    if (!/svc_charge_auto_collage|function|schema cache|PGRST202/i.test(String(err?.message)) || err?.code !== 'server_error') throw err
  }
  const row = one(await rpcService('svc_start_scan', { p_user: uid, p_pages: 1 }))
  await rpcService('svc_use_scan_page', { p_scan: row.scan_id, p_user: uid })
  await rpcService('svc_record_scan_found', { p_scan: row.scan_id, p_user: uid, p_found: n })
  const fin = one(await rpcService('svc_finish_scan', { p_scan: row.scan_id, p_user: uid }))
  send(res, 200, { balance: fin?.balance ?? row.balance, charged: 10 })
})
