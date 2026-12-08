// Home: start a collage in one tap.
import { RYUK_GAMES_URL, useRyukGames } from './lib/ryukGames.js'
import StoreBanners from './components/StoreBanners.jsx'
import AutoCollageHowTo from './editor/AutoCollageHowTo.jsx'
import { useEffect, useRef, useState } from 'react'
import { Menu, ScanSearch, Plus, Layers, Upload, Contact, FolderOpen, Scissors, Wallet, ChevronRight, Crown, Home, LayoutGrid } from 'lucide-react'
import { useCollage } from './lib/store.js'
import { makeThumb } from './lib/projects.js'
import { loadThumb } from './lib/images.js'
import { useWallet, walletEnabled, AUTO_COLLAGE_PRICE, usePlan, activePlan, PLANS } from './lib/wallet.js'

export default function HomeScreen({ open, onContinue, onMenu, onUpload, onBrand }) {
  const myPlan = activePlan(usePlan())
  const { banners, weekly } = useRyukGames()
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
      <div className="home">
        <div className="topbar float">
          <button className="icon-btn" onClick={onMenu} aria-label="Menu"><Menu size={20} /></button>
          <div className="brand grow" onClick={onBrand}>Ryuk <b>Creates</b></div>
          {walletEnabled && (
            <button className="wallet-pill" onClick={() => open('wallet')}>
              <Wallet size={16} color="var(--accent)" />{wallet.user ? `₹${wallet.balance ?? '…'}` : 'Log in'}
            </button>
          )}
        </div>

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
              <div className="small" style={{ color: '#aab3c5', marginTop: 8, maxWidth: '52%' }}>Upload skin screenshots — every skin is found, sorted by tier and laid out for you.</div>
              <span className="hero-cta"><Upload size={18} /> Upload screenshots</span>
            </div>
          </button>

          <div className="tile-grid">
            {tiles.map(t => (
              <button key={t.title} className="tile" onClick={t.on}>
                <span className="ti" style={{ background: `${t.color}22`, color: t.color }}><t.icon size={21} /></span>
                <span><span className="h3">{t.title}</span><br /><span className="small muted">{t.sub}</span></span>
              </button>
            ))}
          </div>

          {walletEnabled && (
            <button className="plan-promo" onClick={() => open('plans')}>
              <span className="plan-promo-icon"><Crown size={20} /></span>
              <span className="grow">
                <span className="plan-promo-t">{myPlan ? `${PLANS[myPlan].name} plan is on` : 'Go unlimited'}</span>
                <span className="plan-promo-s">{myPlan ? 'Tap to see days left and your devices' : 'Unlimited Auto Collage & exports · from ₹199/week'}</span>
              </span>
              <ChevronRight size={18} />
            </button>
          )}

          <button className="list-item card" style={{ marginTop: 12 }} onClick={() => open('projects')}>
            <span className="li-icon"><FolderOpen size={19} /></span>
            <span className="grow"><span className="h3">Projects & history</span><br /><span className="small muted">Saved collages, recent versions, exports</span></span>
            <ChevronRight size={18} className="muted" />
          </button>

          <div style={{ marginTop: 10 }}><AutoCollageHowTo open={false} sub="Capture your Owned skins like this, then tap Upload screenshots at the top." /></div>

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
            <a className="rg-weekly" href={weekly?.url || RYUK_GAMES_URL} target="_blank" rel="noopener noreferrer">
              <span className="rg-wic"><img src="/rg/weekly.webp" alt="" loading="lazy" width="240" height="240" /></span>
              <span className="grow"><span className="rg-wt">Weekly Diamond Pass</span><span className="rg-ws">Mobile Legends · Ryuk Games</span></span>
              <span className="rg-wp">{weekly?.price || 'See price'}</span>
              <ChevronRight size={17} className="muted" />
            </a>
          </section>

          <section className="about" aria-labelledby="about-h">
            <h2 id="about-h" className="about-h">How Ryuk Creates works</h2>
            <p className="about-lead">Ryuk Creates turns your Mobile Legends skin collection into one clean picture you can share or use to sell your account.</p>
            <ol className="about-steps">
              <li><b>Take screenshots</b><span>In the game, open Collection → Skins and screenshot every page.</span></li>
              <li><b>Upload them to Auto Collage</b><span>Every skin name is read for you and matched to its picture. Scanning is free.</span></li>
              <li><b>Check and add</b><span>Untick anything wrong, then add the skins to your collage. You only pay at this step.</span></li>
              <li><b>Arrange and export</b><span>Sort by tier, hero or series, change the layout and background, then save it as a full-quality picture — free, or in a Ryuk style.</span></li>
            </ol>
            <div className="about-grid">
              <div><b>Pick skins</b><span>Build a collage by hand, hero by hero or tier by tier — no screenshots needed.</span></div>
              <div><b>Ryuk Profile</b><span>A profile showcase made from your profile, stats and skin screenshots.</span></div>
              <div><b>Cut skins</b><span>Cut skin pictures out of a single screenshot.</span></div>
              <div><b>Projects</b><span>Your collages are saved on this phone so you can come back and edit them.</span></div>
            </div>
            <h3 className="about-h3">Prices</h3>
            <ul className="about-prices">
              <li><span>Making a collage and full-quality PNG export</span><b>Free</b></li>
              <li><span>Auto Collage, when you add the skins</span><b>₹10 up to 200 skins, max ₹40</b></li>
              <li><span>Export in a Ryuk style (Dark / Classic)</span><b>from ₹20</b></li>
              <li><span>Ryuk Profile HD export</span><b>₹10</b></li>
            </ul>
            <p className="about-note">Payments come from your wallet. Log in with your phone number, add money, and the balance stays on your account. Need help? Use “Contact” below.</p>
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

      {/* the bending-light part of the glass (Chrome / Android); other browsers just blur */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="lg-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="7" result="n" />
          <feGaussianBlur in="n" stdDeviation="3" result="nb" />
          <feDisplacementMap in="SourceGraphic" in2="nb" scale="28" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <nav className="tabbar" aria-label="Main">
        <span className="tabbar-glow" aria-hidden="true" />
        <button className="tab on" aria-current="page"><Home size={22} strokeWidth={2} /><span>Home</span></button>
        <button className="tab" onClick={onContinue}><LayoutGrid size={22} strokeWidth={2} /><span>Collage</span></button>
        {walletEnabled && <button className="tab" onClick={() => open('plans')}><Crown size={22} strokeWidth={2} /><span>Plans</span></button>}
        {walletEnabled && <button className="tab" onClick={() => open('wallet')}><Wallet size={22} strokeWidth={2} /><span>Wallet</span></button>}
      </nav>
    </div>
  )
}
