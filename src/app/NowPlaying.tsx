"use client"

import { useSyncExternalStore } from "react"
import { playing as current, subscribe } from "./playing"

/** What's playing on my Spotify, from the fetch the site keeps going on every page. */
export default function NowPlaying() {
  const playing = useSyncExternalStore(subscribe, current, () => undefined)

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
