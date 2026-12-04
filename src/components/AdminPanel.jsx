import { useState, useMemo } from 'react'
import skinsData from '../../skins.json'
import { adminSaveTiers } from '../lib/wallet.js'

const TIERS = ['Legend', 'Grand', 'Exquisite', 'Deluxe', 'Exceptional', 'Elite', 'Basic', 'Common']

const TIER_COLORS = {
  Legend:      { bg: '#fff3d6', border: '#f0b429', text: '#8a5a00' },
  Grand:       { bg: '#ffe1e1', border: '#e5484d', text: '#a3242a' },
  Exquisite:   { bg: '#efe4ff', border: '#8e4ec6', text: '#5b2ca0' },
  Deluxe:      { bg: '#e3ecff', border: '#3e63dd', text: '#2348a8' },
  Exceptional: { bg: '#e3f5ee', border: '#12a37a', text: '#0b6b4f' },
  Common:      { bg: '#eceef1', border: '#8a929c', text: '#3d444d' },
  '':          { bg: '#f1f2f5', border: '#d5d9df', text: '#5b636e' },
}


// Starts from the tiers already published in skins.json, then applies any
// unpublished changes saved on this device.
function loadSaved() {
  const base = {}
  for (const hero of skinsData) for (const skin of hero.skins) if (skin.tier) base[`${hero.id}__${skin.name}`] = skin.tier
  try {
    const raw = localStorage.getItem('mlbb_tiers')
    return { ...base, ...(raw ? JSON.parse(raw) : {}) }
  } catch { return base }
}

export default function AdminPanel({ onClose, onTab }) {
  const [assignments, setAssignments] = useState(loadSaved)
  const [search, setSearch] = useState('')
  const [filterTier, setFilterTier] = useState('All')
  const [filterHero, setFilterHero] = useState('')
  const [saved, setSaved] = useState(false)
  const [selected, setSelected] = useState(new Set())
  const [bulkMode, setBulkMode] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publishStatus, setPublishStatus] = useState(null)

  const allSkins = useMemo(() => {
    const list = []
    for (const hero of skinsData) {
      for (const skin of hero.skins) {
        list.push({ heroId: hero.id, heroName: hero.name, skinName: skin.name })
      }
    }
    return list
  }, [])

  const filtered = useMemo(() => {
    return allSkins.filter(s => {
      const q = search.toLowerCase()
      const matchSearch = !q ||
        s.skinName.toLowerCase().includes(q) ||
        s.heroName.toLowerCase().includes(q)
      const key = `${s.heroId}__${s.skinName}`
      const tier = assignments[key] || ''
      const matchTier = filterTier === 'All' || tier === filterTier ||
        (filterTier === 'Unassigned' && !tier)
      const matchHero = !filterHero || s.heroId === filterHero
      return matchSearch && matchTier && matchHero
    })
  }, [allSkins, search, filterTier, filterHero, assignments])

  const save = (next) => {
    localStorage.setItem('mlbb_tiers', JSON.stringify(next))
    setAssignments(next)
  }

  const setTier = (heroId, skinName, tier) => {
    const key = `${heroId}__${skinName}`
    const next = { ...assignments, [key]: tier }
    save(next)
  }

  const bulkAssign = (tier) => {
    const next = { ...assignments }
    selected.forEach(key => { next[key] = tier })
    save(next)
    setSelected(new Set())
  }

  const toggleSelect = (key) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const selectAll = () => {
    setSelected(new Set(filtered.map(s => `${s.heroId}__${s.skinName}`)))
  }

  const clearSelection = () => setSelected(new Set())

  const handleExport = () => {
    const updated = skinsData.map(hero => ({
      ...hero,
      skins: hero.skins.map(skin => ({
        ...skin,
        tier: assignments[`${hero.id}__${skin.name}`] || '',
      }))
    }))
    const blob = new Blob([JSON.stringify(updated, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'skins.json'
    a.click()
    URL.revokeObjectURL(url)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  // Saves the tiers into skins.json on GitHub. The GitHub token lives only on the
  // server (/api/admin-save-tiers), which also checks that you are an admin.
  const handlePublish = async () => {
    setPublishing(true)
    setPublishStatus(null)
    try {
      const tiers = {}
      for (const hero of skinsData) for (const skin of hero.skins) {
        const k = `${hero.id}__${skin.name}`
        // keep the tier already in skins.json unless you changed it here
        tiers[k] = Object.prototype.hasOwnProperty.call(assignments, k) ? assignments[k] : (skin.tier || '')
      }
      await adminSaveTiers(tiers)
      setPublishStatus('success')
    } catch (e) {
      console.error('[admin] publish failed', e?.message)
      setPublishStatus('error')
    }
    setPublishing(false)
    setTimeout(() => setPublishStatus(null), 3000)
  }

  const stats = useMemo(() => {
    const counts = { Unassigned: 0 }
    TIERS.forEach(t => counts[t] = 0)
    for (const s of allSkins) {
      const tier = assignments[`${s.heroId}__${s.skinName}`] || ''
      if (tier) counts[tier] = (counts[tier] || 0) + 1
      else counts.Unassigned++
    }
    return counts
  }, [allSkins, assignments])

  const heroList = useMemo(() => skinsData.map(h => ({ id: h.id, name: h.name })), [])

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 500,
      background: 'var(--bg-2)', display: 'flex', flexDirection: 'column',
      fontFamily: 'var(--font)',
    }}>

      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px', borderBottom: 'none',
        background: 'var(--navy)', color: '#fff', flexShrink: 0, gap: '10px', flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          
          <div>
            <h1 style={{ color: '#fff', fontSize: '17px', fontWeight: 700, margin: 0, fontFamily: 'var(--font-display)' }}>Admin</h1>
            <p style={{ color: '#aab3c5', fontSize: '12px', margin: 0 }}>{allSkins.length} skins total</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={() => { setBulkMode(b => !b); clearSelection() }}
            style={{
              background: bulkMode ? 'var(--surface-2)' : 'var(--surface-2)',
              border: `1px solid ${bulkMode ? 'var(--accent)' : 'var(--line-2)'}`,
              borderRadius: '12px', padding: '7px 12px',
              color: bulkMode ? 'var(--accent)' : 'var(--text-2)',
              fontWeight: 700, fontSize: '12px', cursor: 'pointer',
            }}
          >
            {bulkMode ? '✓ Bulk ON' : 'Bulk Select'}
          </button>

          {/* Export button */}
          <button
            onClick={handleExport}
            style={{
              background: saved ? '#065f46' : 'var(--surface-2)',
              border: `1px solid ${saved ? '#34d399' : 'var(--line-2)'}`,
              borderRadius: '12px', padding: '7px 14px',
              color: saved ? '#34d399' : 'var(--text-2)',
              fontWeight: 700, fontSize: '12px', cursor: 'pointer',
            }}
          >
            {saved ? '✓ Exported' : '⬇ Export'}
          </button>

          {/* Publish button */}
          <button
            onClick={handlePublish}
            disabled={publishing}
            style={{
              background: publishStatus === 'success' ? '#065f46'
                : publishStatus === 'error' ? '#3a0a0a'
                : 'var(--accent)',
              border: `1px solid ${publishStatus === 'success' ? '#34d399' : publishStatus === 'error' ? '#ef4444' : 'transparent'}`,
              borderRadius: '12px', padding: '7px 14px',
              color: '#fff', fontWeight: 700, fontSize: '12px',
              cursor: publishing ? 'not-allowed' : 'pointer',
              opacity: publishing ? 0.7 : 1,
            }}
          >
            {publishing ? '⏳ Publishing...'
              : publishStatus === 'success' ? '✓ Published!'
              : publishStatus === 'error' ? '✕ Failed'
              : '🚀 Publish'}
          </button>

          <button
            onClick={onClose}
            style={{
              background: 'var(--surface-2)', border: '1px solid var(--line-2)', borderRadius: '12px',
              padding: '7px 12px', color: 'var(--text-2)', fontSize: '12px', cursor: 'pointer',
            }}
          >✕</button>
        </div>
      </div>

      {/* Admin sections */}
      {onTab && (
        <nav className="admin-tabs" aria-label="Admin sections">
          <button onClick={() => onTab('users')}>Users</button>
          <button className="on" aria-current="page">Skins &amp; tiers</button>
          <button onClick={() => onTab('addskin')}>Add skins</button>
          <button onClick={() => onTab('wallet')}>Wallets</button>
        </nav>
      )}

      {/* Stats / tier filter bar */}
      <div style={{
        display: 'flex', gap: '6px', padding: '8px 16px', flexShrink: 0,
        borderBottom: '1px solid var(--surface-2)', overflowX: 'auto',
      }}>
        {[{ label: 'All', key: 'All' }, ...TIERS.map(t => ({ label: t, key: t })), { label: 'Unassigned', key: 'Unassigned' }].map(({ label, key }) => {
          const c = TIER_COLORS[key === 'All' || key === 'Unassigned' ? '' : key]
          const isActive = filterTier === key
          const count = key === 'All' ? allSkins.length : (stats[key] ?? 0)
          return (
            <button key={key}
              onClick={() => setFilterTier(isActive ? 'All' : key)}
              style={{
                flexShrink: 0,
                background: isActive ? (c?.bg || 'var(--surface-2)') : 'var(--surface-2)',
                border: `1px solid ${isActive ? (c?.border || 'var(--accent)') : 'var(--line-2)'}`,
                borderRadius: '7px', padding: '4px 10px',
                color: isActive ? (c?.text || 'var(--accent)') : 'var(--text-3)',
                fontSize: '11px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {label} <span style={{ opacity: 0.7 }}>({count})</span>
            </button>
          )
        })}
      </div>

      {/* Search + hero filter */}
      <div style={{
        display: 'flex', gap: '8px', padding: '8px 16px',
        flexShrink: 0, borderBottom: '1px solid var(--surface-2)',
      }}>
        <input
          type="text" placeholder="🔍 Search hero or skin..."
          value={search} onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1, background: 'var(--surface-2)', border: '1px solid var(--line-2)',
            borderRadius: '12px', padding: '7px 12px', color: 'var(--text)',
            fontSize: '13px', outline: 'none',
          }}
        />
        <select value={filterHero} onChange={e => setFilterHero(e.target.value)}
          style={{
            background: 'var(--surface-2)', border: '1px solid var(--line-2)', borderRadius: '12px',
            padding: '7px 10px', color: filterHero ? 'var(--text)' : 'var(--text-3)',
            fontSize: '12px', outline: 'none', minWidth: '120px',
          }}
        >
          <option value="">All Heroes</option>
          {heroList.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
      </div>

      {/* Bulk mode toolbar */}
      {bulkMode && (
        <div style={{
          padding: '8px 16px', background: 'var(--bg-2)',
          borderBottom: '1px solid var(--line-2)', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span style={{ color: 'var(--text-2)', fontSize: '12px' }}>
              {selected.size > 0 ? `${selected.size} selected` : 'Tap checkbox to select'}
            </span>
            <button onClick={selectAll} style={{
              background: 'none', border: '1px solid var(--line-2)', borderRadius: '6px',
              padding: '3px 8px', color: '#aaa', fontSize: '11px', cursor: 'pointer',
            }}>Select all ({filtered.length})</button>
            {selected.size > 0 && (
              <button onClick={clearSelection} style={{
                background: 'none', border: '1px solid var(--line-2)', borderRadius: '6px',
                padding: '3px 8px', color: 'var(--text-2)', fontSize: '11px', cursor: 'pointer',
              }}>Clear</button>
            )}
          </div>

          {selected.size > 0 && (
            <div>
              <p style={{ color: 'var(--text-3)', fontSize: '11px', margin: '0 0 6px' }}>Assign {selected.size} skin{selected.size > 1 ? 's' : ''} to:</p>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {TIERS.map(tier => {
                  const tc = TIER_COLORS[tier]
                  return (
                    <button key={tier} onClick={() => bulkAssign(tier)} style={{
                      background: tc.bg, border: `1px solid ${tc.border}`,
                      borderRadius: '12px', padding: '6px 14px',
                      color: tc.text, fontSize: '12px', fontWeight: 700,
                      cursor: 'pointer',
                    }}>
                      {tier}
                    </button>
                  )
                })}
                <button onClick={() => bulkAssign('')} style={{
                  background: 'var(--surface-2)', border: '1px solid var(--line-2)',
                  borderRadius: '12px', padding: '6px 14px',
                  color: 'var(--text-3)', fontSize: '12px', cursor: 'pointer',
                }}>
                  Clear tier
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Count row */}
      <div style={{ padding: '5px 16px', flexShrink: 0 }}>
        <span style={{ color: 'var(--text-3)', fontSize: '11px' }}>
          Showing {filtered.length} skin{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Skin list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 16px 80px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {filtered.map(({ heroId, heroName, skinName }) => {
            const key = `${heroId}__${skinName}`
            const currentTier = assignments[key] || ''
            const colors = TIER_COLORS[currentTier] || TIER_COLORS['']
            const isSelected = selected.has(key)

            return (
              <div key={key}
                style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  background: isSelected ? 'var(--surface-2)' : 'var(--bg-2)',
                  border: `1px solid ${isSelected ? 'var(--accent)' : currentTier ? colors.border + '55' : 'var(--surface-2)'}`,
                  borderRadius: '10px', padding: '10px 12px',
                  transition: 'all 0.15s',
                  cursor: 'default',
                }}
              >
                {/* Checkbox — only interaction point in bulk mode */}
                {bulkMode && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleSelect(key)
                      setSearch('')
                    }}
                    style={{
                      width: '28px', height: '28px', borderRadius: '7px', flexShrink: 0,
                      border: `2px solid ${isSelected ? 'var(--accent)' : 'var(--text-3)'}`,
                      background: isSelected ? 'var(--accent)' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    {isSelected && <span style={{ color: '#fff', fontSize: '14px', fontWeight: 700 }}>✓</span>}
                  </div>
                )}

                {/* Skin + hero name */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ color: 'var(--text)', fontSize: '13px', fontWeight: 600, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {skinName}
                  </p>
                  <p style={{ color: 'var(--text-3)', fontSize: '11px', margin: 0 }}>{heroName}</p>
                </div>

                {/* Current tier badge */}
                {currentTier && (
                  <span style={{
                    background: colors.bg, border: `1px solid ${colors.border}`,
                    color: colors.text, fontSize: '10px', fontWeight: 700,
                    padding: '2px 7px', borderRadius: '6px', flexShrink: 0,
                  }}>
                    {currentTier}
                  </span>
                )}

                {/* Individual tier buttons (only when NOT in bulk mode) */}
                {!bulkMode && (
                  <div style={{ display: 'flex', gap: '3px', flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {TIERS.map(tier => {
                      const tc = TIER_COLORS[tier]
                      const isActive = currentTier === tier
                      return (
                        <button key={tier}
                          onClick={() => setTier(heroId, skinName, isActive ? '' : tier)}
                          style={{
                            background: isActive ? tc.bg : 'transparent',
                            border: `1px solid ${isActive ? tc.border : 'var(--line-2)'}`,
                            color: isActive ? tc.text : 'var(--text-3)',
                            fontSize: '10px', fontWeight: isActive ? 700 : 400,
                            padding: '3px 7px', borderRadius: '6px',
                            cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap',
                          }}
                          onMouseEnter={e => { if (!isActive) { e.currentTarget.style.borderColor = tc.border; e.currentTarget.style.color = tc.text } }}
                          onMouseLeave={e => { if (!isActive) { e.currentTarget.style.borderColor = 'var(--line-2)'; e.currentTarget.style.color = 'var(--text-3)' } }}
                        >
                          {tier}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
