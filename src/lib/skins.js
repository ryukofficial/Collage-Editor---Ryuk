// The skin library: every hero and skin (skins.json) and where each skin's
// picture is. The picture list is made when the website is built
// (public/skin-index.json), so phones never wait on the GitHub API.
import skinsData from '../../skins.json'
import { ASSET_REPOS, cdnUrl } from './skinIndex.js'
import { applyLiveSkin } from './skinSeries.js'
import { norm } from '../scan/match.js'

export const HEROES = skinsData
export const TIERS = ['Legend', 'Grand', 'Exquisite', 'Deluxe', 'Exceptional', 'Starlight', 'Epic']
export const TIER_STYLE = {
  Legend:      { color: '#d9b66f', icon: '👑' },
  Grand:       { color: '#b7a0c4', icon: '💜' },
  Exquisite:   { color: '#93b4c4', icon: '💎' },
  Deluxe:      { color: '#93bf9f', icon: '✨' },
  Exceptional: { color: '#d3c07f', icon: '⭐' },
  Starlight:   { color: '#a9b0cc', icon: '🌟' },
  Epic:        { color: '#c79db6', icon: '🔮' },
}

export const skinId = (heroId, skinName) => `${heroId}__${skinName}`

// Every skin as a flat list: { id, heroId, heroName, skinName, tier, hay }
export const ALL_SKINS = []
for (const hero of HEROES) {
  for (const skin of hero.skins || []) {
    ALL_SKINS.push({
      id: skinId(hero.id, skin.name), heroId: hero.id, heroName: hero.name,
      skinName: skin.name, tier: skin.tier || '', file: skin.file || '', hay: norm(`${hero.name} ${skin.name}`),
    })
  }
}
export const SKIN_BY_ID = new Map(ALL_SKINS.map(s => [s.id, s]))

// Tier changes made in the admin panel on this device (until published)
export function tierOverrides() {
  try { return JSON.parse(localStorage.getItem('mlbb_tiers') || '{}') } catch { return {} }
}

// ── picture index ────────────────────────────────────────────────────────────
let index = null            // { "heroId__Skin": "owner/repo/file" }
let indexPromise = null
// ── skins added after this version was built ─────────────────────────────────
// "Add skins" saves to skins.json on GitHub without rebuilding the website.
// The latest list is read here (GitHub keeps it cached for 5 minutes), so new
// skins, tiers and series show up without a new deploy.
const LIVE_CATALOG = 'https://raw.githubusercontent.com/ryukofficial/Collage-Editor---Ryuk/refs/heads/main/skins.json'
export let catalogVersion = 0
async function loadLiveCatalog() {
  try {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 6000)
    const r = await fetch(`${LIVE_CATALOG}?v=${Math.floor(Date.now() / 300e3)}`, { signal: ctrl.signal }).finally(() => clearTimeout(t))
    if (!r.ok) return
    const live = await r.json()
    if (!Array.isArray(live)) return
    let changed = 0
    for (const lh of live) {
      if (!lh || typeof lh.id !== 'string' || typeof lh.name !== 'string' || !Array.isArray(lh.skins)) continue
      let hero = HEROES.find(h => h.id === lh.id)
      if (!hero) { hero = { id: lh.id, name: lh.name, skins: [] }; HEROES.push(hero) }
      for (const ls of lh.skins) {
        if (!ls || typeof ls.name !== 'string' || ls.name.length > 80) continue
        const id = skinId(hero.id, ls.name)
        const cur = hero.skins.find(x => x.name === ls.name)
        if (!cur) {
          const skin = { name: ls.name, tier: String(ls.tier || '') }
          if ('series' in ls) skin.series = String(ls.series || '')
          if (ls.file) skin.file = String(ls.file)
          hero.skins.push(skin)
          const flat = { id, heroId: hero.id, heroName: hero.name, skinName: skin.name, tier: skin.tier, file: skin.file || '', hay: norm(`${hero.name} ${skin.name}`) }
          ALL_SKINS.push(flat); SKIN_BY_ID.set(id, flat)
          applyLiveSkin(hero.id, skin); changed++
        } else if ((ls.tier || '') !== (cur.tier || '') || ('series' in ls && (ls.series || '') !== (cur.series || ''))) {
          cur.tier = String(ls.tier || '')
          if ('series' in ls) cur.series = String(ls.series || '')
          const flat = SKIN_BY_ID.get(id); if (flat) flat.tier = cur.tier
          applyLiveSkin(hero.id, cur); changed++
        }
      }
    }
    if (changed) catalogVersion++
  } catch { /* offline or blocked: the built-in list is used */ }
}

export function loadSkinIndex() {
  if (index) return Promise.resolve(index)
  if (!indexPromise) {
    const live = loadLiveCatalog()
    indexPromise = fetch('/skin-index.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(async data => {
        index = data?.index || {}
        await live
        // skins added after the last build: look for their pictures now
        // (waits at most ~4 s, the rest keep loading in the background)
        const missing = ALL_SKINS.filter(s => !index[s.id])
        if (missing.length && missing.length < 150) {
          const all = Promise.all(missing.map(s => probe(s).catch(() => null)))
          await Promise.race([all, new Promise(r => setTimeout(r, 4000))])
        }
        return index
      })
  }
  return indexPromise
}

// the picture file names a skin may have, in the order they're tried
function candidates(s) {
  const names = []
  if (s.file) names.push(s.file)
  names.push(`${s.heroName} ${s.skinName}`)
  return names.flatMap(n => ['jpg', 'png', 'webp'].map(ext => `${n}.${ext}`))
}
async function probe(s) {
  for (const repo of ASSET_REPOS) {
    for (const file of candidates(s)) {
      const url = cdnUrl(repo, file)
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 8000)
      try {
        const r = await fetch(url, { method: 'HEAD', signal: ctrl.signal })
        if (r.ok) { index[s.id] = `${repo}/${file}`; return { url, file } }
      } catch { /* offline: try the next */ } finally { clearTimeout(t) }
    }
  }
  return null
}

export const skinIndexReady = () => !!index

// "ryukofficial/mlbb-assets/Aamon Soul Reaver.jpg" → { url, file }
function fromEntry(entry) {
  const at = entry.indexOf('/', entry.indexOf('/') + 1)
  const repo = entry.slice(0, at), file = entry.slice(at + 1)
  return { url: cdnUrl(repo, file), file }
}

// Picture of a skin, or null when the library has none (after loadSkinIndex()).
export function skinPicture(id) {
  const entry = index?.[id]
  return entry ? fromEntry(entry) : null
}

// For skins added after the last build: try the usual file names directly.
export async function findSkinPicture(id) {
  await loadSkinIndex()
  const known = skinPicture(id)
  if (known) return known
  const s = SKIN_BY_ID.get(id)
  return s ? probe(s) : null
}

// Library file name of a picture URL (the Ryuk effect uses it to find the logo).
export function libraryFile(url) {
  const m = /^https:\/\/raw\.githubusercontent\.com\/ryukofficial\/mlbb-assets(?:-\d+)?\/(?:refs\/heads\/)?main\/([^?#]+)$/.exec(String(url || ''))
  if (!m) return null
  try { return decodeURIComponent(m[1]) } catch { return null }
}

// Search by hero and/or skin name ("gus cosmic", "starhawk")
export function searchSkins(query, limit = 40) {
  const words = norm(query).split(' ').filter(Boolean)
  if (!words.length) return []
  const out = []
  for (const s of ALL_SKINS) {
    if (words.every(w => s.hay.includes(w))) { out.push(s); if (out.length >= limit) break }
  }
  return out
}

// The library skin of a collage item, also for collages saved before a skin
// was renamed (e.g. "Ling — Ghosmo" is now "Ling — Cosmo Guard"): found by
// the item's picture file, then by its name.
const RENAMED = { 'ling__Ghosmo': 'ling__Cosmo Guard', 'chou__10th Anniversary': "chou__Starforger's Glory", 'gusion__KOF': "gusion__K'", 'zilong__1000083608': 'zilong__Ascendant of Flame' }
export function itemSkinId(it) {
  if (!it) return null
  if (it.skin && SKIN_BY_ID.has(it.skin)) return it.skin
  if (it.skin && RENAMED[it.skin]) return RENAMED[it.skin]
  if (it.key && index) {
    for (const [id, entry] of Object.entries(index)) if (entry.endsWith(`/${it.key}`) && SKIN_BY_ID.has(id)) return id
  }
  const m = /^(.+?) — (.+)$/.exec(it.name || '')
  if (m) {
    const s = ALL_SKINS.find(x => x.heroName.toLowerCase() === m[1].toLowerCase() && x.skinName.toLowerCase() === m[2].toLowerCase())
    if (s) return s.id
  }
  return null
}
