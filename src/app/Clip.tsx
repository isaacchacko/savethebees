"use client"

import { useState } from "react"

/** A video that plays muted on a loop, with a button to turn its sound on. */
export default function Clip({ src, label }: { src: string; label?: string }) {
  const [muted, setMuted] = useState(true)
  return (
    <span className="clip">
      <video src={src} aria-label={label} autoPlay muted={muted} loop playsInline />
      <button type="button" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
        {muted ? "Sound off" : "Sound on"}
      </button>
    </span>
  )
}
