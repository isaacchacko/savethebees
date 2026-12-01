"use client"

import { useEffect, useState } from "react"

interface Playing {
  is_playing: boolean
  track?: string
  artist?: string[]
  image?: string
  track_url?: string
}

// locally there are no Spotify tokens, so .env.local can point this at the live site
const API = `${process.env.NEXT_PUBLIC_NOW_PLAYING_ORIGIN ?? ""}/api/spotify/now-playing`

/** What's playing on my Spotify, checked every 30 seconds. */
export default function NowPlaying() {
  const [playing, setPlaying] = useState<Playing>()

  useEffect(() => {
    const check = () =>
      fetch(API)
        .then((r) => r.json())
        .then(setPlaying)
        .catch(() => setPlaying({ is_playing: false }))
    check()
    const timer = setInterval(check, 30_000)
    return () => clearInterval(timer)
  }, [])

  if (!playing) return <div className="now-playing" />
  if (!playing.is_playing || !playing.track) return <div className="now-playing">Nothing playing right now</div>
  return (
    <a className="now-playing" href={playing.track_url} target="_blank" rel="noopener noreferrer">
      {playing.image && <img src={playing.image} alt="" width={64} height={64} />}
      <span>
        <span className="now-playing-label">Now playing</span>
        <strong>{playing.track}</strong>
        <span>{playing.artist?.join(", ")}</span>
      </span>
    </a>
  )
}
