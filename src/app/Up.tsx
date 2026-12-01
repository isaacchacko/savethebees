"use client"

import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"
import { go, heading, landed, leaving, moving } from "./steer"

/** Esc goes up the site map one level, unless something else on the page spent it. */
export default function Up() {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => landed(pathname, router.push), [pathname, router])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return
      const parts = heading().split("/").filter(Boolean)
      if (parts.length) go("/" + parts.slice(0, -1).join("/"))
    }
    // a click on a link to another page here moves us there; note where. Caught
    // on the way down, since a Link spends the click before it reaches the document.
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null
      if (!a || "construction" in a.dataset || a.target || a.origin !== location.origin || /\.\w+$/.test(a.pathname)) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
      leaving(a.pathname)
    }
    document.addEventListener("keydown", key)
    document.addEventListener("click", click, true)
    addEventListener("popstate", moving)
    return () => {
      document.removeEventListener("keydown", key)
      document.removeEventListener("click", click, true)
      removeEventListener("popstate", moving)
    }
  }, [])
  return null
}
