"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"

// three.js loads only when someone opens the game
const WarGamesScene = dynamic(() => import("./WarGamesScene"), { ssr: false })

/** ms the zoom into the screen takes */
const ZOOM = 900
const HASH = "#war-games"

type Phase = "desk" | "zooming" | "open" | "leaving"

/**
 * A beige compact computer in the bottom right corner. Clicking it zooms in
 * until its screen fills the window, and the screen is War Games. Esc or the
 * close box zooms back out. The #war-games hash opens it on load.
 */
export default function Computer() {
  const body = useRef<HTMLButtonElement>(null)
  const screen = useRef<SVGRectElement>(null)
  const [phase, setPhase] = useState<Phase>("desk")

  /** The transform that puts the screen's center at the window's and its size over the window's. */
  const zoomed = () => {
    const r = screen.current!.getBoundingClientRect()
    const b = body.current!.getBoundingClientRect()
    const scale = Math.max(innerWidth / r.width, innerHeight / r.height) * 1.02
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    body.current!.style.transformOrigin = `${cx - b.left}px ${cy - b.top}px`
    return `translate(${innerWidth / 2 - cx}px, ${innerHeight / 2 - cy}px) scale(${scale})`
  }

  const open = (animate: boolean) => {
    const el = body.current!
    el.style.transition = animate ? "" : "none"
    el.style.transform = zoomed()
    history.replaceState(null, "", HASH)
    if (!animate) return setPhase("open")
    setPhase("zooming")
    setTimeout(() => setPhase("open"), ZOOM)
  }

  const close = () => {
    setPhase("leaving")
    history.replaceState(null, "", location.pathname + location.search)
    body.current!.style.transition = ""
    body.current!.style.transform = ""
    setTimeout(() => setPhase("desk"), ZOOM)
  }

  useEffect(() => {
    if (location.hash === HASH) open(false)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.computer = phase
    if (phase !== "open") return
    // caught on the way down, so the page's own Esc (up a level) sees it handled
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      close()
    }
    document.addEventListener("keydown", key, true)
    return () => document.removeEventListener("keydown", key, true)
  }, [phase])

  return (
    <>
      <button ref={body} className="computer" aria-label="Play War Games" onClick={() => phase === "desk" && open(true)}>
        <svg viewBox="0 0 160 200" aria-hidden>
          {/* case */}
          <path d="M14 4h132l6 6v160l-6 6H14l-6-6V10z" className="computer-case" />
          {/* bezel and screen */}
          <rect x="24" y="18" width="112" height="88" className="computer-bezel" />
          <rect ref={screen} x="32" y="25" width="96" height="74" className="computer-screen" />
          <text x="40" y="44" className="computer-title">
            War Games
          </text>
          <rect x="40" y="52" width="5" height="8" className="computer-cursor" />
          {/* floppy slot and vents */}
          <rect x="92" y="132" width="40" height="4" className="computer-slot" />
          <path d="M24 152h40M24 158h40M24 164h40" className="computer-vents" />
          {/* foot */}
          <path d="M18 176h124v14H18z" className="computer-case" />
        </svg>
      </button>
      {phase === "open" && (
        <section className="war-games" aria-label="War Games">
          <header>
            <button className="war-games-close" aria-label="Close War Games" onClick={close} />
            <h2 className="scanlined">War Games</h2>
          </header>
          <WarGamesScene />
          <dl>
            <dt>Marine</dt>
            <dd>shoots, and moves and fires quickest</dd>
            <dt>Tank</dt>
            <dd>shells from range, and blasts craters in walls and ground</dd>
            <dt>Engineer</dt>
            <dd>builds walls and repairs tanks</dd>
            <dt>Tech</dt>
            <dd>heals soldiers, and is the only one who can shout</dd>
          </dl>
        </section>
      )}
    </>
  )
}
