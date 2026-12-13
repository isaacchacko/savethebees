"use client"

import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { BUYABLE, COST, KEYWORDS, PREDICATES, SELF, VERBS, check, describe, suggest, tokenize, wordAt, type Army, type Kind, type Suggestion, type Warning, type Word } from "@/game/lang"

/** A starter program for each kind a platoon can buy, to add with one click. */
const TEMPLATES: Record<Exclude<Kind, "turret">, string> = {
  marine: `program rifle:
  when shell incoming : strafe nearest enemy tank
  when dying : retreat from nearest enemy
  when nearest enemy in range : shoot weakest enemy
  when nearest enemy seen : approach nearest enemy
  when they hold the hill : approach the hill
  otherwise : advance`,
  tank: `program cannon:
  when nearest enemy too close : retreat from nearest enemy
  when nearest enemy in range : shoot nearest enemy
  when nearest enemy covered : breach nearest enemy
  otherwise : approach the hill`,
  engineer: `program builder:
  when on the hill and not my turret stands : build turret toward enemy side
  when nearest hurt ally tank : repair nearest hurt ally tank
  when nearest enemy near : retreat from nearest enemy
  otherwise : approach the hill`,
  tech: `program medic:
  when nearest enemy seen : shout "focus" weakest enemy
  when hurt ally : heal weakest hurt ally
  when dying : retreat from nearest enemy
  otherwise : follow strongest ally`,
}

const ROLE_NAMES: Record<string, string> = {
  verb: "action",
  predicate: "about a target",
  self: "condition",
  pick: "which one",
  health: "health",
  side: "side",
  kind: "unit",
  place: "place",
  keyword: "word",
  topic: "topic",
  name: "name",
}

/** A word's help, with `quoted` parts shown as the language's own words. */
const Doc = ({ text }: { text: string }) => <>{text.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>

interface Props {
  source: string
  onChange: (source: string) => void
  /** the parsed platoon, or the parse error */
  army?: Army
  error?: string
}

/** A text box for platoon files that colors the words, suggests what can come next, and explains the word under the cursor. */
export default function Editor({ source, onChange, army, error }: Props) {
  const area = useRef<HTMLTextAreaElement>(null)
  const layer = useRef<HTMLPreElement>(null)
  const caretMark = useRef<HTMLSpanElement>(null)
  const [caret, setCaret] = useState(0)
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState(0)
  const [at, setAt] = useState({ x: 0, y: 0 })
  /** where the cursor goes after an edit made here */
  const pending = useRef<number | undefined>(undefined)

  const lines = source.split("\n")
  const caretLine = source.slice(0, caret).split("\n").length - 1
  // a line still being typed isn't wrong yet
  const errorLine = Number(/^line (\d+)/.exec(error ?? "")?.[1]) || undefined
  const typing = errorLine === caretLine + 1
  const warnings: Warning[] = useMemo(() => (army ? check(army) : []), [army])
  const warned = new Set(warnings.map((w) => w.line))
  const caretCol = caret - source.slice(0, caret).lastIndexOf("\n") - 1
  const here: Word | undefined = wordAt(lines[caretLine] ?? "", caretCol)
  const offer = useMemo(() => suggest(source, caret), [source, caret])
  const items = offer.items.slice(0, 40)
  const showing = open && items.length > 0

  useLayoutEffect(() => {
    if (pending.current !== undefined && area.current) {
      area.current.selectionStart = area.current.selectionEnd = pending.current
      setCaret(pending.current)
      pending.current = undefined
    }
    const m = caretMark.current
    const a = area.current
    if (m && a) setAt({ x: m.offsetLeft - a.scrollLeft, y: m.offsetTop + m.offsetHeight - a.scrollTop })
  }, [source, caret])

  const edit = (from: number, to: number, text: string, keepOpen = true) => {
    pending.current = from + text.length
    onChange(source.slice(0, from) + text + source.slice(to))
    setOpen(keepOpen)
    setPick(0)
  }

  const accept = (s: Suggestion) => {
    // replace the word being typed, and what's left of it after the cursor
    const tail = /^[\w-]*/.exec(source.slice(caret))![0]
    edit(offer.from, caret + tail.length, s.insert, !s.insert.endsWith(":") && s.insert !== '"')
  }

  /** Put a word in at the cursor, from the reference or a template. */
  const insert = (text: string) => {
    const a = area.current
    const from = a?.selectionStart ?? source.length
    const to = a?.selectionEnd ?? from
    const before = source.slice(0, from)
    const pad = before && !/\s$/.test(before) ? " " : ""
    edit(from, to, pad + text + " ")
    a?.focus()
  }

  const addTemplate = (kind: Exclude<Kind, "turret">) => {
    const units = source.search(/^units:/m)
    const block = TEMPLATES[kind] + "\n\n"
    const name = /program ([\w-]+)/.exec(TEMPLATES[kind])![1]
    let next = units >= 0 ? source.slice(0, units) + block + source.slice(units) : source + "\n" + block + "units:\n"
    // and one unit to run it
    next = next.replace(/\s*$/, "\n") + `  1 ${kind} ${name}\n`
    pending.current = (units >= 0 ? units : source.length + 1) + block.length
    onChange(next)
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const a = e.currentTarget
    if (showing) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        setPick((p) => (p + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length)
        return
      }
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault()
        accept(items[Math.min(pick, items.length - 1)])
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        return
      }
    }
    if (e.key === " " && e.ctrlKey) {
      e.preventDefault()
      setOpen(true)
      return
    }
    if (e.key === "Tab") {
      e.preventDefault()
      edit(a.selectionStart, a.selectionEnd, "  ", false)
      return
    }
    if (e.key === "Enter") {
      // keep the indent, and indent under a program or the units list
      e.preventDefault()
      const line = source.slice(0, a.selectionStart).split("\n").at(-1)!
      const indent = /^\s*/.exec(line)![0] || (/^(program\s.*|units)\s*:\s*$/.test(line.trim()) ? "  " : "")
      edit(a.selectionStart, a.selectionEnd, "\n" + indent, true)
    }
  }

  return (
    <div className="war-games-editor-box">
      <div className="war-games-text">
        <pre ref={layer} className="war-games-layer" aria-hidden>
          {lines.map((line, i) => {
            const mark = i === caretLine ? caretCol : -1
            let col = 0
            return (
              <div key={i} className={i + 1 === errorLine && !typing ? "is-error" : warned.has(i + 1) ? "is-warned" : undefined}>
                {tokenize(line).map((t, k) => {
                  const from = col
                  col += t.text.length
                  if (mark >= from && mark < col) {
                    const cut = mark - from
                    return (
                      <span key={k} className={`t-${t.role}`}>
                        {t.text.slice(0, cut)}
                        <span ref={caretMark} />
                        {t.text.slice(cut)}
                      </span>
                    )
                  }
                  return (
                    <span key={k} className={`t-${t.role}`}>
                      {t.text}
                    </span>
                  )
                })}
                {mark >= col && <span ref={caretMark} />}
                {/* an empty line still takes a line's height */}
                {!line && "\u200b"}
              </div>
            )
          })}
        </pre>
        <textarea
          ref={area}
          id="platoon"
          value={source}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          onChange={(e) => {
            onChange(e.target.value)
            setCaret(e.target.selectionStart)
            setOpen(true)
            setPick(0)
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onClick={() => setOpen(false)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
          onScroll={(e) => {
            if (layer.current) {
              layer.current.scrollTop = e.currentTarget.scrollTop
              layer.current.scrollLeft = e.currentTarget.scrollLeft
            }
          }}
        />
        {showing && (
          <ul className="war-games-suggest" role="listbox" style={{ left: at.x, top: at.y }}>
            {items.map((s, i) => (
              <li
                key={s.insert}
                role="option"
                aria-selected={i === pick}
                onMouseDown={(e) => {
                  e.preventDefault()
                  accept(s)
                }}
                onMouseEnter={() => setPick(i)}
              >
                <span className={`t-${s.role}`}>{s.insert.trim() || s.insert}</span>
                <small>{ROLE_NAMES[s.role]}</small>
              </li>
            ))}
            {items[pick] && (
              <li className="war-games-suggest-doc">
                <Doc text={items[pick].doc} />
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="war-games-status">
        {error && !typing ? <p className="war-games-error">{error}</p> : null}
        {warnings.map((w) => (
          <p key={`${w.line}${w.message}`} className="war-games-warning">
            line {w.line}: {w.message}
          </p>
        ))}
        <p className="war-games-here">
          {here ? (
            <>
              <b className={`t-${here.role}`}>{here.text}</b> <small>{ROLE_NAMES[here.role]}</small> · <Doc text={here.doc} />
            </>
          ) : (
            <>Type, and the words that can come next appear; Tab or Enter takes one, Ctrl+Space shows them again.</>
          )}
        </p>
      </div>

      <div className="war-games-templates">
        add a program for{" "}
        {BUYABLE.map((k) => (
          <button key={k} onClick={() => addTemplate(k as Exclude<Kind, "turret">)}>
            {k} · {COST[k]}
          </button>
        ))}
      </div>

      <Reference onWord={insert} />
    </div>
  )
}

/** The whole language, from the same vocabulary the parser reads; each word explains itself and goes in at the cursor. */
function Reference({ onWord }: { onWord: (text: string) => void }) {
  const group = (title: string, ws: string[], note?: string) => (
    <section>
      <h4>{title}</h4>
      {note && <p>{note}</p>}
      <p className="war-games-chips">
        {ws.map((w) => {
          const d = describe(w)
          return (
            <button key={w} className={`t-${d?.role ?? "keyword"}`} title={d?.doc.replaceAll("`", "")} onMouseDown={(e) => e.preventDefault()} onClick={() => onWord(w)}>
              {w}
            </button>
          )
        })}
      </p>
    </section>
  )
  return (
    <aside className="war-games-words" aria-label="the language">
      <p>
        A program is rules read top to bottom: <code>when</code> condition <code>and</code> condition <code>:</code> action, then <code>otherwise :</code> action. The first rule whose conditions all hold
        runs. Hover a word to see what it means, and click it to put it in.
      </p>
      {group("Targets", ["nearest", "farthest", "weakest", "strongest", "hurt", "dying", "enemy", "ally", ...BUYABLE, "turret", "me", "target of"], "T below is a target: [which one] [health] enemy or ally [unit], like weakest hurt enemy marine.")}
      {group("Places", ["the hill", "enemy side", "our side"])}
      {group("About yourself", Object.keys(SELF).concat("heard"))}
      {group("About a target: T …", Object.keys(PREDICATES))}
      {group("Actions", [...Object.keys(VERBS), "wait"])}
      {group("Joining", ["and", "not", "otherwise", "toward"].filter((k) => k in KEYWORDS))}
    </aside>
  )
}
