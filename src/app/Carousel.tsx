"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "./glyphs"

/** ‹ title ›, then one slide at a time. */
export default function Carousel({ slides }: { slides: { title: string; content: React.ReactNode }[] }) {
  const [at, setAt] = useState(0)
  return (
    <div className="carousel">
      <div className="pager">
        <button type="button" aria-label="previous" disabled={at === 0} onClick={() => setAt(at - 1)}>
          <ChevronLeft />
        </button>
        <span>
          <strong>{slides[at].title}</strong> {at + 1}/{slides.length}
        </span>
        <button type="button" aria-label="next" disabled={at === slides.length - 1} onClick={() => setAt(at + 1)}>
          <ChevronRight />
        </button>
      </div>
      {slides.map((s, i) => (
        <div key={s.title} className="slide" aria-label={s.title} hidden={i !== at}>
          {s.content}
        </div>
      ))}
    </div>
  )
}
