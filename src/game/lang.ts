/**
 * The War Games language: a platoon file names programs, each a list of rules
 * read top to bottom, and the units that run them. No numbers anywhere in a
 * program; the engine turns its words into distances, times and amounts.
 *
 *   army "Steel Rain"
 *   program rifle:
 *     when dying : retreat from nearest enemy
 *     when nearest enemy in range : shoot weakest enemy
 *     otherwise : approach nearest enemy
 *   units:
 *     4 marine rifle
 */

/** A turret is a kind of unit too, so programs can target one, but only an engineer can make one: nobody buys it. */
export type Kind = "marine" | "tank" | "engineer" | "tech" | "turret"
export const KINDS: Kind[] = ["marine", "tank", "engineer", "tech", "turret"]

export interface Target {
  /** who: the unit itself, a pick among enemies or allies, whoever a heard shout named, or a place */
  side: "me" | "enemy" | "ally" | "heard" | "place"
  pick: "nearest" | "farthest" | "weakest" | "strongest"
  health?: "hurt" | "dying"
  kind?: Kind
  topic?: string
  /** for a place: the enemy's end of the field, or this side's own */
  place?: "enemy" | "ours" | "hill"
}

/** What's going on at the hill in the middle of the field, as a unit can ask it. */
type Hill = "ours" | "theirs" | "contested" | "on hill"
const HILL: Record<string, Hill> = {
  "we hold the hill": "ours",
  "they hold the hill": "theirs",
  "hill contested": "contested",
  "on the hill": "on hill",
}

export type Cond =
  | { not: Cond }
  | { self: "dying" | "hurt" | "fresh" | "reloading" | "ready" | "outnumbered" | "outnumbering" | "alone" | "incoming" | Hill }
  | { heard: string }
  | { target: Target; is: Predicate }

export type Predicate =
  | "seen"
  | "in range"
  | "too close"
  | "out of range"
  | "in sight"
  | "hidden"
  | "reloading"
  | "ready"
  | "about to fire"
  | "aiming at me"
  | "dying"
  | "hurt"
  | "fresh"
  | "exposed"
  | "covered"

const PREDICATES: Predicate[] = [
  "about to fire",
  "aiming at me",
  "out of range",
  "in range",
  "too close",
  "in sight",
  "hidden",
  "reloading",
  "ready",
  "dying",
  "hurt",
  "fresh",
  "exposed",
  "covered",
  "seen",
]

export type Verb =
  | "approach"
  | "retreat from"
  | "strafe"
  | "keep range from"
  | "take cover from"
  | "flank"
  | "follow"
  | "hold"
  | "shoot"
  | "fortify between me and"
  | "heal"
  | "shout"
  | "advance"
  | "fall back"
  | "breach"
  | "build turret"
  | "wall off"
  | "repair"

const VERBS: Verb[] = [
  "fortify between me and",
  "build turret",
  "wall off",
  "repair",
  "take cover from",
  "keep range from",
  "retreat from",
  "approach",
  "strafe",
  "flank",
  "follow",
  "hold",
  "shoot",
  "heal",
  "shout",
  "advance",
  "fall back",
  "breach",
]

export interface Action {
  verb: Verb
  target?: Target
  topic?: string
}

export interface Rule {
  when: Cond[]
  then: Action
  line: number
}

export interface Army {
  name: string
  programs: Record<string, Rule[]>
  units: { kind: Kind; program: string }[]
}

/** What each kind costs from a platoon's budget. */
export const COST: Record<Kind, number> = { marine: 2, engineer: 2, tech: 3, tank: 7, turret: 0 }
export const BUDGET = 20

export class ParseError extends Error {}

const fail = (line: number, msg: string): never => {
  throw new ParseError(`line ${line}: ${msg}`)
}

/** Words, with a quoted topic kept as one word. */
const words = (s: string) => s.match(/"[^"]*"|\S+/g) ?? []

const starts = (ws: string[], phrase: string) => {
  const p = phrase.split(" ")
  return p.every((w, i) => ws[i] === w) ? p.length : 0
}

/** A target, read from the start of `ws`; returns it and how many words it took. */
function target(ws: string[], line: number): [Target, number] {
  if (ws[0] === "me") return [{ side: "me", pick: "nearest" }, 1]
  if (ws[0] === "enemy" && ws[1] === "side") return [{ side: "place", pick: "nearest", place: "enemy" }, 2]
  if (ws[0] === "our" && ws[1] === "side") return [{ side: "place", pick: "nearest", place: "ours" }, 2]
  if (ws[0] === "the" && ws[1] === "hill") return [{ side: "place", pick: "nearest", place: "hill" }, 2]
  if (ws[0] === "target" && ws[1] === "of") {
    const topic = ws[2]
    if (!topic?.startsWith('"')) fail(line, `"target of" needs a topic in quotes`)
    return [{ side: "heard", pick: "nearest", topic: topic.slice(1, -1) }, 3]
  }
  let i = 0
  const t: Target = { side: "enemy", pick: "nearest" }
  if (["nearest", "farthest", "weakest", "strongest"].includes(ws[i])) t.pick = ws[i++] as Target["pick"]
  if (ws[i] === "hurt" || ws[i] === "dying") t.health = ws[i++] as Target["health"]
  if (ws[i] !== "enemy" && ws[i] !== "ally") fail(line, `expected "enemy" or "ally", found "${ws[i] ?? "nothing"}"`)
  t.side = ws[i++] as Target["side"]
  if (KINDS.includes(ws[i] as Kind)) t.kind = ws[i++] as Kind
  return [t, i]
}

function cond(text: string, line: number): Cond {
  const ws = words(text)
  if (ws[0] === "not") return { not: cond(ws.slice(1).join(" "), line) }
  const hill = HILL[ws.join(" ")]
  if (hill) return { self: hill }
  if (ws.length === 1 && ["dying", "hurt", "fresh", "reloading", "ready", "outnumbered", "outnumbering", "alone", "incoming"].includes(ws[0])) {
    return { self: ws[0] as "dying" }
  }
  if (ws[0] === "heard") {
    if (!ws[1]?.startsWith('"')) fail(line, `"heard" needs a topic in quotes`)
    return { heard: ws[1].slice(1, -1) }
  }
  const [t, n] = target(ws, line)
  const rest = ws.slice(n)
  if (!rest.length) return { target: t, is: "seen" }
  const is = PREDICATES.find((p) => starts(rest, p) === rest.length)
  if (!is) fail(line, `don't know "${rest.join(" ")}"`)
  return { target: t, is: is! }
}

function action(text: string, line: number): Action {
  const ws = words(text)
  if (ws[0] === "wait") return { verb: "hold" }
  const verb = VERBS.find((v) => starts(ws, v))
  if (!verb) fail(line, `don't know the action "${text}"`)
  let rest = ws.slice(starts(ws, verb!))
  const a: Action = { verb: verb! }
  if (verb === "shout") {
    if (!rest[0]?.startsWith('"')) fail(line, `"shout" needs a topic in quotes`)
    a.topic = rest[0].slice(1, -1)
    rest = rest.slice(1)
    if (rest.length) a.target = target(rest, line)[0]
    return a
  }
  // these need no target: hold still, or move toward the enemy's side or your own
  if (verb === "hold" || verb === "advance" || verb === "fall back") return a
  // a turret goes up in front of the engineer, facing a target if it names one
  if (verb === "build turret") {
    if (rest[0] === "toward") rest = rest.slice(1)
    if (rest.length) a.target = target(rest, line)[0]
    return a
  }
  if (!rest.length) fail(line, `"${verb}" needs a target`)
  const [t, n] = target(rest, line)
  if (n !== rest.length) fail(line, `don't know "${rest.slice(n).join(" ")}"`)
  a.target = t
  return a
}

/** Read a platoon file, or throw a ParseError naming the line. Numbers appear only in the units list. */
export function parse(source: string): Army {
  const army: Army = { name: "unnamed", programs: {}, units: [] }
  let program: Rule[] | undefined
  let inUnits = false
  source.split("\n").forEach((raw, idx) => {
    const line = idx + 1
    const text = raw.replace(/#.*/, "").trim()
    if (!text) return
    const name = text.match(/^army\s+"([^"]+)"$/)
    if (name) return void (army.name = name[1])
    const head = text.match(/^program\s+([\w-]+)\s*:$/)
    if (head) {
      program = army.programs[head[1]] = []
      inUnits = false
      return
    }
    if (text === "units:") {
      inUnits = true
      program = undefined
      return
    }
    if (inUnits) {
      const m = text.match(/^(\d+)\s+(marine|tank|engineer|tech)\s+([\w-]+)$/)
      if (!m) fail(line, `a unit line is "<count> <kind> <program>"`)
      for (let i = 0; i < Number(m![1]); i++) army.units.push({ kind: m![2] as Kind, program: m![3] })
      return
    }
    if (!program) fail(line, `a rule must sit under "program <name>:"`)
    if (/\d/.test(text.replace(/"[^"]*"/g, ""))) fail(line, `programs can't contain numbers`)
    const rule = text.match(/^(when\s+(.+?)|otherwise)\s*:\s*(.+)$/)
    if (!rule) fail(line, `a rule is "when <condition> : <action>" or "otherwise : <action>"`)
    const when = rule![2] ? rule![2].split(/\s+and\s+/).map((c) => cond(c, line)) : []
    program!.push({ when, then: action(rule![3], line), line })
  })
  for (const u of army.units) if (!army.programs[u.program]) throw new ParseError(`units: no program named "${u.program}"`)
  const spent = army.units.reduce((sum, u) => sum + COST[u.kind], 0)
  if (spent > BUDGET) throw new ParseError(`units cost ${spent}, over the budget of ${BUDGET}`)
  if (!army.units.length) throw new ParseError(`no units`)
  return army
}
