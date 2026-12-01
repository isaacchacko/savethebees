"use client"

import { useEffect, useRef, useState } from "react"
import { External } from "./glyphs"
import { go as goTo } from "./steer"
import type { Entry } from "@/lib/search"

const WIDTH = 320

function rank(e: Entry, q: string): number {
  const t = e.title.toLowerCase()
  if (t.startsWith(q)) return 0
  if (t.includes(q) || e.href.includes(q)) return 1
  if (e.text.toLowerCase().includes(q)) return 2
  return -1
}

/** Where a link off the site goes: a site's host, a mail address, a file's path. */
function where(href: string): string {
  if (href.startsWith("mailto:")) return href.slice("mailto:".length)
  if (href.startsWith("/")) return href
  return new URL(href).hostname.replace(/^www\./, "")
}

/** The words around a match in a page's text, for a result found there. */
function around(text: string, q: string): string | undefined {
  const i = text.toLowerCase().indexOf(q)
  if (i === -1) return undefined
  const start = Math.max(0, text.lastIndexOf(" ", i - 30) + 1)
  return (start > 0 ? "…" : "") + text.slice(start, i + q.length + 50).trim() + "…"
}

/**
 * "/", or just typing, opens a search of every page where the pointer is.
 * Enter goes (or, to an unbuilt page, opens its 501); Esc closes.
 */
// the index, fetched once, when the browser is first idle or the box first opens
let index: Promise<Entry[]> | undefined
const load = () => (index ??= fetch("/search.json").then((r) => r.json()))

export default function Search() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [at, setAt] = useState<{ x: number; y: number }>()
  const [query, setQuery] = useState("")
  const [chosen, setChosen] = useState(0)
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const open = useRef(false)
  open.current = !!at

  useEffect(() => {
    const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY })
    // "/" opens it empty; any other letter, number or mark opens it with that typed
    const key = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.key === " " || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return
      e.preventDefault()
      // open but not yet focused: the key belongs to the query
      if (open.current) {
        setQuery((q) => q + e.key)
        input.current?.focus()
        return
      }
      const p = pointer.current ?? { x: innerWidth / 2 - WIDTH / 2, y: innerHeight / 3 }
      setAt({
        x: Math.max(8, Math.min(p.x, innerWidth - Math.min(WIDTH, innerWidth - 16) - 8)),
        y: Math.max(8, Math.min(p.y, innerHeight - 320)),
      })
      setQuery(e.key === "/" ? "" : e.key)
      setChosen(0)
    }
    document.addEventListener("pointermove", move)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("pointermove", move)
      document.removeEventListener("keydown", key)
    }
  }, [])

  useEffect(() => {
    if (at) input.current?.focus()
  }, [at])

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300))
    idle(() => load().then(setEntries))
  }, [])

  useEffect(() => {
    if (at) load().then(setEntries)
  }, [at])

  if (!at) return null
  const q = query.trim().toLowerCase()
  const results = q
    ? entries
        .map((e) => ({ e, r: rank(e, q) }))
        .filter((x) => x.r !== -1)
        .sort((a, b) => a.r - b.r || Number(!!a.e.external) - Number(!!b.e.external))
        .slice(0, 8)
        .map(({ e, r }) => ({ ...e, snippet: r === 2 ? around(e.text, q) : undefined }))
    : []
  const close = () => setAt(undefined)
  // an unbuilt page opens its 501 window where the search was, rather than the page
  const go = (r: Entry, x = at.x, y = at.y) => {
    close()
    if (r.unbuilt) document.dispatchEvent(new CustomEvent("construction", { detail: { path: r.href, x, y } }))
    else if (r.external) r.href.startsWith("mailto:") ? (location.href = r.href) : window.open(r.href, "_blank", "noopener")
    else goTo(r.href)
  }

  return (
    <div className="construction search" role="search" style={{ left: at.x, top: at.y }}>
      <input
        ref={input}
        value={query}
        placeholder="Search"
        aria-label="search the site"
        onChange={(e) => {
          setQuery(e.target.value)
          setChosen(0)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) close()
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            close()
          } else if (e.key === "Backspace" && e.metaKey) {
            // clears the query here rather than trusting every browser to
            e.preventDefault()
            setQuery("")
            setChosen(0)
          } else if (e.key === "ArrowDown") {
            e.preventDefault()
            setChosen((c) => Math.min(c + 1, results.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setChosen((c) => Math.max(c - 1, 0))
          } else if (e.key === "Enter" && results[chosen]) {
            // spent here, or it would also press whatever takes focus next (a 501's ×)
            e.preventDefault()
            go(results[chosen])
          }
        }}
      />
      {q && (
        <ul>
          {results.length === 0 && <li className="search-none">Nothing found</li>}
          {results.map((r, i) => (
            <li key={r.href}>
              <a
                href={r.href}
                aria-current={i === chosen ? "true" : undefined}
                data-construction={r.unbuilt ? "" : undefined}
                target={r.external ? "_blank" : undefined}
                rel={r.external ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (r.external) return close()
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  go(r, e.clientX, e.clientY)
                }}
              >
                <strong>
                  {r.external?.icon && <img className="favicon" src={r.external.icon} alt="" width={16} height={16} />}
                  {r.title}
                  {r.external && (
                    <span className="search-external" aria-label="opens in a new tab">
                      <External />
                    </span>
                  )}
                </strong>
                <span>{r.external ? `${where(r.href)} · on ${r.external.on}` : r.href}</span>
                {r.snippet && <em>{r.snippet}</em>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
