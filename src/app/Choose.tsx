"use client"

import { useEffect, useState } from "react"

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-")

/**
 * "<label>: [option ▾]", then only the chosen option's section. The choice is
 * kept in the url (?i-care-about=trains), so a reload or a shared link keeps it.
 */
export default function Choose({ label, options }: { label: string; options: { title: string; content: React.ReactNode }[] }) {
  const [chosen, setChosen] = useState(0)
  const key = slug(label)

  useEffect(() => {
    const kept = new URLSearchParams(location.search).get(key)
    const i = options.findIndex((o) => slug(o.title) === kept)
    if (i > 0) setChosen(i)
  }, [key, options])

  const choose = (i: number) => {
    setChosen(i)
    const url = new URL(location.href)
    if (i === 0) url.searchParams.delete(key)
    else url.searchParams.set(key, slug(options[i].title))
    history.replaceState(history.state, "", url)
  }
  // picks the kept option as the page is parsed, before it's drawn, so a
  // reload doesn't show the first one for a moment
  const early = `(()=>{const r=document.getElementById(${JSON.stringify(`choose-${key}`)}),v=new URLSearchParams(location.search).get(${JSON.stringify(key)}),s=[...r.querySelectorAll(":scope>section")],i=s.findIndex(x=>x.dataset.option===v);if(i>0){s.forEach((x,j)=>x.hidden=j!==i);r.querySelector("select").value=i}})()`

  return (
    <div id={`choose-${key}`} className="choose-root">
      <label className="choose">
        {label}:{" "}
        <select value={chosen} onChange={(e) => choose(Number(e.target.value))} suppressHydrationWarning>
          {options.map((o, i) => (
            <option key={o.title} value={i}>
              {o.title}
            </option>
          ))}
        </select>
      </label>
      {options.map((o, i) => (
        <section key={o.title} aria-label={o.title} data-option={slug(o.title)} hidden={i !== chosen} suppressHydrationWarning>
          {o.content}
        </section>
      ))}
      <script dangerouslySetInnerHTML={{ __html: early }} />
    </div>
  )
}
