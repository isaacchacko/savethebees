"use client"

import { useEffect } from "react"
import { start } from "./playing"

/** Starts the now-playing fetch on whatever page the visit begins. */
export default function StartPlaying() {
  useEffect(start, [])
  return null
}
