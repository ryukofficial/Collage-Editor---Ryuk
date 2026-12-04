// Ryuk Games (our top-up store) on the Ryuk Creates home page.
// The deals come live from the store (ryukgames.com/api/showcase), so the
// pictures and prices always match it. If the store can't be reached, the
// simple tiles below are shown instead.
import { useEffect, useState } from 'react'

export const RYUK_GAMES_URL = 'https://ryukgames.com'
const SHOWCASE = `${RYUK_GAMES_URL}/api/showcase`

export const FALLBACK_DEALS = [
  { title: 'MLBB Diamonds', sub: 'Instant to your game ID', url: RYUK_GAMES_URL, icon: 'gem' },
  { title: 'Weekly Diamond Pass', sub: 'Mobile Legends', url: RYUK_GAMES_URL, icon: 'calendar' },
  { title: 'Magic Chess: Go Go', sub: 'Small packs', url: RYUK_GAMES_URL, icon: 'crown' },
  { title: 'Other regions', sub: 'PH · ID · MY · SG · RU · TR', url: RYUK_GAMES_URL, icon: 'globe' },
]

const safeUrl = u => (typeof u === 'string' && /^https:\/\/(www\.)?ryukgames\.com\//.test(u) ? u : null)
const rupees = n => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

let cache = null, bannerCache = [], weeklyCache = null
async function loadDeals() {
  if (cache) return cache
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 6000)
  try {
    const r = await fetch(SHOWCASE, { signal: ctrl.signal })
    if (!r.ok) return null
    const data = await r.json()
    const out = []
    for (const g of data?.games || []) {
      const url = safeUrl(g.url); if (!url || typeof g.name !== 'string') continue
      out.push({ title: g.name.slice(0, 40), sub: String(g.note || '').slice(0, 40), price: g.from ? `from ${rupees(g.from)}` : '', image: safeUrl(g.image), url })
      if (g.weekly && g.weekly.price) out.push({ title: String(g.weekly.name || 'Weekly Diamond Pass').slice(0, 40), sub: g.name.slice(0, 40), price: rupees(g.weekly.price), image: safeUrl(g.weekly.image) || safeUrl(g.image), url })
    }
    bannerCache = (data?.banners || []).map(b => ({
      image: safeUrl(b.mobileImage) || safeUrl(b.image), url: safeUrl(b.url) || RYUK_GAMES_URL,
      title: b.ownText ? '' : String(b.title || '').slice(0, 60), subtitle: b.ownText ? '' : String(b.subtitle || '').slice(0, 140),
    })).filter(b => b.image).slice(0, 6)
    // the Weekly Diamond Pass of the first game that sells one (live price)
    const wg = (data?.games || []).find(g => g?.weekly?.price && safeUrl(g.url))
    weeklyCache = wg ? { price: rupees(wg.weekly.price), url: safeUrl(wg.url), image: safeUrl(wg.weekly.image) || safeUrl(wg.image) } : null
    cache = out.slice(0, 6)
    return cache.length ? cache : null
  } catch { return null } finally { clearTimeout(t) }
}

export function useRyukGames() {
  const [state, setState] = useState({ deals: cache, banners: bannerCache, weekly: weeklyCache })
  useEffect(() => { let on = true; loadDeals().then(d => { if (on) setState({ deals: d, banners: bannerCache, weekly: weeklyCache }) }); return () => { on = false } }, [])
  return { deals: state.deals || FALLBACK_DEALS, banners: state.banners, weekly: state.weekly }
}
