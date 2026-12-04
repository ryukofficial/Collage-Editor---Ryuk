// Ryuk Games banners (the same ones as on ryukgames.com): swipe, or they move on every 5 s.
import { useEffect, useRef, useState } from 'react'

export default function StoreBanners({ items }) {
  const track = useRef(null)
  const [i, setI] = useState(0)
  const hold = useRef(false)

  useEffect(() => {
    if (items.length < 2) return
    const t = setInterval(() => {
      if (hold.current || !track.current) return
      const next = (Math.round(track.current.scrollLeft / track.current.clientWidth) + 1) % items.length
      track.current.scrollTo({ left: next * track.current.clientWidth, behavior: 'smooth' })
    }, 5000)
    return () => clearInterval(t)
  }, [items.length])

  const onScroll = () => { const el = track.current; if (el) setI(Math.round(el.scrollLeft / el.clientWidth)) }

  return (
    <div className="sb" onPointerDown={() => { hold.current = true }} onPointerUp={() => { setTimeout(() => { hold.current = false }, 4000) }}>
      <div className="sb-track" ref={track} onScroll={onScroll}>
        {items.map((b, k) => (
          <a key={k} className="sb-slide" href={b.url} target="_blank" rel="noopener noreferrer">
            <img src={b.image} alt={b.title || 'Ryuk Games'} loading={k ? 'lazy' : 'eager'} referrerPolicy="no-referrer" />
            {(b.title || b.subtitle) && (
              <span className="sb-copy">
                {b.title && <span className="sb-t">{b.title}</span>}
                {b.subtitle && <span className="sb-s">{b.subtitle}</span>}
              </span>
            )}
          </a>
        ))}
      </div>
      {items.length > 1 && (
        <div className="sb-dots">{items.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
      )}
    </div>
  )
}
