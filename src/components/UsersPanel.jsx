// Admin → Users: everyone who signed up, their wallets and activity.
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search, RefreshCw, ChevronRight, Phone, Users, Receipt, IndianRupee } from 'lucide-react'
import { adminUsers, adminUser, adminAdjustBalance, walletError, paytmEnabled, paytmAdmin, adminPlan, PLANS } from '../lib/wallet.js'
import { Spinner } from '../ui/Sheet.jsx'

const rupees = n => `₹${Number(n || 0).toLocaleString('en-IN')}`
const num = n => Number(n || 0).toLocaleString('en-IN')
function when(s) {
  if (!s) return 'never'
  const d = new Date(s), diff = Date.now() - d.getTime()
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} d ago`
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
const DAY = 86_400_000, IST = 330 * 60_000
const istToday = () => Math.floor((Date.now() + IST) / DAY) * DAY - IST
const TITLES = { topup: 'Money added', charge: 'Auto Collage scan', refund: 'Refund' }

const FILTERS = [
  ['all', 'All'],
  ['balance', 'Has balance'],
  ['new', 'New · 7 days'],
  ['active', 'Active today'],
  ['plan', 'On a plan'],
]

export default function UsersPanel({ onClose }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [f, setF] = useState('all')
  const [open, setOpen] = useState(null)

  const load = () => {
    setErr('')
    adminUsers().then(setData).catch(e => { setErr(walletError(e)); setData(d => d || { users: [], stats: null }) })
  }
  useEffect(load, [])

  const list = useMemo(() => {
    const users = data?.users || []
    const today = istToday()
    const digits = q.replace(/\D/g, '')
    return users.filter(u => {
      if (f === 'balance' && !(u.balance > 0)) return false
      if (f === 'plan' && !u.plan) return false
      if (f === 'new' && Date.parse(u.created_at) < today - 6 * DAY) return false
      if (f === 'active' && !((u.active_at || u.last_sign_in_at) && Date.parse(u.active_at || u.last_sign_in_at) >= today)) return false
      if (q && !(digits ? u.phone.includes(digits) : (u.name || '').toLowerCase().includes(q.trim().toLowerCase()))) return false
      return true
    })
  }, [data, q, f])

  const s = data?.stats
  return (
    <div className="admin-screen">
      <header className="admin-head">
        <button className="icon-btn admin-head-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={19} /></button>
        <div className="grow">
          <div className="admin-title">Admin · Users</div>
          <div className="admin-sub">{s ? `${num(s.total)} accounts` : 'Loading…'}</div>
        </div>
        <button className="icon-btn admin-head-btn" onClick={() => { setData(null); load() }} aria-label="Refresh"><RefreshCw size={17} /></button>
      </header>

      <div className="admin-body">
        {err && <div className="note err" style={{ marginBottom: 12 }}>{err}</div>}
        {paytmEnabled && <PaytmCard users={data?.users || []} />}
        {!data ? <div className="center-fill" style={{ minHeight: 240 }}><Spinner size={28} /></div> : (
          <>
            {s && (
              <div className="stat-grid">
                <Stat k="Total users" v={num(s.total)} sub="all time" />
                <Stat k="New today" v={num(s.newToday)} sub={`yesterday ${num(s.newYesterday)}`} />
                <Stat k="New · 7 days" v={num(s.new7)} />
                <Stat k="Active today" v={num(s.activeToday)} sub="used the site" />
                <Stat k="In wallets" v={rupees(s.walletTotal)} sub={`${num(s.withBalance)} with balance`} />
                <Stat k="Today" v={`+${rupees(s.addedToday)}`} sub={`spent ${rupees(s.spentToday)}`} tone="green" />
                {s.onPlan != null && <Stat k="On a plan" v={num(s.onPlan)} sub="Basic or Premium" />}
              </div>
            )}

            <label className="search" style={{ marginTop: 14, display: 'block' }}>
              <Search size={17} />
              <input className="field" placeholder="Search name or phone" value={q} onChange={e => setQ(e.target.value)} aria-label="Search name or phone" />
            </label>
            <div className="tabs" style={{ margin: '10px 0 12px' }}>
              {FILTERS.map(([k, l]) => <button key={k} className={`chip${f === k ? ' on' : ''}`} onClick={() => setF(k)}>{l}</button>)}
            </div>

            <div className="small muted" style={{ marginBottom: 8 }}>{num(list.length)} shown</div>
            <div className="card user-list">
              {list.slice(0, 300).map(u => (
                <button key={u.id} className="user-row" onClick={() => setOpen(u)}>
                  <span className="user-avatar">{u.name ? u.name[0].toUpperCase() : <Phone size={15} />}</span>
                  <span className="grow">
                    <span className="user-phone">{u.name || (u.phone ? `+91 ${u.phone}` : u.email)}</span>
                    <span className="user-meta">{u.name && u.phone ? `+91 ${u.phone} · ` : ''}Joined {when(u.created_at)} · active {when(u.active_at || u.last_sign_in_at)}</span>
                  </span>
                  {u.plan && <span className="badge" style={{ background: u.plan === 'premium' ? '#efe4ff' : '#e3ecff', color: u.plan === 'premium' ? '#5b2ca0' : '#2348a8' }}>{PLANS[u.plan].name}</span>}
                  {u.banned && <span className="badge" style={{ background: '#ffe1e1', color: '#a3242a' }}>blocked</span>}
                  <span className={`user-bal${u.balance > 0 ? ' pos' : ''}`}>{u.balance == null ? '—' : rupees(u.balance)}</span>
                  <ChevronRight size={16} className="muted" />
                </button>
              ))}
              {!list.length && <div className="empty" style={{ border: 'none', margin: 0 }}><span className="empty-icon"><Users size={22} /></span><b>{q || f !== 'all' ? 'No one matches' : 'No users yet'}</b><span>{q || f !== 'all' ? 'Try another name, number or filter.' : 'People who create an account will show up here.'}</span></div>}
            </div>
            {list.length > 300 && <p className="small muted" style={{ marginTop: 8, textAlign: 'center' }}>Showing the newest 300 — search to find others.</p>}
          </>
        )}
      </div>

      {open && <UserDetail base={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}

function Stat({ k, v, sub, tone }) {
  return (
    <div className="card stat">
      <div className="stat-k">{k}</div>
      <div className="stat-v" style={tone === 'green' ? { color: 'var(--green)' } : undefined}>{v}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}

function UserDetail({ base, onClose, onChanged }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const load = () => adminUser(base.id).then(setD).catch(e => setErr(walletError(e)))
  useEffect(() => { load() }, [base.id])

  const u = d?.user || base
  const adjust = async sign => {
    const n = Math.round(Number(amount))
    if (!n || n < 1 || n > 100000) { setMsg('Enter an amount between ₹1 and ₹1,00,000.'); return }
    if (!u.phone) { setMsg('This account has no phone number.'); return }
    if (!window.confirm(`${sign > 0 ? 'Add' : 'Remove'} ${rupees(n)} ${sign > 0 ? 'to' : 'from'} +91 ${u.phone}?`)) return
    setBusy(true); setMsg('')
    try {
      await adminAdjustBalance(u.phone, sign * n, sign > 0 ? 'Added by admin' : 'Removed by admin')
      setAmount(''); setMsg(sign > 0 ? `Added ${rupees(n)}.` : `Removed ${rupees(n)}.`)
      await load(); onChanged()
    } catch (e) { setMsg(walletError(e)) }
    setBusy(false)
  }

  return (
    <div className="admin-screen" style={{ zIndex: 610 }}>
      <header className="admin-head">
        <button className="icon-btn admin-head-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={19} /></button>
        <div className="grow">
          <div className="admin-title">{u.name || (u.phone ? `+91 ${u.phone}` : u.email)}</div>
          <div className="admin-sub">{u.name && u.phone ? `+91 ${u.phone} · ` : ''}Joined {when(u.created_at)} · active {when(u.active_at || u.last_sign_in_at)}</div>
        </div>
      </header>
      <div className="admin-body">
        {err && <div className="note err" style={{ marginBottom: 12 }}>{err}</div>}
        <div className="card" style={{ padding: 16 }}>
          <div className="stat-k">Wallet balance</div>
          <div style={{ font: '700 32px var(--font-display)', marginTop: 2 }}>{u.balance == null ? '—' : rupees(u.balance)}</div>
          <div className="stat-grid three" style={{ marginTop: 12 }}>
            <Mini k="Added" v={d ? rupees(d.user.added) : '…'} />
            <Mini k="Spent" v={d ? rupees(d.user.spent) : '…'} />
            <Mini k="Scans" v={d ? num(d.user.scans) : '…'} />
          </div>
        </div>

        <div className="card" style={{ padding: 16, marginTop: 12 }}>
          <div className="h3" style={{ marginBottom: 10 }}>Adjust wallet</div>
          <div className="row" style={{ gap: 6, marginBottom: 10 }}>
            {[50, 100, 200, 500].map(v => <button key={v} className="btn btn-sm grow" onClick={() => setAmount(String(v))}>₹{v}</button>)}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <input className="field grow" inputMode="numeric" placeholder="Amount ₹" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 6))} aria-label="Amount in rupees" />
            <button className="btn" style={{ background: 'var(--green)', color: '#fff', border: 'none' }} disabled={busy} onClick={() => adjust(1)}>Add</button>
            <button className="btn btn-danger" disabled={busy} onClick={() => adjust(-1)}>Remove</button>
          </div>
          {msg && <p className="small" style={{ marginTop: 8, color: 'var(--text-2)' }}>{msg}</p>}
          <p className="tiny muted" style={{ marginTop: 8 }}>Add money only if the payment code matches the one in their WhatsApp message.</p>
        </div>

        <PlanCard userId={base.id} />

        <div className="h3" style={{ margin: '18px 0 8px' }}>Wallet history</div>
        <div className="card user-list">
          {!d ? <div className="center-fill" style={{ minHeight: 100 }}><Spinner /></div>
            : !d.transactions.length ? <div className="empty" style={{ border: 'none', margin: 0 }}><span className="empty-icon"><Receipt size={22} /></span><b>No wallet activity</b><span>Top-ups and payments by this user will show up here.</span></div>
            : d.transactions.map(t => (
              <div key={t.id} className="user-row" style={{ cursor: 'default' }}>
                <span className="grow">
                  <span className="user-phone" style={{ fontSize: 13.5 }}>{/^(Basic|Premium) plan/.test(t.note || '') || t.note === 'Export for editing' || t.note === 'Ryuk Profile HD export' || t.note === 'Cashfree top-up' ? t.note : (TITLES[t.kind] || t.note || 'Changed by admin')}</span>
                  <span className="user-meta">{when(t.created_at)}{t.balance_after != null ? ` · balance ${rupees(t.balance_after)}` : ''}</span>
                </span>
                <span className="user-bal" style={{ color: t.amount < 0 ? 'var(--text-2)' : 'var(--green)' }}>{t.amount < 0 ? '−' : '+'}{rupees(Math.abs(t.amount))}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}

function Mini({ k, v }) {
  return <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)' }}><div className="stat-k">{k}</div><div style={{ fontWeight: 700, marginTop: 2 }}>{v}</div></div>
}

// Paytm checker: is it logged in, paste a fresh login, recent top-ups
function PaytmCard({ users }) {
  const [st, setSt] = useState(null)
  const [open, setOpen] = useState(false)
  const [cookie, setCookie] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [orders, setOrders] = useState(null)
  const [checking, setChecking] = useState('')

  const status = (check = false) => paytmAdmin('status', check ? { check: true } : {}).then(setSt).catch(e => setSt({ reachable: false, loggedIn: false, lastError: walletError(e) }))
  const loadOrders = () => paytmAdmin('recent').then(d => setOrders(d.orders || [])).catch(() => setOrders([]))
  useEffect(() => { status(); loadOrders() }, [])

  const save = async () => {
    if (cookie.trim().length < 20) { setMsg('Paste the whole Header String from Cookie-Editor.'); return }
    setBusy(true); setMsg('')
    try {
      const r = await paytmAdmin('login', { cookie: cookie.trim(), ua: navigator.userAgent })
      setMsg(r.message || (r.ok ? 'Saved.' : 'Not saved.'))
      if (r.ok) { setCookie(''); setOpen(false); status() }
    } catch (e) { setMsg(walletError(e)) }
    setBusy(false)
  }
  const check = async id => {
    setChecking(id)
    try {
      const r = await paytmAdmin('check', { orderId: id })
      window.alert(r.state === 'paid' ? 'Paid — money added.' : r.state === 'review' ? `Needs a look: ${r.note}` : r.state === 'checker_down' ? 'The checker is logged out or down.' : 'Not paid yet.')
      loadOrders()
    } catch (e) { window.alert(walletError(e)) }
    setChecking('')
  }
  const who = id => { const u = users.find(x => x.id === id); return u ? (u.name || `+91 ${u.phone}`) : 'someone' }
  const good = st?.reachable && st?.loggedIn

  return (
    <div className="card" style={{ padding: 14, marginBottom: 14 }}>
      <div className="row" style={{ alignItems: 'center', gap: 10 }}>
        <span style={{ width: 10, height: 10, borderRadius: 99, background: !st ? 'var(--text-4)' : good ? 'var(--green)' : 'var(--red)', flexShrink: 0 }} />
        <div className="grow">
          <div style={{ fontWeight: 700, fontSize: 14 }}>Paytm payments {!st ? '…' : good ? 'connected' : st.reachable ? 'logged out' : 'checker unreachable'}</div>
          <div className="tiny muted">{good ? 'Top-ups are added automatically.' : 'Top-ups wait until you paste a fresh Paytm login.'}</div>
        </div>
        <button className="btn btn-sm" onClick={() => status(true)}>Check</button>
      </div>
      {st?.lastError && !good && <p className="tiny" style={{ marginTop: 8, color: 'var(--red)' }}>{st.lastError}</p>}

      {!open ? (
        <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>Paste Paytm login</button>
      ) : (
        <div style={{ marginTop: 10 }}>
          <p className="tiny muted" style={{ lineHeight: 1.5, marginBottom: 6 }}>Firefox → dashboard.paytm.com (log in) → Cookie-Editor → Export → Header String → paste here. Then close the Paytm tab — never tap Logout. It goes straight to the checker and isn't saved on this site.</p>
          <textarea className="field" style={{ height: 90, padding: 10, fontSize: 12 }} value={cookie} onChange={e => setCookie(e.target.value)} placeholder="Paste Header String" aria-label="Paytm login Header String" />
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save login'}</button>
            <button className="btn btn-sm" onClick={() => { setOpen(false); setCookie('') }}>Cancel</button>
          </div>
        </div>
      )}
      {msg && <p className="small" style={{ marginTop: 8 }}>{msg}</p>}

      <div className="h3" style={{ margin: '14px 0 6px', fontSize: 14 }}>Recent top-ups</div>
      {!orders ? <Spinner /> : !orders.length ? <div className="empty" style={{ margin: 0 }}><span className="empty-icon"><IndianRupee size={22} /></span><b>No top-ups yet</b><span>When someone pays by UPI it shows here, with a Check button if it needs a look.</span></div> : (
        <div className="user-list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
          {orders.slice(0, 15).map(o => (
            <div key={o.order_id} className="user-row" style={{ cursor: 'default', padding: '9px 12px' }}>
              <span className="grow">
                <span className="user-phone" style={{ fontSize: 13 }}>{rupees(o.amount)} · {who(o.user_id)}</span>
                <span className="user-meta">{o.order_id} · {when(o.created_at)}</span>
              </span>
              {o.status === 'paid'
                ? <span className="badge green">paid</span>
                : <button className="btn btn-sm" disabled={checking === o.order_id} onClick={() => check(o.order_id)}>{checking === o.order_id ? '…' : 'Check'}</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Admin: this user's plan and plan devices
function PlanCard({ userId }) {
  const [d, setD] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = () => adminPlan('admin-get', { userId }).then(setD).catch(e => { setErr(walletError(e)); setD({ plan: null, devices: [] }) })
  useEffect(() => { load() }, [userId])
  const act = async (action, extra, ask) => {
    if (ask && !window.confirm(ask)) return
    setBusy(true); setErr('')
    try { await adminPlan(action, { userId, ...extra }); await load() } catch (e) { setErr(walletError(e)) }
    setBusy(false)
  }
  const on = d?.plan && Date.parse(d.endsAt) > Date.now()
  return (
    <div className="card" style={{ padding: 16, marginTop: 12 }}>
      <div className="h3" style={{ marginBottom: 6 }}>Plan</div>
      {!d ? <Spinner /> : (
        <>
          <p className="small" style={{ marginBottom: 10 }}>{on ? <><b>{PLANS[d.plan].name}</b> until {new Date(d.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</> : 'No plan — pays per use.'}</p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" disabled={busy} onClick={() => act('grant', { plan: 'basic', days: 7 }, 'Give Basic for 7 days, free?')}>+ Basic 7d</button>
            <button className="btn btn-sm" disabled={busy} onClick={() => act('grant', { plan: 'basic', days: 30 }, 'Give Basic for 30 days, free?')}>+ Basic 30d</button>
            <button className="btn btn-sm" disabled={busy} onClick={() => act('grant', { plan: 'premium', days: 7 }, 'Give Premium for 7 days, free?')}>+ Premium 7d</button>
            <button className="btn btn-sm" disabled={busy} onClick={() => act('grant', { plan: 'premium', days: 30 }, 'Give Premium for 30 days, free?')}>+ Premium 30d</button>
            {on && <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => act('grant', { plan: d.plan, days: 0 }, 'End this plan now?')}>End plan</button>}
          </div>
          <div className="h3" style={{ margin: '14px 0 6px', fontSize: 14 }}>Plan devices · {d.devices?.length || 0} of 2</div>
          {d.devices?.length ? d.devices.map(x => (
            <p key={x.id} className="small" style={{ padding: '4px 0' }}>{x.label} <span className="muted">· last used {when(x.lastSeen)}</span></p>
          )) : <p className="tiny muted">No devices yet.</p>}
          {d.devices?.length > 0 && <button className="btn btn-sm" style={{ marginTop: 8 }} disabled={busy} onClick={() => act('reset', {}, 'Remove all plan devices? The next 2 phones they use get the slots.')}>Reset devices</button>}
          {err && <p className="small" style={{ color: 'var(--red)', marginTop: 8 }}>{err}</p>}
        </>
      )}
    </div>
  )
}
