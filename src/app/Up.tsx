"use client"

import { useEffect } from "react"

/** Esc goes up the site map one level, unless something else on the page spent it. */
export default function Up() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return
      const parts = location.pathname.split("/").filter(Boolean)
      if (parts.length) location.href = "/" + parts.slice(0, -1).join("/")
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [])
  return null
}
