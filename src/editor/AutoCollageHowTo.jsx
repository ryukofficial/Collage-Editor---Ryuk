// "How to take screenshots" for Auto Collage: three short steps, each with a
// small drawing of the game screen (drawn here, no game screenshots used).
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

const Frame = ({ children }) => (
  <svg viewBox="0 0 320 150" className="howto-art" role="img" aria-hidden="true">
    <defs>
      <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1b2a55" /><stop offset="1" stopColor="#2a1f4d" /></linearGradient>
    </defs>
    <rect x="1" y="1" width="318" height="148" rx="10" fill="url(#hg)" stroke="#33406b" />
    {children}
  </svg>
)
const Hi = ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx="5" fill="none" stroke="#ff4d4f" strokeWidth="2.5" />

// 1. lobby: the bottom bar with Collection
const Lobby = () => (
  <Frame>
    <circle cx="160" cy="62" r="34" fill="#5a4a9a" opacity=".55" />
    <rect x="12" y="12" width="70" height="12" rx="3" fill="#ffffff22" />
    <rect x="250" y="12" width="58" height="12" rx="3" fill="#ffffff22" />
    <rect x="0" y="118" width="320" height="32" fill="#0b1230cc" />
    {['Preparation', 'Heroes', 'Collection', 'Inventory'].map((t, i) => (
      <text key={t} x={48 + i * 68} y="138" fontSize="10" fill={t === 'Collection' ? '#fff' : '#9fb0d8'} fontWeight={t === 'Collection' ? 700 : 400} textAnchor="middle" fontFamily="system-ui">{t}</text>
    ))}
    <Hi x={150} y={124} w={64} h={22} />
    <path d="M200 70 C 220 95, 205 110, 186 120" stroke="#ff4d4f" strokeWidth="3" fill="none" markerEnd="url(#ar)" />
    <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#ff4d4f" /></marker></defs>
  </Frame>
)

// 2. Collection → Skins, Owned turned on
const Owned = () => (
  <Frame>
    <rect x="0" y="0" width="70" height="150" rx="10" fill="#0b1230aa" />
    {['Showcase', 'Skins', 'Emotes', 'Borders'].map((t, i) => (
      <text key={t} x="35" y={36 + i * 24} fontSize="10" fill={t === 'Skins' ? '#fff' : '#9fb0d8'} fontWeight={t === 'Skins' ? 700 : 400} textAnchor="middle" fontFamily="system-ui">{t}</text>
    ))}
    <Hi x={10} y={48} w={50} h={18} />
    <rect x="244" y="10" width="64" height="18" rx="9" fill="#2f6bff" />
    <text x="276" y="23" fontSize="10" fill="#fff" fontWeight="700" textAnchor="middle" fontFamily="system-ui">✓ Owned</text>
    <Hi x={240} y={7} w={72} h={24} />
    {[0, 1, 2, 3].map(i => <rect key={i} x={84 + i * 58} y="40" width="50" height="62" rx="5" fill="#ffffff1c" />)}
  </Frame>
)

// 3. the grid: whole rows with the names showing
const Rows = () => (
  <Frame>
    {[0, 1].map(r => [0, 1, 2, 3, 4].map(c => (
      <g key={`${r}${c}`}>
        <rect x={14 + c * 60} y={12 + r * 68} width="52" height="44" rx="5" fill={['#6a4fb3', '#3f7fd1', '#c0577d', '#3aa39a', '#c99a3a'][(c + r) % 5]} opacity=".75" />
        <rect x={14 + c * 60} y={58 + r * 68} width="52" height="14" rx="3" fill="#0b1230" />
        <rect x={20 + c * 60} y={62 + r * 68} width="40" height="3" rx="1.5" fill="#cfd8f5" />
        <rect x={26 + c * 60} y={67 + r * 68} width="28" height="2.5" rx="1.2" fill="#8fa0c8" />
      </g>
    )))}
    <Hi x={10} y={55} w={300} h={20} />
    <Hi x={10} y={123} w={300} h={20} />
  </Frame>
)

const STEPS = [
  { art: <Lobby />, t: 'Open Collection', d: <>From the lobby, tap <b>Collection</b> in the bottom bar.</> },
  { art: <Owned />, t: 'Skins → turn on Owned', d: <>Open <b>Skins</b> and turn on <b>Owned</b>, so only your skins are listed.</> },
  { art: <Rows />, t: 'Screenshot every page', d: <>Take a screenshot with <b>full rows and the names visible</b>, scroll, and screenshot again until the end. Overlapping is fine: each skin is added once.</> },
]

export default function AutoCollageHowTo({ open: initial = true }) {
  const [open, setOpen] = useState(initial)
  return (
    <div className="howto">
      <button className="howto-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span>How to take screenshots</span>
        <ChevronDown size={18} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open && (
        <ol className="howto-steps">
          {STEPS.map((s, i) => (
            <li key={i}>
              <div className="howto-n">{i + 1}</div>
              <div className="howto-body">
                <div className="howto-t">{s.t}</div>
                <div className="howto-d">{s.d}</div>
                {s.art}
              </div>
            </li>
          ))}
          <li>
            <div className="howto-n">4</div>
            <div className="howto-body">
              <div className="howto-t">Pick them here</div>
              <div className="howto-d">Choose all the screenshots at once. Don't crop them; the names are read on your phone.</div>
            </div>
          </li>
        </ol>
      )}
    </div>
  )
}
