"use client"

import { useRef, useState } from "react"

export interface Album {
  kind: "album" | "song"
  album: string
  artist: string
  year?: string
  song?: string
  spotify: string
  cover: string
  sound?: { src: string }
}

/** How far, in degrees, a cover leans toward the pointer at its edge. */
const LEAN = 9

const nameOf = (a: Album) => (a.kind === "song" && a.song ? a.song : a.album)

function lean(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width - 0.5
  const y = (e.clientY - r.top) / r.height - 0.5
  e.currentTarget.style.setProperty("--lean-x", `${(-y * LEAN * 2).toFixed(2)}deg`)
  e.currentTarget.style.setProperty("--lean-y", `${(x * LEAN * 2).toFixed(2)}deg`)
}

function rest(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--lean-x")
  e.currentTarget.style.removeProperty("--lean-y")
}

/**
 * The covers, tiled. Hovering one names it; clicking one with a clip plays
 * the clip (again stops it), and one without opens it on Spotify.
 */
export default function Albums({ albums }: { albums: Album[] }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState<string>()

  const play = (src: string) => {
    const el = audio.current!
    if (playing === src) {
      el.pause()
      return setPlaying(undefined)
    }
    el.src = src
    el.currentTime = 0
    el.play()
    setPlaying(src)
  }

  return (
    <div className="albums">
      {albums.map((a) => {
        const label = `${nameOf(a)}, ${a.artist}${a.year ? `, ${a.year}` : ""}`
        const inside = (
          <>
            <img src={a.cover} alt="" loading="lazy" width={200} height={200} />
            <span className="album-name">
              <strong>{nameOf(a)}</strong>
              {a.artist}
            </span>
          </>
        )
        return a.sound ? (
          <button
            key={a.cover}
            type="button"
            className="album"
            data-clip={playing === a.sound.src ? "playing" : ""}
            aria-label={`Play a clip of ${label}`}
            aria-pressed={playing === a.sound.src}
            onClick={() => play(a.sound!.src)}
            onPointerMove={lean}
            onPointerLeave={rest}
          >
            {inside}
          </button>
        ) : (
          <a
            key={a.cover}
            className="album"
            href={a.spotify}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label} on Spotify`}
            onPointerMove={lean}
            onPointerLeave={rest}
          >
            {inside}
          </a>
        )
      })}
      <audio ref={audio} onEnded={() => setPlaying(undefined)} />
    </div>
  )
}
