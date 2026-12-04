// "How to take screenshots" for Auto Collage: two steps, each with a real,
// marked game screenshot (friends' names in the lobby are hidden).
import { useState } from 'react'
import { ChevronDown, HelpCircle } from 'lucide-react'

const STEPS = [
  { img: '/howto/step1.webp', t: 'Open Collection', d: <>From the lobby, tap <b>Collection</b> in the bottom bar.</> },
  { img: '/howto/step2.webp', t: 'Skins → Owned · full rows', d: <>Open <b>Skins</b>, turn on <b>Owned</b>, then screenshot <b>full rows</b> with the skin names visible. Scroll and repeat until the end. Overlap is fine.</> },
]

export default function AutoCollageHowTo({ open: initial = true, sub = 'Capture your Owned skins like this, then pick the screenshots below.' }) {
  const [open, setOpen] = useState(initial)
  return (
    <section className="howto">
      <button className="howto-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {!open && <span className="howto-ic"><HelpCircle size={19} /></span>}
        <span className="grow">
          <span className="howto-title">How to take screenshots</span>
          {!open && <span className="howto-sub">For Auto Collage · tap to see the steps</span>}
          {open && <span className="howto-sub">{sub}</span>}
        </span>
        <ChevronDown size={18} style={{ flex: 'none', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open && STEPS.map((s, i) => (
        <div key={i} className="howto-step">
          <div className="howto-top">
            <span className="howto-n">{i + 1}</span>
            <div>
              <div className="howto-t">{s.t}</div>
              <div className="howto-d">{s.d}</div>
            </div>
          </div>
          <img className="howto-img" src={s.img} alt={s.t} loading="lazy" width="1200" height="545" />
        </div>
      ))}
    </section>
  )
}
