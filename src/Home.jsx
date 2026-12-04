// Home: start a collage in one tap.
import { RYUK_GAMES_URL, useRyukGames } from './lib/ryukGames.js'
import StoreBanners from './components/StoreBanners.jsx'
import AutoCollageHowTo from './editor/AutoCollageHowTo.jsx'
import { useEffect, useRef, useState } from 'react'
import { Menu, ScanSearch, Plus, Layers, Upload, Contact, FolderOpen, Scissors, Wallet, ChevronRight, Gem, CalendarCheck, Crown, Globe } from 'lucide-react'
const DEAL_ICONS = { gem: Gem, calendar: CalendarCheck, crown: Crown, globe: Globe }
import { useCollage } from './lib/store.js'
import { makeThumb } from './lib/projects.js'
import { loadThumb } from './lib/images.js'
import { useWallet, walletEnabled, AUTO_COLLAGE_PRICE } from './lib/wallet.js'

export default function Home({ open, onContinue, onMenu, onUpload, onBrand }) {
  const { deals, banners } = useRyukGames()
  const items = useCollage(s => s.items)
  const bg = useCollage(s => s.bg)
  const name = useCollage(s => s.name)
  const wallet = useWallet()
  const [thumb, setThumb] = useState(null)
  const file = useRef(null)

  useEffect(() => {
    if (!items.length) { setThumb(null); return }
    items.slice(0, 64).forEach(loadThumb)
    const t = setTimeout(() => makeThumb(items, bg).then(setThumb), 900)
    return () => clearTimeout(t)
  }, [items, bg])

  const tiles = [
    { icon: Plus, title: 'Pick skins', sub: 'By hero', color: '#2f6bff', on: () => open('picker', 'heroes') },
    { icon: Layers, title: 'By tier', sub: 'Legend, Grand, series…', color: '#d99a12', on: () => open('picker', 'tiers') },
    { icon: Upload, title: 'Upload', sub: 'Your own pictures', color: '#0fa37f', on: () => file.current.click() },
    { icon: Contact, title: 'Ryuk Profile', sub: 'Profile showcase edit', color: '#7b4dff', on: () => open('profile') },
    { icon: Scissors, title: 'Cut skins', sub: 'From a screenshot', color: '#e5484d', on: () => open('cut') },
  ]

  return (
    <div className="app">
      <div className="topbar">
        <button className="icon-btn" onClick={onMenu} aria-label="Menu"><Menu size={20} /></button>
        <div className="brand grow" onClick={onBrand}>Ryuk <b>Creates</b></div>
        {walletEnabled && (
          <button className="wallet-pill" onClick={() => open('wallet')}>
            <Wallet size={16} color="var(--accent)" />{wallet.user ? `₹${wallet.balance ?? '…'}` : 'Log in'}
          </button>
        )}
      </div>

      <div className="home">
        <div className="home-wrap">
          {items.length > 0 && (
            <button className="card row" onClick={onContinue} style={{ width: '100%', padding: 12, marginBottom: 14, textAlign: 'left' }}>
              <div style={{ width: 62, height: 62, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)', flexShrink: 0 }}>{thumb && <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div>
              <div className="grow"><div className="h3">Continue editing</div><div className="small muted">{name || 'My collage'} · {items.length} skins</div></div>
              <ChevronRight size={20} className="muted" />
            </button>
          )}

          <button className="hero-card" onClick={() => open('auto')}>
            <div className="tiles">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>
            <div className="hero-copy">
              <span className="badge" style={{ marginBottom: 12, background: 'rgba(255,255,255,.12)', color: '#fff' }}><ScanSearch size={12} style={{ marginRight: 5 }} /> AUTO COLLAGE{walletEnabled ? ` · from ₹${AUTO_COLLAGE_PRICE}` : ''}</span>
              <div className="h1" style={{ maxWidth: 280, color: '#fff' }}>Your whole collection,<br /><span style={{ color: '#7fa6ff' }}>one collage.</span></div>
              <div className="small" style={{ color: '#aab3c5', marginTop: 8, maxWidth: 300 }}>Upload skin screenshots — every skin is found, sorted by tier and laid out for you.</div>
              <span className="hero-cta"><Upload size={18} /> Upload screenshots</span>
            </div>
          </button>

          <div style={{ marginTop: 14 }}><AutoCollageHowTo open sub="Capture your Owned skins like this, then tap Upload screenshots above." /></div>

          <div className="tile-grid">
            {tiles.map(t => (
              <button key={t.title} className="tile" onClick={t.on}>
                <span className="ti" style={{ background: `${t.color}22`, color: t.color }}><t.icon size={21} /></span>
                <span><span className="h3">{t.title}</span><br /><span className="small muted">{t.sub}</span></span>
              </button>
            ))}
          </div>

          <button className="list-item card" style={{ marginTop: 12 }} onClick={() => open('projects')}>
            <span className="li-icon"><FolderOpen size={19} /></span>
            <span className="grow"><span className="h3">Projects & history</span><br /><span className="small muted">Saved collages, recent versions, exports</span></span>
            <ChevronRight size={18} className="muted" />
          </button>

          <section className="rg">
            <a className="rg-card" href={RYUK_GAMES_URL} target="_blank" rel="noopener noreferrer">
              <span className="rg-row">
                <img className="rg-logo" src="/rg/logo-mark.svg" alt="" width="44" height="44" />
                <span className="rg-name">
                  <span className="rg-title">Ryuk Games</span>
                  <span className="rg-tag">Our top-up store</span>
                </span>
              </span>
              <span className="rg-sub">MLBB Diamonds, Weekly Pass, Magic Chess and more, delivered to your game ID in seconds. Pay by UPI.</span>
              <span className="rg-btn">Visit Ryuk Games <ChevronRight size={17} /></span>
            </a>
            {banners.length > 0 && <StoreBanners items={banners} />}
            <div className="rg-deals">
              <div className="rg-head"><span>Ryuk Games deals</span><a href={RYUK_GAMES_URL} target="_blank" rel="noopener noreferrer">See all <ChevronRight size={14} /></a></div>
              <div className="rg-grid">
                {deals.map(d => {
                  const Icon = DEAL_ICONS[d.icon] || Gem
                  return (
                    <a key={d.title + d.sub} className="rg-deal" href={d.url} target="_blank" rel="noopener noreferrer">
                      <span className="rg-ic">{d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Icon size={20} />}</span>
                      <span className="rg-dt">
                        <span className="rg-dn">{d.title}</span>
                        {d.sub && <span className="rg-ds">{d.sub}</span>}
                        <span className="rg-dp">{d.price || 'Top up'}</span>
                      </span>
                    </a>
                  )
                })}
              </div>
            </div>
          </section>

          <p className="tiny muted" style={{ textAlign: 'center', marginTop: 22 }}>Unlimited skins · full quality export · works on weak internet</p>

          <footer className="site-foot">
            <nav>
              <a href="https://ryukgames.com" target="_blank" rel="noopener noreferrer">Ryuk Games</a>
              <span aria-hidden="true">·</span>
              <a href="https://wa.me/+918453899194" target="_blank" rel="noopener noreferrer">Contact</a>
            </nav>
            <nav className="site-foot-legal">
              <a href="/about.html">About</a><a href="/contact.html">Contact us</a><a href="/terms.html">Terms</a>
              <a href="/privacy.html">Privacy</a><a href="/refunds.html">Refunds</a><a href="/delivery.html">Delivery</a>
            </nav>
            <div>Operated by Ryuk Official Store · Haflong, Assam · <a href="mailto:ryukofficialstore@gmail.com">ryukofficialstore@gmail.com</a></div>
            <div>© {new Date().getFullYear()} Ryuk Creates · Not affiliated with Moonton</div>
          </footer>
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { onUpload([...e.target.files]); e.target.value = '' }} />
    </div>
  )
}
