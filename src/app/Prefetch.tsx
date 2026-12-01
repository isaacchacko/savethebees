"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** Once the first page is up and the browser is idle, fetch every other page ahead of time. */
export default function Prefetch({ hrefs }: { hrefs: string[] }) {
  const router = useRouter()
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200))
    const id = idle(() => hrefs.forEach((h) => router.prefetch(h)))
    return () => (window.cancelIdleCallback ?? clearTimeout)(id as number)
  }, [hrefs, router])
  return null
}
