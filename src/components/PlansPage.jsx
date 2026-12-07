// Plans: Free (pay per use) · Basic · Premium, weekly or monthly, on up to 2 devices.
import { useState } from 'react'
import { ArrowLeft, Check, Smartphone, X } from 'lucide-react'
import {
  PLANS, useWallet, usePlan, activePlan, buyPlan, removePlanDevice, walletError, walletEnabled, AUTO_COLLAGE_PRICE,
} from '../lib/wallet.js'

const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`
const daysLeft = iso => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86400e3))
const dateOf = iso => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function PlansPage({ onClose, open }) {
  const w = useWallet()
  const p = usePlan()
  const [period, setPeriod] = useState('month')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const current = activePlan(p)
  const owned = p.plan && Date.parse(p.endsAt) > Date.now() ? p.plan : null

  const choose = async key => {
    setMsg('')
    if (!walletEnabled) return
    if (!w.user) { open('wallet', 'Log in to choose a plan.'); return }
    const price = PLANS[key][period]
    const same = owned === key
    const switching = owned && owned !== key
    const text = `${PLANS[key].name} · ${period === 'week' ? '1 week' : '1 month'} for ${rupees(price)} from your wallet.` +
      (same ? `\n\nAdds ${period === 'week' ? '7' : '30'} days to your current plan.` : '') +
      (switching ? `\n\nYour ${PLANS[owned].name} plan ends now and ${PLANS[key].name} starts.` : '') +
      '\n\nNo refunds once bought.'
    if (!window.confirm(text)) return
    setBusy(key)
    try {
      const d = await buyPlan(key, period)
      setMsg(`${PLANS[key].name} is on until ${dateOf(d.endsAt)}.${d.deviceOk ? '' : ' This device is not one of your 2 — remove one below to use it here.'}`)
    } catch (e) {
      if (e?.code === 'insufficient_balance') open('wallet', `Add money to buy ${PLANS[key].name} (${rupees(price)}).`)
      else setMsg(walletError(e))
    }
    setBusy('')
  }

  const remove = async d => {
    if (!window.confirm(`Remove "${d.label}" from your plan? You can change a device once a week.`)) return
    try { await removePlanDevice(d.id); setMsg('Device removed.') } catch (e) { setMsg(walletError(e)) }
  }

  const cards = [
    { key: 'free', name: 'Free', price: 0, perks: ['Free PNG export, always', `Auto Collage from ₹${AUTO_COLLAGE_PRICE} when you add skins`, 'Ryuk exports from ₹20', 'Ryuk Profile HD ₹10', 'Pay only for what you use'] },
    { key: 'basic', ...PLANS.basic, price: PLANS.basic[period], featured: true },
    { key: 'premium', ...PLANS.premium, price: PLANS.premium[period] },
  ]

  return (
    <div className="admin-screen plans-screen">
      <div className="plans-body">
        <div className="plans-top">
          <button className="icon-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={19} /></button>
        </div>

        <div className="plans-head">
          <div>
            <h1 className="plans-title">Choose your plan</h1>
            <p className="plans-lead">Free PNG export is always free. Plans work on 2 devices.</p>
          </div>
          <div className="plans-toggle" role="tablist" aria-label="Billing period">
            {[['week', 'Weekly'], ['month', 'Monthly']].map(([k, t]) => (
              <button key={k} role="tab" aria-selected={period === k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{t}</button>
            ))}
          </div>
        </div>

        {owned && (
          <div className={`plans-current${current ? '' : ' warn'}`}>
            <b>{PLANS[owned].name} plan · {daysLeft(p.endsAt)} day{daysLeft(p.endsAt) === 1 ? '' : 's'} left</b>
            <span>{current ? `Ends ${dateOf(p.endsAt)}. Everything in your plan is unlocked on this device.` : 'This device is not one of your 2 plan devices, so you pay as usual here. Remove a device below to use your plan on this one.'}</span>
          </div>
        )}
        {msg && <div className="note" style={{ marginBottom: 14 }}>{msg}</div>}

        <div className="plans-grid">
          {cards.map(c => {
            const isCurrent = c.key === owned || (c.key === 'free' && !owned)
            return (
              <div key={c.key} className={`plan-card${c.featured ? ' featured' : ''}`}>
                <div className="plan-name">{c.name}{c.featured && <span className="plan-tag">Popular</span>}</div>
                <div className="plan-price">
                  <span className="plan-amount">{rupees(c.price)}</span>
                  <span className="plan-per">/ {c.key === 'free' ? 'forever' : period === 'week' ? 'week' : 'month'}</span>
                </div>
                {c.key !== 'free' && period === 'month' && <div className="plan-save">{rupees(c.week * 4 - c.month)} less than 4 weeks</div>}
                <div className="plan-line" />
                <ul className="plan-perks">
                  {c.perks.map(t => <li key={t}><span className="plan-check"><Check size={11} strokeWidth={3} /></span>{t}</li>)}
                </ul>
                {c.key === 'free'
                  ? <button className="plan-btn" disabled>{isCurrent ? 'Your current plan' : 'Included'}</button>
                  : <button className={`plan-btn${c.featured ? ' solid' : ''}`} disabled={!!busy} onClick={() => choose(c.key)}>
                      {busy === c.key ? 'Please wait…' : owned === c.key ? `Add ${period === 'week' ? '1 week' : '1 month'}` : 'Select plan'}
                    </button>}
              </div>
            )
          })}
        </div>

        {w.user && p.devices?.length > 0 && (
          <section className="plans-devices">
            <h2>Your plan devices · {p.devices.length} of 2</h2>
            {p.devices.map(d => (
              <div key={d.id} className="plan-device">
                <Smartphone size={18} />
                <span className="grow"><b>{d.label}{d.thisDevice ? ' · this device' : ''}</b><span>Last used {dateOf(d.lastSeen)}</span></span>
                {!d.thisDevice && p.canRemove && <button className="icon-btn" onClick={() => remove(d)} aria-label={`Remove ${d.label}`}><X size={16} /></button>}
              </div>
            ))}
            <p>{p.canRemove ? 'You can remove one device a week.' : 'You changed a device this week. Contact us if you need another change.'}</p>
          </section>
        )}

        <p className="plans-fine">Paid from your wallet. Plans don't renew by themselves — buy again to continue. No refunds once bought.</p>
      </div>
    </div>
  )
}
