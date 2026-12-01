// What's playing on my Spotify, fetched from whatever page the visit starts on
// and kept here for any page that shows it. It refreshes every 30 seconds and
// when the tab comes back, and the last answer is kept across reloads for a
// minute, so the music page has it the moment it opens.

export interface Playing {
  is_playing: boolean
  track?: string
  artist?: string[]
  image?: string
  track_url?: string
}

// locally there are no Spotify tokens, so .env.local can point this at the live site
const API = `${process.env.NEXT_PUBLIC_NOW_PLAYING_ORIGIN ?? ""}/api/spotify/now-playing`
const KEPT = "now-playing"
const FRESH = 60_000

let current: Playing | undefined
const listeners = new Set<() => void>()

function set(p: Playing) {
  current = p
  try {
    localStorage.setItem(KEPT, JSON.stringify({ at: Date.now(), p }))
  } catch {}
  listeners.forEach((l) => l())
}

function check() {
  fetch(API)
    .then((r) => r.json())
    .then(set)
    .catch(() => set({ is_playing: false }))
}

let started = false
/** Begin fetching; called once, on whichever page loads first. */
export function start() {
  if (started) return
  started = true
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null")
    if (kept && Date.now() - kept.at < FRESH) current = kept.p
  } catch {}
  check()
  setInterval(() => document.visibilityState === "visible" && check(), 30_000)
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check())
}

export const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l))
export const playing = () => current
