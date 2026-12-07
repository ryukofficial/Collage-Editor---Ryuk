// Ryuk Creates — app shell: Home or Editor, plus the panels that slide up.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import toast from 'react-hot-toast'
import { X, LogOut, Crown, FolderOpen, Contact, Wallet, Shield, PlusSquare, MessageCircle, Store, Gem, Scissors } from 'lucide-react'
import Home from './Home.jsx'
import { useBack, Spinner } from './ui/Sheet.jsx'
import { useCollage } from './lib/store.js'
import { startStorage, rememberVersion, cleanUnusedUploads } from './lib/projects.js'
import { loadSkinIndex } from './lib/skins.js'
import { addUploads } from './lib/add.js'
import { persistStorage } from './lib/db.js'
import { useWallet, walletEnabled, finishCashfreeReturn, walletError, logOut } from './lib/wallet.js'

const Editor = lazy(() => import('./editor/Editor.jsx'))
const PickerSheet = lazy(() => import('./editor/PickerSheet.jsx'))
const AutoCollageSheet = lazy(() => import('./editor/AutoCollageSheet.jsx'))
const ArrangeSheet = lazy(() => import('./editor/ArrangeSheet.jsx'))
const CropSheet = lazy(() => import('./editor/CropSheet.jsx'))
const ProjectsSheet = lazy(() => import('./editor/ProjectsSheet.jsx'))
const ExportSheet = lazy(() => import('./export/ExportSheet.jsx'))
const BackgroundSheet = lazy(() => import('./editor/SmallSheets.jsx').then(m => ({ default: m.BackgroundSheet })))
const BannerSheet = lazy(() => import('./editor/SmallSheets.jsx').then(m => ({ default: m.BannerSheet })))
const CutSheet = lazy(() => import('./editor/ToolsSheets.jsx').then(m => ({ default: m.CutSheet })))
const WalletPanel = lazy(() => import('./components/WalletPanel.jsx'))
const AddSkinPanel = lazy(() => import('./components/AddSkinPanel.jsx'))
const UsersPanel = lazy(() => import('./components/UsersPanel.jsx'))
const PlansPage = lazy(() => import('./components/PlansPage.jsx'))
const RyukProfile = lazy(() => import('./components/RyukProfile/RyukProfile.jsx'))

// the older panels draw themselves; this adds the phone back button
function Legacy({ onClose, children }) { useBack(onClose); return children }

function Drawer({ onClose, open, admin }) {
  useBack(onClose)
  const wallet = useWallet()
  const go = (k, a) => { onClose(); setTimeout(() => open(k, a), 90) }
  const Item = ({ icon: I, title, sub, onClick, href, color }) => {
    const inner = <><span className="li-icon" style={color ? { color } : undefined}><I size={19} /></span><span className="grow"><span style={{ fontWeight: 700 }}>{title}</span><br /><span className="tiny muted">{sub}</span></span></>
    return href ? <a className="list-item" href={href} target="_blank" rel="noopener noreferrer">{inner}</a> : <button className="list-item" onClick={onClick}>{inner}</button>
  }
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <nav className="drawer">
        <div className="row" style={{ padding: '16px 14px 10px' }}>
          <div className="brand grow">Ryuk <b>Creates</b></div>
          <button className="icon-btn plain" onClick={onClose} aria-label="Close"><X size={19} /></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px' }}>
          <Item icon={FolderOpen} title="Projects & history" sub="Saved, recent, exports" onClick={() => go('projects')} />
          <Item icon={Contact} title="Ryuk Profile" sub="Profile showcase edit" onClick={() => go('profile')} />
          <Item icon={Scissors} title="Cut skins" sub="From a screenshot" onClick={() => go('cut')} />
          {walletEnabled && <Item icon={Wallet} title="Wallet" sub={wallet.user ? `Balance ₹${wallet.balance ?? '…'}` : 'Log in or create an account'} onClick={() => go('wallet')} />}
          {admin && <Item icon={Shield} title="Admin panel" sub="Users, wallets, activity" onClick={() => go('admin')} />}
          <Item icon={PlusSquare} title="Add skins / series" sub="Password protected" onClick={() => go('addskin')} />
          <div className="divider" />
          <Item icon={MessageCircle} title="Contact developer" sub="Chat on WhatsApp" href="https://wa.me/+918453899194" color="#8fb58f" />
          <Item icon={Store} title="Buy MLBB accounts" sub="WhatsApp channel" href="https://www.whatsapp.com/channel/0029Vb7BZhZ7oQhVBdxFo73a" color="#8fb58f" />
          {walletEnabled && <Item icon={Crown} title="Plans" sub="Unlimited Auto Collage & exports" onClick={() => go('plans')} color="#7b4dff" />}
          <Item icon={Gem} title="Recharge diamonds" sub="ryukgames.com" href="https://ryukgames.com" color="#d99a12" />
          {walletEnabled && wallet.user && (
            <>
              <div className="divider" />
              <Item icon={LogOut} title="Log out" sub={wallet.phone ? `+91 ${wallet.phone}` : 'This phone'} color="#c0353b"
                onClick={() => { if (window.confirm('Log out of your account on this phone?')) { onClose(); logOut().catch(() => {}) } }} />
            </>
          )}
        </div>
        <div className="tiny muted" style={{ textAlign: 'center', padding: 14 }}>Ryuk Creates © {new Date().getFullYear()}</div>
      </nav>
    </>
  )
}

export default function App() {
  const loaded = useCollage(s => s.loaded)
  const count = useCollage(s => s.items.length)
  const [screen, setScreen] = useState(null)           // 'home' | 'editor'
  const [sheets, setSheets] = useState([])             // stack: [{ k, a }]
  const [drawer, setDrawer] = useState(false)
  const wallet = useWallet()
  const taps = useRef({ n: 0, t: 0 })

  useEffect(() => {
    // after a refresh, come back to where the person was (home unless they were editing)
    startStorage().then(doc => {
      let last = null
      try { last = sessionStorage.getItem('rc-screen') } catch { /* */ }
      setScreen(last === 'editor' && doc?.items?.length ? 'editor' : 'home')
    })
    loadSkinIndex()
    persistStorage()
    setTimeout(cleanUnusedUploads, 8000)
    const keep = setInterval(rememberVersion, 120000)
    return () => clearInterval(keep)
  }, [])

  // back from a Cashfree payment (…/?cf_order=…): confirm it and add the money
  const cfDone = useRef(false)
  useEffect(() => {
    if (cfDone.current || !wallet.ready) return
    const q = new URLSearchParams(window.location.search)
    const orderId = q.get('cf_order')
    if (!orderId) return
    cfDone.current = true
    q.delete('cf_order')
    window.history.replaceState(null, '', window.location.pathname + (q.toString() ? `?${q}` : '') + window.location.hash)
    if (!wallet.user) { toast.error('Log in to see your payment.'); return }
    const t = toast.loading('Checking your payment…')
    finishCashfreeReturn(orderId)
      .then(out => {
        if (out.paid) toast.success(out.credited === false ? 'Payment already added to your wallet.' : 'Payment received. Money added to your wallet!', { id: t, duration: 5000 })
        else if (out.status === 'PENDING') toast('Payment not confirmed yet. If you paid, the money is added automatically once your bank confirms.', { id: t, duration: 7000 })
        else toast.error('The payment was not completed. No money was taken.', { id: t, duration: 6000 })
      })
      .catch(err => toast.error(walletError(err), { id: t }))
  }, [wallet.ready, wallet.user])

  const open = useCallback((k, a) => setSheets(s => [...s, { k, a }]), [])
  const closeTop = useCallback(k => setSheets(s => (k ? s.filter(x => x.k !== k) : s.slice(0, -1))), [])
  const goEditor = () => setScreen('editor')
  useEffect(() => { if (screen) try { sessionStorage.setItem('rc-screen', screen) } catch { /* */ } }, [screen])

  // a new collage from Home: once skins are added, show the editor
  const prevCount = useRef(count)
  useEffect(() => { if (count > prevCount.current && screen === 'home') setScreen('editor'); prevCount.current = count }, [count, screen])
  // get the editor ready in the background once the home page is showing
  useEffect(() => { if (screen === 'home') { const t = setTimeout(() => import('./editor/Editor.jsx').catch(() => {}), 2500); return () => clearTimeout(t) } }, [screen])

  // the admin goes straight to the admin panel after logging in (once per visit)
  useEffect(() => {
    if (!wallet.admin) return
    try { if (sessionStorage.getItem('admin-opened')) return; sessionStorage.setItem('admin-opened', '1') } catch { /* private mode: still open it */ }
    setSheets(s => (s.some(x => x.k === 'admin') ? s : [...s.filter(x => x.k !== 'wallet'), { k: 'admin' }]))
  }, [wallet.admin])

  const upload = async files => {
    if (!files.length) return
    const t = toast.loading('Adding pictures…')
    const added = await addUploads(files, n => toast.loading(`Adding pictures… ${n}/${files.length}`, { id: t }))
    toast.success(`Added ${added.length} picture${added.length === 1 ? '' : 's'}`, { id: t })
  }

  // ryukcreates.shop/admin: open the admin panel (or the login first).
  // Only admin accounts get in; the database checks it on every action.
  const adminLink = useRef(window.location.pathname.replace(/\/+$/, '') === '/admin')
  useEffect(() => {
    if (!adminLink.current || !wallet.ready) return
    adminLink.current = false
    window.history.replaceState(null, '', '/' + window.location.search + window.location.hash)
    // nothing tells a visitor this exists: logged out → the normal login page, other accounts → nothing
    if (wallet.admin) open('admin')
    else if (walletEnabled && !wallet.user) open('wallet')
  }, [wallet.ready, wallet.admin, open])

  // admin: tap the name 3 times (only admin accounts get in)
  const onBrand = () => {
    const now = Date.now(), t = taps.current
    t.n = now - t.t < 700 ? t.n + 1 : 1; t.t = now
    if (t.n >= 3) {
      t.n = 0
      if (wallet.admin) open('admin')               // everyone else: nothing happens
    }
  }

  const renderSheet = ({ k, a }, i) => {
    const close = () => closeTop(k)
    const toWallet = reason => open('wallet', reason)
    switch (k) {
      case 'picker': return <PickerSheet key={i} onClose={close} startTab={a || 'heroes'} />
      case 'auto': return <AutoCollageSheet key={i} onClose={close} onOpenWallet={toWallet} />
      case 'arrange': return <ArrangeSheet key={i} onClose={close} />
      case 'crop': return <CropSheet key={i} item={a} onClose={close} />
      case 'projects': return <ProjectsSheet key={i} onClose={close} onOpened={goEditor} />
      case 'export': return <ExportSheet key={i} onClose={close} onOpenWallet={toWallet} />
      case 'background': return <BackgroundSheet key={i} onClose={close} />
      case 'banner': return <BannerSheet key={i} onClose={close} onRyukProfile={() => open('profile')} />
      case 'cut': return <CutSheet key={i} onClose={close} onAdded={goEditor} />
      case 'wallet': return <Legacy key={i} onClose={close}><WalletPanel onClose={close} reason={a} onOpen={k => { close(); setTimeout(() => open(k), 60) }} /></Legacy>
      case 'admin': return <Legacy key={i} onClose={close}><UsersPanel onClose={close} /></Legacy>
      case 'users': return <Legacy key={i} onClose={close}><UsersPanel onClose={close} /></Legacy>
      case 'plans': return <Legacy key={i} onClose={close}><PlansPage onClose={close} open={open} /></Legacy>
      case 'addskin': return <Legacy key={i} onClose={close}><AddSkinPanel onClose={close} /></Legacy>
      case 'profile': return <Legacy key={i} onClose={close}><RyukProfile onClose={close} onOpenWallet={toWallet} /></Legacy>
      default: return null
    }
  }

  if (!loaded || !screen) return <div className="app"><div className="center-fill"><Spinner size={30} /></div></div>

  return (
    <>
      {screen === 'home'
        ? <Home open={open} onContinue={goEditor} onMenu={() => setDrawer(true)} onUpload={upload} onBrand={onBrand} />
        : <Suspense fallback={<div className="app"><div className="center-fill"><Spinner size={30} /></div></div>}><Editor open={open} onHome={() => { rememberVersion(); setScreen('home') }} /></Suspense>}
      {drawer && <Drawer onClose={() => setDrawer(false)} open={open} admin={wallet.admin} />}
      <Suspense fallback={<div className="sheet-backdrop"><Spinner size={30} /></div>}>
        {sheets.map(renderSheet)}
      </Suspense>
      <Toaster position="top-center" toastOptions={{ className: 'toast', duration: 3000 }} containerStyle={{ zIndex: 9999, top: 72 }} />
    </>
  )
}
