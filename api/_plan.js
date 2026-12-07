// Which plan applies to this request: an active plan, on one of the account's
// 2 devices. Anything unexpected (plans SQL not run yet) → no plan, pay as usual.
import { rpcService } from './_supabase.js'

export const DEVICE = /^[A-Za-z0-9_-]{16,64}$/

export async function planFor(uid, device, label = '') {
  if (!DEVICE.test(String(device || ''))) return { plan: null, deviceOk: false }
  try {
    const rows = await rpcService('svc_plan_for', { p_user: uid, p_device: device, p_label: String(label).slice(0, 80) })
    const r = Array.isArray(rows) ? rows[0] : rows
    const ok = !!(r?.plan && r?.device_ok)
    return { plan: ok ? r.plan : null, deviceOk: ok, endsAt: r?.ends_at || null, anyPlan: r?.plan || null, devices: r?.devices ?? 0 }
  } catch {
    return { plan: null, deviceOk: false }
  }
}

export async function planRefund(uid, amount, note, key) {
  if (!(amount > 0)) return null
  const rows = await rpcService('svc_plan_refund', { p_user: uid, p_amount: amount, p_note: note, p_key: key })
  const r = Array.isArray(rows) ? rows[0] : rows
  return r?.balance ?? null
}
