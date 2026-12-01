"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "./glyphs"

export interface Step {
  title: string
  text: string
  tables?: { name: string; columns: string[]; rows: string[][]; highlight?: string[]; sum?: string }[]
  notes?: string[]
  /** an ask, reduced to what's stored for it */
  reductions?: { name: string; ask: string; to: string; note: string }[]
}

/** ‹ title ›, then that step's tables (one field per line) or reductions, and a line about them. */
export default function Steps({ steps }: { steps: Step[] }) {
  const [at, setAt] = useState(0)
  const step = steps[at]
  return (
    <div className="steps">
      <div className="steps-head">
        <button type="button" aria-label="previous" disabled={at === 0} onClick={() => setAt(at - 1)}>
          <ChevronLeft />
        </button>
        <span>
          <strong>{step.title}</strong> {at + 1}/{steps.length}
        </span>
        <button type="button" aria-label="next" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="steps-visual">
        {step.tables?.map((t) => (
          <div className="steps-table" key={t.name}>
            <div className="steps-name">{t.name}</div>
            <table>
              <tbody>
                {t.columns.map((c, j) => {
                  const lit = t.highlight?.includes(c) ? "lit" : undefined
                  return (
                    <tr key={c}>
                      <th className={lit}>{c}</th>
                      {t.rows.map((r, i) => (
                        <td key={i} className={lit}>
                          {r[j]}
                        </td>
                      ))}
                      {t.sum && <td className={lit}>{lit ? `= ${t.sum}` : ""}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ))}
        {step.reductions?.map((r) => (
          <div className="steps-reduction" key={r.name}>
            <div className="steps-name">{r.name}</div>
            <div className="steps-ask">{r.ask}</div>
            <div className="steps-arrow" aria-hidden="true">
              ↓
            </div>
            <div className="steps-to lit">{r.to}</div>
            <div className="steps-note">{r.note}</div>
          </div>
        ))}
        {step.notes && (
          <ul className="steps-notes">
            {step.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </div>
      <p>{step.text}</p>
    </div>
  )
}
