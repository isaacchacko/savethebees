"use client"

import { useEffect, useRef, useState } from "react"

/**
 * A video that plays muted on a loop, loading only once it's near the screen
 * and showing its poster until then. Clicking anywhere on it turns its sound
 * on or off; on a laptop or larger, a button beside the sound one fills the screen.
 */
export default function Clip({ src, label, poster }: { src: string; label?: string; poster?: string }) {
  const [muted, setMuted] = useState(true)
  const [near, setNear] = useState(false)
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "400px" })
    if (video.current) seen.observe(video.current)
    return () => seen.disconnect()
  }, [])
  return (
    <span className="clip" onClick={() => setMuted(!muted)}>
      <video ref={video} src={near ? src : undefined} poster={poster} aria-label={label} autoPlay muted={muted} loop playsInline preload="none" />
      <span className="clip-controls">
        <button type="button" aria-label="sound" aria-pressed={!muted}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
            {muted ? <path d="M16 9l6 6M22 9l-6 6" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />}
          </svg>
        </button>
        <button
          type="button"
          className="clip-fullscreen"
          aria-label="full screen"
          onClick={(e) => {
            e.stopPropagation()
            video.current?.requestFullscreen()
          }}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
          </svg>
        </button>
      </span>
    </span>
  )
}
