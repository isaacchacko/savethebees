"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { BUDGET, COST, parse, type Army, type Kind } from "@/game/lang"
import type { Result } from "@/game/sim"
import type { Fight } from "./WarGamesScene"

// three.js and the physics load only when someone opens the game
const WarGamesScene = dynamic(() => import("./WarGamesScene"), { ssr: false })

/** The archetypes there are to fight, by file. */
const FOES = ["hive", "artillery", "kite", "rush", "armor", "fortress"]
const SAVED = "war-games-platoon"

const STARTER = `army "My Platoon"

# A program is rules read top to bottom; the first whose conditions all hold
# sets what a unit does. No numbers: the engine turns the words into them.

program rifle:
  when incoming : strafe nearest enemy
  when ready and nearest enemy in range and nearest enemy exposed : shoot nearest enemy
  when nearest enemy seen : approach nearest enemy
  otherwise : advance

program medic:
  when hurt ally : heal weakest hurt ally
  otherwise : follow nearest ally

units:
  5 marine rifle
  1 tech medic
`

const read = () => {
  try {
    return localStorage.getItem(SAVED) ?? STARTER
  } catch {
    return STARTER
  }
}

type View = "watch" | "edit" | "fight" | "result"

/** A platoon file read for the editor: the army, or the line that's wrong and why, and what it costs. */
function check(source: string): { army?: Army; error?: string; cost: number } {
  try {
    const army = parse(source)
    return { army, cost: army.units.reduce((s, u) => s + COST[u.kind], 0) }
  } catch (e) {
    return { error: (e as Error).message, cost: 0 }
  }
}

/** How each kind did for one side: shots and hits, damage, healing, deaths. */
function tally(result: Result, team: 0 | 1) {
  const rows = new Map<Kind, { n: number; shots: number; hits: number; dealt: number; healed: number; died: number }>()
  for (const u of result.units.filter((u) => u.team === team)) {
    const r = rows.get(u.kind) ?? { n: 0, shots: 0, hits: 0, dealt: 0, healed: 0, died: 0 }
    r.n++
    r.shots += u.shots
    r.hits += u.hits
    r.dealt += u.dealt
    r.healed += u.healed
    r.died += u.hp <= 0 ? 1 : 0
    rows.set(u.kind, r)
  }
  return [...rows]
}

/**
 * War Games, to watch or to play. Watching, archetypes fight each other. To
 * play, write a platoon, pick an archetype to fight, and watch your units do
 * what you told them; then read how it went, change it, and go again.
 */
export default function Play() {
  const [view, setView] = useState<View>("watch")
  const [source, setSource] = useState(STARTER)
  const [foe, setFoe] = useState(FOES[0])
  const [foes, setFoes] = useState<Record<string, Army>>({})
  const [fight, setFight] = useState<Fight>()
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [result, setResult] = useState<Result>()

  useEffect(() => setSource(read()), [])
  useEffect(() => {
    try {
      localStorage.setItem(SAVED, source)
    } catch {}
  }, [source])
  useEffect(() => {
    Promise.all(FOES.map((f) => fetch(`/war/${f}.war`).then((r) => r.text()))).then((texts) =>
      setFoes(Object.fromEntries(texts.map((t, i) => [FOES[i], parse(t)]))),
    )
  }, [])

  const mine = useMemo(() => check(source), [source])
  const ready = !!mine.army && !!foes[foe]

  const go = () => {
    if (!ready) return
    setResult(undefined)
    setPaused(false)
    setFight({ mine: mine.army!, foe: foes[foe], seed: Math.floor(Math.random() * 1e9) })
    setView("fight")
  }
  const watch = () => {
    setFight(undefined)
    setResult(undefined)
    setView("watch")
  }

  return (
    <>
      <WarGamesScene
        fight={fight}
        speed={speed}
        paused={paused}
        onOver={(r) => {
          setResult(r)
          setView("result")
        }}
      />

      {(view === "watch" || view === "fight") && (
        <dl>
          <dt>Marine</dt>
          <dd>shoots, and moves and fires quickest</dd>
          <dt>Tank</dt>
          <dd>shells from range, and blasts craters in walls and ground</dd>
          <dt>Engineer</dt>
          <dd>builds walls and turrets, and repairs tanks and turrets</dd>
          <dt>Tech</dt>
          <dd>heals soldiers, and is the only one who can shout</dd>
        </dl>
      )}

      <nav className="war-games-modes">
        {view === "watch" ? (
          <button onClick={() => setView("edit")}>Play</button>
        ) : view === "fight" ? (
          <>
            <button onClick={() => setPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
            {[1, 2, 4].map((s) => (
              <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                {s}×
              </button>
            ))}
            <button onClick={() => setView("edit")}>Give up</button>
          </>
        ) : (
          <button onClick={watch}>Watch</button>
        )}
      </nav>

      {view === "edit" && (
        <div className="war-games-panel war-games-editor">
          <div className="war-games-code">
            <label htmlFor="platoon">Your platoon</label>
            <textarea id="platoon" value={source} spellCheck={false} onChange={(e) => setSource(e.target.value)} />
            <p className={mine.error ? "war-games-error" : "war-games-ok"}>
              {mine.error ?? `${mine.army!.units.length} units, ${mine.cost} of ${BUDGET} points`}
            </p>
            <div className="war-games-go">
              <label>
                against{" "}
                <select value={foe} onChange={(e) => setFoe(e.target.value)}>
                  {FOES.map((f) => (
                    <option key={f} value={f}>
                      {foes[f]?.name ?? f}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={go} disabled={!ready}>
                Fight
              </button>
              <button onClick={() => setSource(STARTER)}>Start over</button>
            </div>
          </div>
          <Words />
        </div>
      )}

      {view === "result" && result && (
        <div className="war-games-panel war-games-result">
          <h3>{result.winner === "draw" ? "Draw" : result.winner === 0 ? "You win" : `${fight?.foe.name} wins`}</h3>
          <p>
            {Math.round(result.time)} s · your health left {Math.round(result.left[0] * 100)}%, theirs {Math.round(result.left[1] * 100)}%
          </p>
          <div className="war-games-tallies">
            {([0, 1] as const).map((team) => (
              <table key={team}>
                <caption>{team === 0 ? fight?.mine.name : fight?.foe.name}</caption>
                <tbody>
                  {tally(result, team).map(([kind, r]) => (
                    <tr key={kind}>
                      <th>
                        {r.n} {kind}
                      </th>
                      <td>{r.shots ? `${Math.round((100 * r.hits) / r.shots)}% of ${r.shots} shots` : "no shots"}</td>
                      <td>{Math.round(r.dealt)} dealt</td>
                      <td>{r.healed ? `${Math.round(r.healed)} mended` : ""}</td>
                      <td>{r.died} died</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <div className="war-games-go">
            <button onClick={() => setView("edit")}>Change it</button>
            <button onClick={go}>Again</button>
          </div>
        </div>
      )}
    </>
  )
}

/** The whole language on one page, beside the editor. */
function Words() {
  return (
    <aside className="war-games-words" aria-label="the language">
      <h4>Units</h4>
      <p>
        <b>marine</b> 2 · rifle, quick. <b>tank</b> 7 · cannon, long range, craters. <b>engineer</b> 2 · builds walls and turrets, repairs tanks and turrets.{" "}
        <b>tech</b> 3 · heals soldiers, shouts. Budget {BUDGET}.
      </p>
      <h4>Rules</h4>
      <p>
        <code>when</code> condition <code>and</code> condition <code>:</code> action, or <code>otherwise :</code> action. Units: <code>4 marine rifle</code>.
      </p>
      <h4>Targets</h4>
      <p>
        [nearest, farthest, weakest, strongest] [hurt, dying] enemy or ally [marine, tank, engineer, tech, turret] · <code>target of &quot;topic&quot;</code> · <code>me</code> · places: <code>the hill</code>, <code>enemy side</code>, <code>our side</code>
      </p>
      <h4>Conditions</h4>
      <p>
        Yourself: dying, hurt, fresh, reloading, ready, incoming, alone, outnumbered, outnumbering, heard &quot;topic&quot;, we hold the hill, they hold the hill, hill contested, on the hill. A target: seen, in range, too close, out of
        range, in sight, hidden, exposed, covered, reloading, ready, about to fire, aiming at me, dying, hurt, fresh. <code>not</code> before any.
      </p>
      <h4>Actions</h4>
      <p>
        advance, fall back, approach, retreat from, strafe, keep range from, flank, follow, take cover from, hold, shoot, breach (tank), heal (tech), shout
        &quot;topic&quot; (tech), fortify between me and, wall off, build turret [toward], repair (engineer).
      </p>
    </aside>
  )
}
