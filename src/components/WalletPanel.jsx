import { useCallback, useEffect, useState } from 'react'
import { X, RefreshCw, Copy, Check, Eye, EyeOff, Download, Receipt, Plus, Crown, ScanSearch } from 'lucide-react'
import QRCode from 'qrcode'
import {
  useWallet, walletEnabled, signUp, logIn, refreshWallet, walletHistory,
  AUTO_COLLAGE_PRICE, walletError, cleanPhone, UPI_ID, UPI_NAME, upiLink, whatsappLink,
  adminAdjustBalance, adminFindWallet, adminRecentAdjustments, validPhone, validName, setMyName,
  cashfreeEnabled, startCashfreeTopUp, CASHFREE_MIN, CASHFREE_MAX,
  paytmEnabled, paytmCreate, paytmCheck, PAYTM_MIN, PAYTM_MAX,
  usePlan, activePlan, PLANS,
} from '../lib/wallet.js'

// ── Look (same palette as the rest of the app) ───────────────────────────────
const C = {
  bg: 'var(--bg-2)', surface: 'var(--surface)', raised: 'var(--surface-2)', border: 'var(--line-2)', divider: 'var(--line)',
  text: 'var(--text)', text2: 'var(--text-2)', text3: 'var(--text-3)', accent: 'var(--accent)',
  green: '#0b8a62', amber: '#b06d00', red: '#c0353b',
}
const input = {
  width: '100%', boxSizing: 'border-box', height: '42px', background: C.raised, border: `1px solid ${C.border}`,
  borderRadius: '12px', color: C.text, fontSize: '15px', padding: '0 12px', outline: 'none',
}
const btn = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', height: '42px',
  borderRadius: '12px', border: `1px solid ${C.border}`, background: C.raised, color: C.text,
  fontSize: '14px', fontWeight: 600, cursor: 'pointer', padding: '0 14px',
}
const btnPrimary = { ...btn, background: C.accent, border: `1px solid ${C.accent}`, color: '#fff' }
const label = { display: 'block', margin: '0 0 6px', color: C.text2, fontSize: '12px', fontWeight: 600 }
const section = { background: C.surface, border: `1px solid ${C.divider}`, borderRadius: '12px', padding: '14px', marginBottom: '12px' }
const errorText = { margin: '8px 0 0', color: C.red, fontSize: '13px', lineHeight: 1.45 }
// short code that proves which account a WhatsApp message came from
const walletCode = user => String(user?.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()
const rupees = n => `₹${Number(n || 0).toLocaleString('en-IN')}`
const when = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// ── Log in / sign up ─────────────────────────────────────────────────────────
// Full-screen log in / create account page
function AuthScreen({ reason, onClose }) {
  const [mode, setMode] = useState('login')      // login | signup
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signup = mode === 'signup'

  const submit = async e => {
    e.preventDefault()
    setError('')
    if (signup && !validName(name)) { setError('Enter your name.'); return }
    if (!validPhone(phone)) { setError('Enter a valid 10-digit mobile number.'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (signup && password !== password2) { setError('The two passwords are different.'); return }
    setBusy(true)
    try {
      if (signup) await signUp(phone, password, name)
      else await logIn(phone, password)
    } catch (err) {
      setError(walletError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-top">
        <button type="button" className="icon-btn admin-head-btn" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <div className="auth-brand">Ryuk <span>Creates</span></div>
        <h1 className="auth-title">{signup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-lead">{signup ? 'Save your wallet and use Auto Collage on any phone.' : 'Log in with your mobile number and password.'}</p>
      </div>

      <form className="auth-card" onSubmit={submit} noValidate>
        {reason && <div className="note" style={{ marginBottom: 14 }}>{reason}</div>}
        <div className="seg" role="tablist" style={{ marginBottom: 16 }}>
          {[['login', 'Log in'], ['signup', 'Create account']].map(([m, t]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''}
              onClick={() => { setMode(m); setError('') }}>{t}</button>
          ))}
        </div>

        {signup && (
          <>
            <label className="label" htmlFor="a-name" style={{ marginTop: 0 }}>Your name</label>
            <input id="a-name" className="field" autoComplete="name" placeholder="e.g. Rahul Sharma" maxLength={40}
              value={name} onChange={e => setName(e.target.value)} />
          </>
        )}

        <label className="label" htmlFor="a-phone" style={signup ? undefined : { marginTop: 0 }}>Mobile number</label>
        <div className="auth-phone">
          <span>+91</span>
          <input id="a-phone" className="field" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" maxLength={14}
            value={phone} onChange={e => setPhone(e.target.value.replace(/[^\d +]/g, ''))} />
        </div>

        <label className="label" htmlFor="a-pass">Password</label>
        <div className="auth-pass">
          <input id="a-pass" className="field" type={show ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'}
            placeholder="At least 6 characters" value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="auth-eye" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {signup && (
          <>
            <label className="label" htmlFor="a-pass2">Password again</label>
            <input id="a-pass2" className="field" type={show ? 'text' : 'password'} autoComplete="new-password"
              value={password2} onChange={e => setPassword2(e.target.value)} />
          </>
        )}

        {error && <div className="note err" role="alert" style={{ marginTop: 14 }}>{error}</div>}
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy} style={{ marginTop: 18 }}>
          {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
        </button>
        <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
          {signup
            ? <>Already have an account? <button type="button" className="auth-link" onClick={() => { setMode('login'); setError('') }}>Log in</button></>
            : <>New here? <button type="button" className="auth-link" onClick={() => { setMode('signup'); setError('') }}>Create an account</button></>}
        </p>
        {!signup && <p className="tiny muted" style={{ marginTop: 6, textAlign: 'center' }}>Forgot your password? Contact the developer from the ☰ menu.</p>}
      </form>
    </div>
  )
}

// Accounts made before names were asked for: ask once
function NameNudge() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async e => {
    e.preventDefault(); setError(''); setBusy(true)
    try { await setMyName(name) } catch (err) { setError(err?.message === 'Enter your name.' ? err.message : walletError(err)) }
    setBusy(false)
  }
  return (
    <form onSubmit={save} style={section}>
      <p style={{ margin: '0 0 8px', color: C.text2, fontSize: '12.5px', fontWeight: 600 }}>Add your name so we know who you are</p>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input className="field" style={{ flex: 1, minWidth: 0 }} autoComplete="name" placeholder="Your name" maxLength={40} value={name} onChange={e => setName(e.target.value)} aria-label="Your name" />
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? '…' : 'Save'}</button>
      </div>
      {error && <p style={errorText}>{error}</p>}
    </form>
  )
}

// ── Add money: pay by UPI, then message the admin on WhatsApp ────────────────
function AddMoney({ phone, code }) {
  const [amount, setAmount] = useState('')
  const [utr, setUtr] = useState('')
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const n = Number(amount) || 0

  // the QR holds only your UPI ID (+ amount if typed); it is made on the phone
  useEffect(() => {
    if (!UPI_ID) return
    let alive = true
    QRCode.toDataURL(upiLink(n), { margin: 1, width: 440, errorCorrectionLevel: 'M' })
      .then(url => { if (alive) setQr(url) })
      .catch(() => { if (alive) setQr('') })
    return () => { alive = false }
  }, [n])

  const copyId = async () => {
    try { await navigator.clipboard.writeText(UPI_ID); setCopied(true); setTimeout(() => setCopied(false), 1500) }
    catch { /* clipboard blocked: the ID is on screen anyway */ }
  }

  if (!UPI_ID) {
    return <div style={section}><p style={{ margin: 0, color: C.text2, fontSize: '13px' }}>Adding money isn’t available right now. Please message us on WhatsApp.</p></div>
  }

  const message = [
    'Hi! I added money to my Ryuk Creates wallet.',
    `Wallet phone: ${phone}`,
    `Wallet code: ${code}`,
    `Amount: ${n > 0 ? rupees(n) : '(amount)'}`,
    `UPI reference (UTR): ${utr.trim() || '(attached screenshot)'}`,
  ].join('\n')

  return (
    <div style={section}>
      <p style={{ margin: '0 0 12px', color: C.text, fontSize: '14px', fontWeight: 700 }}>Add money</p>

      <label style={label}>1. Pay any amount to this UPI</label>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0 10px' }}>
        {qr
          ? <img src={qr} alt={`UPI QR code for ${UPI_ID}`} style={{ width: '200px', height: '200px', borderRadius: '10px', background: '#fff', padding: '6px' }} />
          : <div style={{ width: '200px', height: '200px', borderRadius: '10px', background: C.raised }} />}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: C.raised, border: `1px solid ${C.border}`, borderRadius: '12px', padding: '8px 10px', marginBottom: '8px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, color: C.text3, fontSize: '11px' }}>{UPI_NAME}</p>
          <p style={{ margin: '2px 0 0', color: C.text, fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{UPI_ID}</p>
        </div>
        <button type="button" onClick={copyId} style={{ ...btn, height: '32px', padding: '0 10px', fontSize: '12px' }}>
          {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
        </button>
      </div>
      <input style={{ ...input, marginBottom: '8px' }} inputMode="numeric" placeholder="Amount (optional), e.g. 100" aria-label="Amount in rupees"
        value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))} />
      <a href={upiLink(n)} style={{ ...btnPrimary, width: '100%', boxSizing: 'border-box', textDecoration: 'none' }}>
        {n > 0 ? `Pay ${rupees(n)} with a UPI app` : 'Open a UPI app to pay'}
      </a>
      <p style={{ margin: '6px 0 14px', color: C.text3, fontSize: '12px' }}>
        Auto Collage: ₹{AUTO_COLLAGE_PRICE} up to 200 skins, +₹5 per 100 more (max ₹40).
      </p>

      <label style={label} htmlFor="w-utr">2. UPI reference number (optional, helps us find your payment)</label>
      <input id="w-utr" style={{ ...input, marginBottom: '10px' }} placeholder="e.g. 412345678901" value={utr} onChange={e => setUtr(e.target.value.replace(/[^\w]/g, '').slice(0, 30))} />

      <label style={label}>3. Tell us on WhatsApp</label>
      <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer"
        style={{ ...btn, width: '100%', boxSizing: 'border-box', textDecoration: 'none', background: '#16a34a', borderColor: '#16a34a', color: '#fff' }}>
        I’ve paid — message on WhatsApp
      </a>
      <p style={{ margin: '8px 0 0', color: C.text3, fontSize: '11px', lineHeight: 1.5 }}>
        Send the payment screenshot in the chat too. The money is added to your wallet by hand after we check the payment.
      </p>
    </div>
  )
}

// ── Add money by UPI (Paytm), confirmed automatically ───────────────────────
// Our UPI ID is a Paytm shop QR: GPay/PhonePe refuse it when opened from a website,
// so only the Paytm app is offered by link; other apps scan the (downloaded) QR.
const paytmLink = link => `paytmmp://cash_wallet?${link.slice(link.indexOf('?') + 1)}&featuretype=money_transfer`
const PENDING = 'paytm-pending'
const savePending = o => { try { o ? localStorage.setItem(PENDING, JSON.stringify({ ...o, at: Date.now() })) : localStorage.removeItem(PENDING) } catch { /* */ } }
const loadPending = () => { try { const o = JSON.parse(localStorage.getItem(PENDING) || 'null'); return o && Date.now() - o.at < 24 * 3600e3 && /^RC[A-Z2-9]{14}$/.test(o.orderId) ? o : null } catch { return null } }
// a shareable QR card: amount on top, QR, payment id
async function qrCard(qr, o) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = qr })
  const c = document.createElement('canvas'); c.width = 600; c.height = 780
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 600, 780)
  g.fillStyle = '#0e1220'; g.fillRect(0, 0, 600, 120)
  g.fillStyle = '#ffffff'; g.font = '700 30px Inter, sans-serif'; g.textAlign = 'center'
  g.fillText('Ryuk Creates · wallet top-up', 300, 55)
  g.font = '800 40px Inter, sans-serif'; g.fillText(`Pay exactly ₹${o.amount}`, 300, 102)
  g.drawImage(img, 80, 150, 440, 440)
  g.fillStyle = '#3d444d'; g.font = '600 22px Inter, sans-serif'
  g.fillText('Scan with any UPI app', 300, 640)
  g.fillStyle = '#8a929c'; g.font = '500 18px Inter, sans-serif'
  g.fillText(`Payment ID ${o.orderId}`, 300, 680)
  g.fillText("Don't change the amount", 300, 712)
  return new Promise(r => c.toBlob(r, 'image/png'))
}

function PaytmTopUp({ onManual, onClose }) {
  const [amount, setAmount] = useState('100')
  const [order, setOrder] = useState(loadPending)   // { orderId, amount, link } — kept if the page is closed
  const [qr, setQr] = useState('')
  const [state, setStateP] = useState('')          // '' | pending | checker_down | paid
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = Number(amount) || 0
  const ok = n >= PAYTM_MIN && n <= PAYTM_MAX

  const start = async () => {
    if (busy || !ok) return
    setBusy(true); setError('')
    try {
      const o = await paytmCreate(n)
      savePending(o); setOrder(o); setStateP('pending')
    } catch (err) { setError(walletError(err)) }
    setBusy(false)
  }

  useEffect(() => {
    if (!order) return
    QRCode.toDataURL(order.link, { margin: 1, width: 440, errorCorrectionLevel: 'M' }).then(setQr).catch(() => {})
  }, [order?.orderId])

  const downloadQr = async () => {
    try {
      const blob = await qrCard(qr, order)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob); a.download = `ryuk-creates-pay-${order.orderId}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    } catch { setError('Could not save the QR. Take a screenshot instead.') }
  }

  // ask every 5 s for 15 minutes, while the page is open
  useEffect(() => {
    if (!order || state === 'paid') return
    let stop = false, tries = 0
    const tick = async () => {
      if (stop) return
      tries++
      try {
        const r = await paytmCheck(order.orderId)
        if (stop) return
        if (r.state === 'paid') { savePending(null); setStateP('paid'); refreshWallet().catch(() => {}); return }
        setStateP(r.state)
      } catch { /* keep trying */ }
      if (tries < 180) setTimeout(tick, 5000)
    }
    const t = setTimeout(tick, 4000)
    return () => { stop = true; clearTimeout(t) }
  }, [order, state === 'paid'])

  if (order && state === 'paid') {
    return (
      <div style={section}>
        <p style={{ margin: 0, color: C.green, fontSize: '15px', fontWeight: 700 }}>{rupees(order.amount)} added to your wallet</p>
        <button type="button" onClick={() => { setOrder(null); setQr(''); setStateP(''); onClose?.() }} style={{ ...btn, width: '100%', marginTop: '10px' }}>Done</button>
      </div>
    )
  }

  if (order) {
    return (
      <div style={section}>
        <p style={{ margin: '0 0 4px', color: C.text, fontSize: '14px', fontWeight: 700 }}>Pay exactly {rupees(order.amount)}</p>
        <p style={{ margin: '0 0 12px', color: C.text3, fontSize: '12px', lineHeight: 1.5 }}>Scan the QR, or tap Pay with Paytm on this phone. Don't change the amount. Keep this page open — the money is added by itself.</p>
        <div style={{ display: 'grid', placeItems: 'center', marginBottom: '12px' }}>
          {qr ? <img src={qr} alt={`UPI QR to pay ${rupees(order.amount)}`} style={{ width: '210px', height: '210px', borderRadius: '10px', background: '#fff', padding: '6px', border: `1px solid ${C.border}` }} /> : <div style={{ width: 210, height: 210 }} />}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={downloadQr} disabled={!qr} style={{ ...btn, flex: 1, height: '46px', gap: '6px' }}><Download size={16} /> Download QR</button>
          <a href={paytmLink(order.link)} style={{ ...btnPrimary, flex: 1.3, height: '46px', boxSizing: 'border-box', textDecoration: 'none', background: '#00baf2', color: '#002e6e', fontWeight: 800 }}>Pay with Paytm</a>
        </div>
        <p style={{ margin: '8px 0 0', color: C.text3, fontSize: '11.5px', textAlign: 'center', lineHeight: 1.5 }}>Using GPay or PhonePe? Download the QR and scan it from your gallery.</p>
        <p style={{ margin: '12px 0 0', color: state === 'checker_down' ? C.amber : C.text3, fontSize: '12.5px', lineHeight: 1.5, textAlign: 'center' }}>
          {state === 'checker_down'
            ? 'Automatic check is paused right now. If you paid, your money is safe — it will be added once the payment is confirmed.'
            : 'Waiting for your payment…'}
        </p>
        <p style={{ margin: '6px 0 0', color: C.text3, fontSize: '11.5px', textAlign: 'center' }}>Payment ID {order.orderId}</p>
        <button type="button" onClick={() => { if (window.confirm('Cancel this payment? If you already paid, keep this page open instead.')) { savePending(null); setOrder(null); setQr(''); setStateP('') } }} style={{ ...btn, width: '100%', marginTop: '10px' }}>Cancel</button>
      </div>
    )
  }

  return (
    <div style={section}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '4px' }}>
        <p style={{ margin: 0, color: C.text, fontSize: '14px', fontWeight: 700, flex: 1 }}>Add money</p>
        {onClose && <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', color: C.text3, padding: 6, cursor: 'pointer', display: 'grid' }}><X size={17} /></button>}
      </div>
      <p style={{ margin: '0 0 12px', color: C.text3, fontSize: '12px', lineHeight: 1.5 }}>Pay by UPI. Added to your wallet automatically.</p>
      <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
        {[50, 100, 200, 500].map(v => (
          <button key={v} type="button" onClick={() => setAmount(String(v))}
            style={{ ...btn, flex: '1 1 0', height: '36px', fontSize: '13px', background: n === v ? C.border : C.raised, color: n === v ? C.text : C.text2 }}>
            {rupees(v)}
          </button>
        ))}
      </div>
      <input style={{ ...input, marginBottom: '10px' }} inputMode="numeric" aria-label="Amount in rupees" placeholder={`₹${PAYTM_MIN} – ₹${PAYTM_MAX}`}
        value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))} />
      <button type="button" onClick={start} disabled={busy || !ok} style={{ ...btnPrimary, width: '100%', opacity: busy || !ok ? 0.6 : 1 }}>
        {busy ? 'Please wait…' : ok ? `Pay ${rupees(n)} by UPI` : `Enter ₹${PAYTM_MIN} – ₹${PAYTM_MAX}`}
      </button>
      {error && <p style={errorText}>{error}</p>}
      <button type="button" onClick={onManual} style={{ background: 'none', border: 'none', color: C.text3, fontSize: '12px', marginTop: '10px', padding: 4, cursor: 'pointer', width: '100%' }}>Other way: send money and message on WhatsApp</button>
    </div>
  )
}

// ── Add money instantly with Cashfree ────────────────────────────────────────
function CashfreeTopUp({ onManual }) {
  const [amount, setAmount] = useState('100')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = Number(amount) || 0
  const ok = n >= CASHFREE_MIN && n <= CASHFREE_MAX

  const pay = async () => {
    if (busy || !ok) return
    setBusy(true); setError('')
    try { await startCashfreeTopUp(n) }             // the page moves to Cashfree
    catch (err) { setError(err?.code ? walletError(err) : (err?.message || walletError(err))); setBusy(false) }
  }

  return (
    <div style={section}>
      <p style={{ margin: '0 0 4px', color: C.text, fontSize: '14px', fontWeight: 700 }}>Add money</p>
      <p style={{ margin: '0 0 12px', color: C.text3, fontSize: '12px', lineHeight: 1.5 }}>UPI, cards or net banking. Added to your wallet as soon as the payment goes through.</p>
      <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
        {[50, 100, 200, 500].map(v => (
          <button key={v} type="button" onClick={() => setAmount(String(v))}
            style={{ ...btn, flex: '1 1 0', height: '36px', fontSize: '13px', background: n === v ? C.border : C.raised, color: n === v ? C.text : C.text2 }}>
            {rupees(v)}
          </button>
        ))}
      </div>
      <input style={{ ...input, marginBottom: '10px' }} inputMode="numeric" aria-label="Amount in rupees" placeholder={`₹${CASHFREE_MIN} – ₹${CASHFREE_MAX}`}
        value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))} />
      <button type="button" onClick={pay} disabled={busy || !ok} style={{ ...btnPrimary, width: '100%', opacity: busy || !ok ? 0.6 : 1 }}>
        {busy ? 'Opening payment…' : ok ? `Pay ${rupees(n)}` : `Enter ₹${CASHFREE_MIN} – ₹${CASHFREE_MAX}`}
      </button>
      {error && <p style={errorText}>{error}</p>}
      <p style={{ margin: '10px 0 0', color: C.text3, fontSize: '11px', lineHeight: 1.5 }}>
        Payments are handled securely by Cashfree. <a href="/refunds.html" target="_blank" rel="noopener" style={{ color: C.text2 }}>Refunds</a> · <a href="/terms.html" target="_blank" rel="noopener" style={{ color: C.text2 }}>Terms</a>. <button type="button" onClick={onManual} style={{ background: 'none', border: 'none', padding: 0, color: C.text2, textDecoration: 'underline', fontSize: '11px', cursor: 'pointer' }}>Pay by UPI QR and WhatsApp instead</button>
      </p>
    </div>
  )
}

// ── Activity list ────────────────────────────────────────────────────────────
const TITLES = { topup: 'Money added', charge: 'Auto Collage scan', refund: 'Refund · nothing found' }
// Current plan, shown under the balance
function PlanCard({ plan, onOpen }) {
  const owned = plan.plan && Date.parse(plan.endsAt) > Date.now() ? plan.plan : null
  const here = activePlan(plan)
  const go = () => onOpen?.('plans')
  if (!owned) {
    return (
      <div className="wal-plan-card free">
        <div className="wal-plan-top">
          <span className="wal-plan-chip">Current plan</span>
          <b>Free · pay per use</b>
        </div>
        <p>Auto Collage from ₹{AUTO_COLLAGE_PRICE} when you add skins · Ryuk exports from ₹20 · PNG always free</p>
        {onOpen && <button type="button" className="wal-plan-btn" onClick={go}><Crown size={16} /> Go unlimited · from ₹299/week</button>}
      </div>
    )
  }
  const total = 86400e3 * (Date.parse(plan.endsAt) - Date.now() > 8 * 86400e3 ? 30 : 7)
  const left = Math.max(0, Date.parse(plan.endsAt) - Date.now())
  const days = Math.ceil(left / 86400e3)
  return (
    <div className={`wal-plan-card ${owned}`}>
      <div className="wal-plan-top">
        <span className="wal-plan-chip">Current plan</span>
        <b><Crown size={16} /> {PLANS[owned].name}</b>
        <span className="wal-plan-days">{days} day{days === 1 ? '' : 's'} left</span>
      </div>
      <div className="wal-plan-bar"><i style={{ width: `${Math.max(4, Math.min(100, (left / total) * 100))}%` }} /></div>
      <p>{here
        ? (owned === 'premium' ? 'Auto Collage, Ryuk exports and Profile HD are free on this device.' : 'Auto Collage is free and exports are half price on this device.')
        : 'This device is not one of your 2 plan devices — you pay as usual here.'}
        {' '}Ends {new Date(plan.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {plan.devices?.length || 0} of 2 devices</p>
      {onOpen && <button type="button" className="wal-plan-btn" onClick={go}>{days <= 2 ? 'Renew plan' : 'Manage plan'}</button>}
    </div>
  )
}

function History({ data }) {
  if (!data) return <p style={{ color: C.text3, fontSize: '13px', margin: '4px 0 12px' }}>Loading…</p>
  if (!data.length) return (
    <div className="empty">
      <span className="empty-icon"><Receipt size={22} /></span>
      <b>No activity yet</b>
      <span>Money you add and things you pay for will show up here.</span>
    </div>
  )
  const title = x => (/^(Basic|Premium) plan/.test(x.note || '') || x.note === 'Export for editing' || x.note === 'Ryuk Profile HD export' || x.note === 'Cashfree top-up' || x.note === 'Paytm UPI top-up' ? x.note : (TITLES[x.kind] || x.note || 'Changed by admin'))
  const icon = x => {
    const n = (x.note || '') + ' ' + (x.kind || '')
    if (x.amount > 0) return [Plus, 'in']
    if (/plan/i.test(n)) return [Crown, 'plan']
    if (/export|profile/i.test(n)) return [Download, 'out']
    return [ScanSearch, 'out']
  }
  return (
    <div className="wal-list">
      {data.map(x => {
        const [I, tone] = icon(x)
        return (
          <div key={x.id} className="wal-row">
            <span className={`wal-ico ${tone}`}><I size={16} /></span>
            <span className="grow">
              <b>{title(x)}</b>
              <span>{when(x.created_at)}</span>
            </span>
            <span className={`wal-amt${x.amount > 0 ? ' in' : ''}`}>{x.amount < 0 ? '−' : '+'}{rupees(Math.abs(x.amount))}</span>
          </div>
        )
      })}
    </div>
  )
}

// ── Admin: add money for customers, recent payments ──────────────────────────
function AdminSection() {
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [found, setFound] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [payments, setPayments] = useState(null)

  const loadPayments = useCallback(async () => {
    try { setPayments(await adminRecentAdjustments()) } catch (err) { setPayments([]); setMsg(walletError(err)) }
  }, [])
  useEffect(() => { loadPayments() }, [loadPayments])

  const look = async () => {
    setMsg(''); setFound(null)
    try {
      const w = await adminFindWallet(phone)
      if (!w) setMsg('No account with that phone number.')
      setFound(w)
    } catch (err) { setMsg(walletError(err)) }
  }

  const apply = async e => {
    e.preventDefault()
    const n = Number(amount)
    if (!Number.isInteger(n) || n === 0) { setMsg('Enter a whole amount, e.g. 50 to add or -20 to remove.'); return }
    if (!window.confirm(`${n > 0 ? 'Add' : 'Remove'} ₹${Math.abs(n)} ${n > 0 ? 'to' : 'from'} ${cleanPhone(phone)}?`)) return
    setBusy(true); setMsg('')
    try {
      const bal = await adminAdjustBalance(phone, n, n > 0 ? 'Added by admin' : 'Removed by admin')
      setMsg(`Done. ${cleanPhone(phone)} now has ${rupees(bal)}.`)
      setFound(f => (f ? { ...f, balance: bal } : f))
      setAmount('')
      loadPayments()
    } catch (err) { setMsg(walletError(err)) }
    finally { setBusy(false) }
  }

  return (
    <>
      <p style={{ margin: '18px 0 8px', color: C.text, fontSize: '14px', fontWeight: 700 }}>Admin</p>
      <form onSubmit={apply} style={section}>
        <p style={{ margin: '0 0 10px', color: C.text, fontSize: '13px', fontWeight: 700 }}>Add or remove money for a customer</p>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <input style={{ ...input, flex: 1 }} inputMode="numeric" placeholder="Customer phone" value={phone} onChange={e => { setPhone(e.target.value); setFound(null) }} />
          <button type="button" onClick={look} disabled={!phone} style={{ ...btn, opacity: phone ? 1 : 0.5 }}>Check</button>
        </div>
        {found && (
          <p style={{ margin: '0 0 8px', color: C.text2, fontSize: '12px', lineHeight: 1.5 }}>
            {found.phone} · balance {rupees(found.balance)} · code <b style={{ color: C.text }}>{found.code}</b>
            <br /><span style={{ color: C.text3 }}>Add money only if this code matches the one in their WhatsApp message.</span>
          </p>
        )}
        <input style={input} inputMode="numeric" placeholder="₹ amount (use − to remove)" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d-]/g, '').slice(0, 7))} />
        <button type="submit" disabled={busy || !phone || !amount} style={{ ...btnPrimary, width: '100%', marginTop: '10px', opacity: busy || !phone || !amount ? 0.5 : 1 }}>
          {busy ? 'Saving…' : 'Apply'}
        </button>
        {msg && <p style={{ margin: '8px 0 0', color: C.text2, fontSize: '12px' }}>{msg}</p>}
      </form>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '6px 0 8px' }}>
        <p style={{ margin: 0, color: C.text, fontSize: '13px', fontWeight: 700 }}>Money you added recently</p>
        <button type="button" onClick={loadPayments} aria-label="Refresh" style={{ ...btn, height: '32px', padding: '0 10px' }}><RefreshCw size={14} /></button>
      </div>
      <div style={{ ...section, padding: payments?.length ? '4px 14px' : '14px' }}>
        {!payments && <p style={{ margin: 0, color: C.text3, fontSize: '13px' }}>Loading…</p>}
        {payments && !payments.length && <div className="empty" style={{ margin: 0 }}><b>No changes yet</b><span>Money you add or remove for customers shows up here.</span></div>}
        {payments?.map((p, i) => (
          <div key={`${p.created_at}${i}`} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 0', borderTop: i ? `1px solid ${C.divider}` : 'none' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, color: C.text, fontSize: '13px', fontWeight: 600 }}>{p.phone}</p>
              <p style={{ margin: '2px 0 0', color: C.text3, fontSize: '11px' }}>{when(p.created_at)} · balance now {rupees(p.balance_after)}</p>
            </div>
            <span style={{ color: p.amount < 0 ? C.text2 : C.green, fontSize: '14px', fontWeight: 700 }}>{p.amount < 0 ? '−' : '+'}{rupees(Math.abs(p.amount))}</span>
          </div>
        ))}
      </div>
    </>
  )
}

// ── The sheet ────────────────────────────────────────────────────────────────
//   reason: optional line shown above the login form (e.g. why it opened)
export default function WalletPanel({ onClose, reason, onOpen }) {
  const w = useWallet()
  const plan = usePlan()
  const [history, setHistory] = useState(null)
  const [showAdd, setShowAdd] = useState(() => !!reason || !!loadPending())
  const [allHistory, setAllHistory] = useState(false)
  const adding = !!showAdd

  const loadHistory = useCallback(async () => {
    try { setHistory(await walletHistory()) } catch { setHistory([]) }
  }, [])

  useEffect(() => {
    if (w.user) { loadHistory(); refreshWallet().catch(() => {}) } else setHistory(null)
  }, [w.user, loadHistory])

  if (walletEnabled && w.ready && !w.user) return <AuthScreen reason={reason} onClose={onClose} />

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 350, background: 'rgba(14,18,32,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{ background: C.bg, borderRadius: '26px 26px 0 0', border: `1px solid ${C.border}`, borderBottom: 'none', width: '100%', maxWidth: '520px', maxHeight: '90dvh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: `1px solid ${C.divider}`, flexShrink: 0 }}>
          <p style={{ margin: 0, color: C.text, fontSize: '16px', fontWeight: 700 }}>Wallet</p>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', color: C.text3, cursor: 'pointer', display: 'flex' }}><X size={20} /></button>
        </div>

        <div style={{ overflowY: 'auto', padding: '14px 16px 24px' }}>
          {!walletEnabled && (
            <div style={section}>
              <p style={{ margin: 0, color: C.text2, fontSize: '13px', lineHeight: 1.5 }}>
                The wallet isn’t switched on yet, so Auto Collage is free for now.
              </p>
            </div>
          )}

          {walletEnabled && !w.ready && <p style={{ color: C.text3, fontSize: '13px' }}>Loading…</p>}

          

          {walletEnabled && w.ready && w.user && (
            <>
              <div className="wal-hero">
                <div className="wal-k">Wallet balance</div>
                <div className="wal-v">{w.balance == null ? '…' : rupees(w.balance)}</div>
                <div className="wal-sub">+91 {w.phone} · code {walletCode(w.user)}</div>
                {!adding && <button type="button" className="wal-add" onClick={() => setShowAdd(true)}><Plus size={17} /> Add money</button>}
              </div>

              <PlanCard plan={plan} onOpen={onOpen} />

              {reason && <div className="note warn" style={{ marginBottom: 12 }}>{reason}</div>}

              {adding && (
                paytmEnabled && showAdd !== 'manual' ? <PaytmTopUp onManual={() => setShowAdd('manual')} onClose={() => setShowAdd(false)} />
                : cashfreeEnabled && showAdd !== 'manual' ? <CashfreeTopUp onManual={() => setShowAdd('manual')} />
                : <AddMoney phone={w.phone} code={walletCode(w.user)} />
              )}

              {!w.user.user_metadata?.name && <NameNudge />}

              <div className="wal-head">
                <span>Activity</span>
                {history?.length > 6 && <button type="button" onClick={() => setAllHistory(v => !v)}>{allHistory ? 'Show less' : `See all (${history.length})`}</button>}
              </div>
              <History data={history && !allHistory ? history.slice(0, 6) : history} />

              
            </>
          )}
        </div>
      </div>
    </div>
  )
}
