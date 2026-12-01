"use client"

import { useState } from "react"

/** "<label>: [option ▾]", then only the chosen option's section. */
export default function Choose({ label, options }: { label: string; options: { title: string; content: React.ReactNode }[] }) {
  const [chosen, setChosen] = useState(0)
  return (
    <>
      <label className="choose">
        {label}:{" "}
        <select value={chosen} onChange={(e) => setChosen(Number(e.target.value))}>
          {options.map((o, i) => (
            <option key={o.title} value={i}>
              {o.title}
            </option>
          ))}
        </select>
      </label>
      {options.map((o, i) => (
        <section key={o.title} aria-label={o.title} hidden={i !== chosen}>
          {o.content}
        </section>
      ))}
    </>
  )
}
