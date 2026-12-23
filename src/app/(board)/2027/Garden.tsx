"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export interface Cubby {
  group: string
  label: string
  note?: string
  /** the hole's top left corner on the wall, and its size, in wall px */
  x: number
  y: number
  w: number
  h: number
  depth: number
  /** centers on the back face, in px from its top left */
  photos: { id: string; src: string; alt: string; size: number; x: number; y: number; tilt: number }[]
}

const PERSPECTIVE = 1400

/** The camera, as a transform on the world: a point of the wall to face, how close, and a tilt. */
type Camera = { cx: number; cy: number; z: number; rx: number; ry: number }

export default function Garden({ width, height, cubbies }: { width: number; height: number; cubbies: Cubby[] }) {
  const [focus, setFocus] = useState<number | null>(null)
  const [view, setView] = useState({ w: 1440, h: 900 })
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const measure = () => setView({ w: window.innerWidth, h: window.innerHeight })
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  const step = useCallback((by: number) => setFocus((f) => (f === null ? 0 : (f + by + cubbies.length) % cubbies.length)), [cubbies.length])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(null)
      if (e.key === "ArrowRight") step(1)
      if (e.key === "ArrowLeft") step(-1)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [step])

  // the whole wall, with room for the floor, fits the screen
  const fit = Math.min(view.w / width, view.h / height) * 0.92

  let camera: Camera = { cx: width / 2, cy: height / 2, z: 0, rx: 4 - tilt.y * 5, ry: tilt.x * 7 }
  if (focus !== null) {
    const c = cubbies[focus]
    // near enough that the back face fills most of the screen, but never past the cubby's mouth
    const want = Math.min((view.w * 0.8) / (c.w * fit), (view.h * 0.8) / (c.h * fit))
    const back = PERSPECTIVE * (1 - 1 / want)
    const z = Math.min(back + c.depth * fit, PERSPECTIVE * 0.9)
    camera = { cx: c.x + c.w / 2, cy: c.y + c.h / 2, z, rx: 0, ry: 0 }
  }

  const world = `translateZ(${camera.z}px) rotateX(${camera.rx}deg) rotateY(${camera.ry}deg) scale3d(${fit}, ${fit}, ${fit}) translate(${-camera.cx}px, ${-camera.cy}px)`

  // the wall with a hole for each cubby; even-odd fill leaves the holes open, to the eye and the mouse
  const holes = cubbies.map((c) => `M${c.x} ${c.y}h${c.w}v${c.h}h${-c.w}Z`).join("")

  return (
    <div
      ref={stage}
      className="stage"
      data-focused={focus !== null || undefined}
      onPointerMove={(e) => {
        if (focus !== null || e.pointerType !== "mouse") return
        setTilt({ x: e.clientX / view.w - 0.5, y: e.clientY / view.h - 0.5 })
      }}
      onClick={() => setFocus(null)}
      style={{ perspective: `${PERSPECTIVE}px` }}
    >
      <div className="world" style={{ width, height, transform: world }}>
        <div className="floor" style={{ width: width * 1.8, left: -width * 0.4, top: height }} />
        <svg className="wall" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
          <defs>
            <pattern id="fine" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M20 0H0V20" fill="none" stroke="var(--fine)" strokeWidth="1" />
            </pattern>
            <pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse">
              <rect width="100" height="100" fill="var(--paper)" />
              <rect width="100" height="100" fill="url(#fine)" />
              <path d="M100 0H0V100" fill="none" stroke="var(--bold)" strokeWidth="1.5" />
            </pattern>
          </defs>
          <path d={`M0 0H${width}V${height}H0Z${holes}`} fill="url(#grid)" fillRule="evenodd" />
        </svg>

        <h1 className="year" style={{ left: width / 2, top: height / 2 }}>
          2027
        </h1>

        {cubbies.map((c, i) => (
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
              setFocus(focus === i ? null : i)
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                setFocus(focus === i ? null : i)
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
                  <li
                    key={p.id}
                    style={{ left: p.x, top: p.y, width: p.size, "--tilt": `${p.tilt}deg` } as React.CSSProperties}
                  >
                    <img src={p.src} alt={p.alt} loading="lazy" draggable={false} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
      <p className="hint">{focus === null ? "click a cubby" : "esc to step back · ← → for the next"}</p>
    </div>
  )
}
