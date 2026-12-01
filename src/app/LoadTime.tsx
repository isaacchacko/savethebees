"use client"

import { useEffect, useState } from "react"
import { firstLoad, lastLoad } from "./steer"

/** "loaded in N ms": the first page's load, then each move's, from press to drawn. */
export default function LoadTime() {
  const [ms, setMs] = useState<number>()

  useEffect(() => {
    const show = () => setMs(lastLoad ?? firstLoad())
    if (document.readyState === "complete") setTimeout(show)
    else addEventListener("load", () => setTimeout(show), { once: true })
    document.addEventListener("loaded", show)
    return () => document.removeEventListener("loaded", show)
  }, [])

  return <span className="load-time">{ms !== undefined && `loaded in ${Math.max(1, Math.round(ms))} ms`}</span>
}
