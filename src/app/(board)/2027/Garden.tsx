"use client"

import { useCallback, useEffect, useState } from "react"

export interface Cubby {
  group: string
  label: string
  note?: string
  /** the hole's top left corner on its wall, and its size, in wall px */
  x: number
  y: number
  w: number
  h: number
  depth: number
  /** centers on the back face, in px from its top left */
  photos: { id: string; src: string; alt: string; size: number; x: number; y: number; tilt: number }[]
}

/** One wall of the corner; the left one ends at the seam on its right, the right one starts there. */
export interface Wall {
  side: "left" | "right"
  width: number
  height: number
  cubbies: Cubby[]
}

const PERSPECTIVE = 1400
const DIAGONAL = Math.SQRT1_2

/** Where a cubby's mouth is in the room, with the seam's top at the origin, and which way its wall turns. */
function place(wall: Wall, c: Cubby) {
  const along = wall.side === "left" ? c.x + c.w / 2 - wall.width : c.x + c.w / 2
  return { x: along * DIAGONAL, y: c.y + c.h / 2, z: Math.abs(along) * DIAGONAL, turn: wall.side === "left" ? 45 : -45 }
}

export default function Garden({ walls }: { walls: Wall[] }) {
  const all = walls.flatMap((wall) => wall.cubbies.map((c) => ({ wall, c })))
  const [focus, setFocus] = useState<number | null>(null)
  const [view, setView] = useState({ w: 1440, h: 900 })
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const measure = () => setView({ w: window.innerWidth, h: window.innerHeight })
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  const step = useCallback((by: number) => setFocus((f) => (f === null ? 0 : (f + by + all.length) % all.length)), [all.length])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(null)
      if (e.key === "ArrowRight") step(1)
      if (e.key === "ArrowLeft") step(-1)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [step])

  const { width, height } = walls[0]
  // both walls, seen across the corner, fit the screen
  const fit = Math.min(view.w / (width * 2 * DIAGONAL), view.h / height) * 0.95

  // from across the room, looking into the corner, a little above the middle
  let camera = { x: 0, y: height * 0.56, z: 0, push: -900, rx: 3 - tilt.y * 4, ry: tilt.x * 10 }
  if (focus !== null) {
    const { wall, c } = all[focus]
    const at = place(wall, c)
    // face the cubby's wall, near enough that the back face fills most of the screen, never past its mouth
    const want = Math.min((view.w * 0.8) / (c.w * fit), (view.h * 0.8) / (c.h * fit))
    const back = PERSPECTIVE * (1 - 1 / want)
    camera = { x: at.x, y: at.y, z: at.z, push: Math.min(back + c.depth * fit, PERSPECTIVE * 0.9), rx: 0, ry: -at.turn }
  }

  const world = `translateZ(${camera.push}px) rotateX(${camera.rx}deg) rotateY(${camera.ry}deg) scale3d(${fit}, ${fit}, ${fit}) translate3d(${-camera.x}px, ${-camera.y}px, ${-camera.z}px)`

  return (
    <div
      className="stage"
      data-focused={focus !== null || undefined}
      onPointerMove={(e) => {
        if (focus !== null || e.pointerType !== "mouse") return
        setTilt({ x: e.clientX / view.w - 0.5, y: e.clientY / view.h - 0.5 })
      }}
      onClick={() => setFocus(null)}
      style={{ perspective: `${PERSPECTIVE}px` }}
    >
      <div className="world" style={{ transform: world }}>
        <div className="floor" style={{ top: height, width: width * 1.2, height: width * 1.2 }} />

        {walls.map((wall) => (
          <div
            key={wall.side}
            className={`wall ${wall.side}`}
            style={{ width: wall.width, height: wall.height, left: wall.side === "left" ? -wall.width : 0 }}
          >
            <svg width={wall.width} height={wall.height} viewBox={`0 0 ${wall.width} ${wall.height}`} aria-hidden>
              <defs>
                <pattern id={`fine-${wall.side}`} width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M20 0H0V20" fill="none" stroke="var(--fine)" strokeWidth="1" />
                </pattern>
                <pattern id={`grid-${wall.side}`} width="100" height="100" patternUnits="userSpaceOnUse">
                  <rect width="100" height="100" fill="var(--paper)" />
                  <rect width="100" height="100" fill={`url(#fine-${wall.side})`} />
                  <path d="M100 0H0V100" fill="none" stroke="var(--bold)" strokeWidth="1.5" />
                </pattern>
              </defs>
              {/* even-odd fill leaves a hole for each cubby, open to the eye and the mouse */}
              <path
                d={`M0 0H${wall.width}V${wall.height}H0Z${wall.cubbies.map((c) => `M${c.x} ${c.y}h${c.w}v${c.h}h${-c.w}Z`).join("")}`}
                fill={`url(#grid-${wall.side})`}
                fillRule="evenodd"
              />
            </svg>

            {/* the year is split across the seam: 20 on the left wall, 27 on the right */}
            <span className={`year ${wall.side}`} aria-hidden>
              {wall.side === "left" ? "20" : "27"}
            </span>

            {wall.cubbies.map((c) => {
              const i = all.findIndex((a) => a.c === c)
              const open = () => setFocus(focus === i ? null : i)
              return (
                <div
                  key={c.group}
                  className="cubby"
                  role="button"
                  tabIndex={0}
                  aria-label={`${c.label}${c.note ? `: ${c.note}` : ""}`}
                  aria-pressed={focus === i}
                  data-open={focus === i || undefined}
                  style={{ left: c.x, top: c.y, width: c.w, height: c.h, "--depth": `${c.depth}px` } as React.CSSProperties}
                  onClick={(e) => {
                    e.stopPropagation()
                    open()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      open()
                    }
                  }}
                >
                  <span className="sign" style={{ fontSize: c.w * 0.075 }}>
                    {c.label}
                  </span>
                  <div className="face side left" />
                  <div className="face side right" />
                  <div className="face side top" />
                  <div className="face side bottom" />
                  <div className="face back">
                    <header style={{ fontSize: c.w * 0.05 }}>
                      <strong>{c.label}</strong>
                      {c.note && <small>{c.note}</small>}
                    </header>
                    <ul>
                      {c.photos.map((p) => (
                        <li key={p.id} style={{ left: p.x, top: p.y, width: p.size, "--tilt": `${p.tilt}deg` } as React.CSSProperties}>
                          <img src={p.src} alt={p.alt} loading="lazy" draggable={false} />
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        ))}

        <h1 className="sr-only">2027</h1>
      </div>
      <p className="hint">{focus === null ? "click a cubby" : "esc to step back · ← → for the next"}</p>
    </div>
  )
}
