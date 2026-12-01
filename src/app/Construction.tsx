"use client"

import { Cross } from "./glyphs"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

interface Win {
  id: number
  path: string
  x: number
  y: number
}

const WIDTH = 320
const HEIGHT = 170
const STEP = 24

/**
 * The pages that aren't built yet: every link to one in the page gets a cone,
 * and clicking it opens a window just below the pointer instead of going
 * there. Each click stacks another, stepped down and right from the last;
 * Esc or × closes the top one.
 */
export default function Construction({ paths }: { paths: string[] }) {
  const [wins, setWins] = useState<Win[]>([])
  const next = useRef(0)
  const open = useRef(0)
  open.current = wins.length
  const pathname = usePathname()

  useEffect(() => {
    const bad = new Set(paths)
    const target = (e: Event) => {
      const a = (e.target as Element).closest?.("main a[href]") as HTMLAnchorElement | null
      return a && a.origin === location.origin && bad.has(a.pathname) ? a : null
    }
    const spawn = (path: string, px: number, py: number) =>
      setWins((w) => {
        const step = (w.length % 12) * STEP
        const x = Math.max(8, Math.min(px + 16 + step, innerWidth - Math.min(WIDTH, innerWidth - 16) - 8))
        const y = Math.max(8, Math.min(py + 16 + step, innerHeight - HEIGHT - 8))
        return [...w, { id: next.current++, path, x, y }]
      })
    const click = (e: MouseEvent) => {
      const a = target(e)
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
      // caught on the way down, before a Link below would take it
      e.preventDefault()
      e.stopPropagation()
      spawn(a.pathname, e.clientX, e.clientY)
    }
    // anything else that lands on an unbuilt page (search) asks for a window this way
    const asked = (e: Event) => {
      const { path, x, y } = (e as CustomEvent<{ path: string; x: number; y: number }>).detail
      spawn(path, x, y)
    }
    // Esc closes the top window, if there is one, and is spent on it
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !open.current) return
      e.preventDefault()
      setWins((w) => w.slice(0, -1))
    }
    document.addEventListener("click", click, true)
    document.addEventListener("keydown", key)
    document.addEventListener("construction", asked)
    return () => {
      document.removeEventListener("click", click, true)
      document.removeEventListener("keydown", key)
      document.removeEventListener("construction", asked)
    }
  }, [paths])

  // every page's links to unbuilt pages get their cone, including pages reached without a reload
  useEffect(() => {
    const bad = new Set(paths)
    for (const a of document.querySelectorAll<HTMLAnchorElement>("main a[href]")) {
      if (a.origin === location.origin && bad.has(a.pathname)) a.dataset.construction = ""
    }
  }, [paths, pathname])

  return (
    <>
      {wins.map((w, i) => (
        <div
          key={w.id}
          className="construction"
          role="dialog"
          aria-label={`${w.path}: 501 Not Implemented`}
          style={{ left: w.x, top: w.y }}
        >
          <div className="construction-bar">
            <span>{w.path}</span>
            <button
              type="button"
              aria-label="close"
              autoFocus={i === wins.length - 1}
              onClick={() => setWins((all) => all.filter((x) => x.id !== w.id))}
            >
              <Cross />
            </button>
          </div>
          <p className="construction-status">
            <span className="construction-code">501</span>
            <span>Not Implemented</span>
          </p>
        </div>
      ))}
    </>
  )
}
