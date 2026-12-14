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
 *
 * Every word lives once, with what it means, in the vocabulary below; the
 * parser reads by it, and so do the editor's suggestions, help and checks.
 */

/** A turret is a kind of unit too, so programs can target one, but only an engineer can make one: nobody buys it. */
export type Kind = "marine" | "tank" | "engineer" | "tech" | "turret"
export const KINDS: Kind[] = ["marine", "tank", "engineer", "tech", "turret"]
/** The kinds a platoon can buy. */
export const BUYABLE: Kind[] = ["marine", "tank", "engineer", "tech"]

export interface Target {
  /** who: the unit itself, a pick among enemies or allies, whoever a heard shout named, or a place */
  side: "me" | "enemy" | "ally" | "heard" | "place"
  pick: "nearest" | "farthest" | "weakest" | "strongest"
  health?: "hurt" | "dying"
  kind?: Kind
  topic?: string
  /** for a place: the enemy's end of the field, this side's own, or the hill in the middle */
  place?: "enemy" | "ours" | "hill"
}

/** Things a unit can ask about itself and the match, needing no target. */
export type SelfCond =
  | "dying"
  | "hurt"
  | "fresh"
  | "reloading"
  | "ready"
  | "outnumbered"
  | "outnumbering"
  | "alone"
  | "incoming"
  | "shell incoming"
  | "bullet incoming"
  | "my turret stands"
  | "ours"
  | "theirs"
  | "contested"
  | "on hill"

export type Cond = { not: Cond } | { self: SelfCond } | { heard: string } | { target: Target; is: Predicate }

export type Predicate =
  | "seen"
  | "in range"
  | "too close"
  | "out of range"
  | "near"
  | "far"
  | "in sight"
  | "hidden"
  | "reloading"
  | "ready"
  | "about to fire"
  | "aiming at me"
  | "can hit me"
  | "dying"
  | "hurt"
  | "fresh"
  | "exposed"
  | "covered"

export type Verb =
  | "approach"
  | "close in on"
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
  units: { kind: Kind; program: string; line: number }[]
}

/** What each kind costs from a platoon's budget. */
export const COST: Record<Kind, number> = { marine: 2, engineer: 2, tech: 3, tank: 7, turret: 0 }
export const BUDGET = 20

// ---------- the vocabulary ----------

/** What a word or phrase is in a rule. */
export type Role = "keyword" | "pick" | "health" | "side" | "kind" | "place" | "predicate" | "self" | "verb" | "topic"

export interface Word {
  text: string
  role: Role
  doc: string
}

/** How an action takes its target: it must have one, it takes none, or one is optional (after `toward`, for a turret). */
type Takes = "target" | "none" | "optional" | "topic"

/** Every action: what it does, how it takes a target, which kinds can do it, and whether a place can be its target. */
export const VERBS: Record<Verb, { doc: string; takes: Takes; who?: Kind[]; place?: boolean }> = {
  approach: { doc: "move toward T until it's well within your range (to within reach if you have no gun); toward a place, until you're there", takes: "target", place: true },
  "close in on": { doc: "move right up to T, as near as your gun lets you fire, or near enough to stand inside a tank's minimum range", takes: "target" },
  "retreat from": { doc: "move straight away from T", takes: "target", place: true },
  strafe: { doc: "move side to side across T's line of fire, facing it: shots fired where you stood miss", takes: "target" },
  "keep range from": { doc: "stay near the edge of your range from T, strafing there", takes: "target" },
  "take cover from": { doc: "go to the nearest spot behind tall ground or a wall from T", takes: "target" },
  flank: { doc: "move round to T's side, out of the line it faces", takes: "target" },
  follow: { doc: "stay within a couple of steps of T", takes: "target" },
  hold: { doc: "stand still (`wait` means the same)", takes: "none" },
  shoot: { doc: "turn onto T, steady, and fire once loaded, in range, in sight and with a clear line. It already waits for the reload: no need to check `ready` first", takes: "target", who: ["marine", "tank", "turret"] },
  "fortify between me and": { doc: "raise the ground a step between you and T, every few moments", takes: "target", who: ["engineer"], place: true },
  "wall off": { doc: "build a line of wall across T's way in, along the line first, then up", takes: "target", who: ["engineer"], place: true },
  "build turret": { doc: "put up a turret in front of you, facing T if you name one (`build turret toward T`); no limit: check `my turret stands` to build only one", takes: "optional", who: ["engineer"], place: true },
  repair: { doc: "walk to T, a tank or a turret, and mend it", takes: "target", who: ["engineer"] },
  heal: { doc: "walk to T, a soldier (marine, engineer or tech), and mend it", takes: "target", who: ["tech"] },
  shout: { doc: 'call out a topic, and a target if you name one, to every ally near you: `shout "focus" weakest enemy`', takes: "topic", who: ["tech"] },
  breach: { doc: "shell the ground or wall between you and T, to open a way through", takes: "target", who: ["tank"] },
  advance: { doc: "head for the nearest place an enemy was last seen, else the enemy's end of the field", takes: "none" },
  "fall back": { doc: "head back toward your own end of the field", takes: "none" },
}

export const PREDICATES: Record<Predicate, string> = {
  seen: "T exists: some unit like it is in view (the same as naming T alone)",
  "in range": "your gun can reach T",
  "too close": "T is inside your own gun's minimum range (only a tank has one)",
  "out of range": "T is beyond your gun's reach",
  near: "T is a few steps away, close enough to rush",
  far: "T is well beyond rifle range",
  "in sight": "you can see T",
  hidden: "you know of T, but can't see it",
  reloading: "T's gun is reloading",
  ready: "T's gun is loaded",
  "about to fire": "T is loaded and steadying its aim",
  "aiming at me": "T is shooting at you",
  "can hit me": "T has a gun, can see you, and you're inside its range: outside its minimum and within its reach",
  dying: "T is below a third of its health",
  hurt: "T is below seven tenths of its health",
  fresh: "T is at seven tenths of its health or more",
  exposed: "nothing stands between your gun and T",
  covered: "ground or a wall stands between your gun and T (a tank shell goes through built wall up to three cells thick)",
}

export const SELF: Record<string, { cond: SelfCond; doc: string }> = {
  dying: { cond: "dying", doc: "you're below a third of your health" },
  hurt: { cond: "hurt", doc: "you're below seven tenths of your health" },
  fresh: { cond: "fresh", doc: "you're at seven tenths of your health or more" },
  reloading: { cond: "reloading", doc: "your gun is reloading" },
  ready: { cond: "ready", doc: "your gun is loaded" },
  outnumbered: { cond: "outnumbered", doc: "you see more enemies than you have allies close by" },
  outnumbering: { cond: "outnumbering", doc: "you have more allies close by than enemies in sight" },
  alone: { cond: "alone", doc: "no ally is close by" },
  incoming: { cond: "incoming", doc: "an enemy shot fired at you is in flight" },
  "shell incoming": { cond: "shell incoming", doc: "a tank shell fired at you is in flight: slow, and worth dodging" },
  "bullet incoming": { cond: "bullet incoming", doc: "a bullet fired at you is in flight: fast, and hard to dodge but at long range" },
  "my turret stands": { cond: "my turret stands", doc: "a turret you built is still standing (engineers)" },
  "we hold the hill": { cond: "ours", doc: "only your side is on the hill" },
  "they hold the hill": { cond: "theirs", doc: "only the enemy is on the hill" },
  "hill contested": { cond: "contested", doc: "both sides are on the hill" },
  "on the hill": { cond: "on hill", doc: "you're on the hill" },
}

const PICKS: Record<Target["pick"], string> = {
  nearest: "the closest one (the default)",
  farthest: "the one furthest off",
  weakest: "the one with the least health left",
  strongest: "the one with the most health left",
}
const HEALTHS: Record<NonNullable<Target["health"]>, string> = {
  hurt: "only those below seven tenths of their health",
  dying: "only those below a third of their health",
}
const KIND_DOCS: Record<Kind, string> = {
  marine: "a rifleman: quick, and the cheapest gun",
  tank: "a slow, tough cannon whose shells crater ground and walls",
  engineer: "builds walls and turrets, repairs tanks and turrets",
  tech: "heals soldiers, and is the only one who can shout",
  turret: "an engineer's gun on a post",
}
const PLACES: Record<string, { place: NonNullable<Target["place"]>; doc: string }> = {
  "the hill": { place: "hill", doc: "the plateau in the middle of the field" },
  "enemy side": { place: "enemy", doc: "the enemy's end of the field, straight ahead of you" },
  "our side": { place: "ours", doc: "your own end of the field" },
}

/** The words that start a rule, and that join a rule's parts. */
export const KEYWORDS: Record<string, string> = {
  when: "a rule: `when <condition> [and <condition>] : <action>`",
  otherwise: "the rule for when no other applies: `otherwise : <action>`",
  and: "both conditions must hold",
  not: "the condition after it must not hold",
  ":": "between a rule's conditions and its action",
  program: "starts a program: `program <name>:` then its rules, indented",
  "units:": "starts the list of units: `<count> <kind> <program>`",
  army: 'names your platoon: `army "<name>"`',
  heard: 'a shout on this topic was heard recently: `heard "<topic>"`',
  "target of": 'whoever the last shout on this topic named: `target of "<topic>"`',
  me: "you",
  toward: "which way a turret faces: `build turret toward <target>`",
}

/** A word or phrase, as the editor shows it. */
export function describe(text: string): Word | undefined {
  if (text in VERBS) return { text, role: "verb", doc: VERBS[text as Verb].doc + (VERBS[text as Verb].who ? ` (${VERBS[text as Verb].who!.join(", ")} only)` : "") }
  if (text in PREDICATES) return { text, role: "predicate", doc: PREDICATES[text as Predicate] }
  if (text in SELF) return { text, role: "self", doc: SELF[text].doc }
  if (text in PICKS) return { text, role: "pick", doc: PICKS[text as Target["pick"]] }
  if (text in HEALTHS) return { text, role: "health", doc: HEALTHS[text as "hurt"] }
  if (text === "enemy" || text === "ally") return { text, role: "side", doc: text === "enemy" ? "an enemy you can see" : "one of your own side" }
  if (text in KIND_DOCS) return { text, role: "kind", doc: KIND_DOCS[text as Kind] }
  if (text in PLACES) return { text, role: "place", doc: PLACES[text].doc }
  if (text in KEYWORDS) return { text, role: "keyword", doc: KEYWORDS[text] }
  if (text === "wait") return { text, role: "verb", doc: VERBS.hold.doc }
}

// ---------- reading a file ----------

export class ParseError extends Error {
  line?: number
  constructor(message: string, line?: number) {
    super(line ? `line ${line}: ${message}` : message)
    this.line = line
  }
}

const fail = (line: number, msg: string): never => {
  throw new ParseError(msg, line)
}

/** Words, with a quoted topic kept as one word. */
const words = (s: string) => s.match(/"[^"]*"?|\S+/g) ?? []

/** How many words of `ws` a phrase takes from the start, or 0 if it isn't there. */
const starts = (ws: string[], phrase: string) => {
  const p = phrase.split(" ")
  return p.every((w, i) => ws[i] === w) ? p.length : 0
}

/** The longest of some phrases that `ws` starts with. */
const longest = (ws: string[], phrases: string[]) => phrases.filter((p) => starts(ws, p)).sort((a, b) => b.split(" ").length - a.split(" ").length)[0]

/** A target, read from the start of `ws`; returns it and how many words it took. */
function target(ws: string[], line: number): [Target, number] {
  if (ws[0] === "me") return [{ side: "me", pick: "nearest" }, 1]
  const place = longest(ws, Object.keys(PLACES))
  if (place) return [{ side: "place", pick: "nearest", place: PLACES[place].place }, place.split(" ").length]
  if (ws[0] === "target" && ws[1] === "of") {
    const topic = ws[2]
    if (!topic?.startsWith('"')) fail(line, `"target of" needs a topic in quotes`)
    return [{ side: "heard", pick: "nearest", topic: topic.slice(1, -1) }, 3]
  }
  let i = 0
  const t: Target = { side: "enemy", pick: "nearest" }
  if (ws[i] in PICKS) t.pick = ws[i++] as Target["pick"]
  if (ws[i] in HEALTHS) t.health = ws[i++] as Target["health"]
  if (ws[i] !== "enemy" && ws[i] !== "ally") fail(line, `expected "enemy" or "ally", found "${ws[i] ?? "nothing"}"`)
  t.side = ws[i++] as Target["side"]
  if (KINDS.includes(ws[i] as Kind)) t.kind = ws[i++] as Kind
  return [t, i]
}

function cond(text: string, line: number): Cond {
  const ws = words(text)
  if (ws[0] === "not") return { not: cond(ws.slice(1).join(" "), line) }
  const self = SELF[ws.join(" ")]
  if (self) return { self: self.cond }
  if (ws[0] === "heard") {
    if (!ws[1]?.startsWith('"')) fail(line, `"heard" needs a topic in quotes`)
    return { heard: ws[1].slice(1, -1) }
  }
  const [t, n] = target(ws, line)
  if (t.side === "place") fail(line, `a place can be gone to or built toward, not asked about`)
  const rest = ws.slice(n)
  if (!rest.length) return { target: t, is: "seen" }
  const is = (Object.keys(PREDICATES) as Predicate[]).find((p) => starts(rest, p) === rest.length)
  if (!is) fail(line, `don't know "${rest.join(" ")}"`)
  return { target: t, is: is! }
}

function action(text: string, line: number): Action {
  const ws = words(text)
  if (ws[0] === "wait" && ws.length === 1) return { verb: "hold" }
  const verb = longest(ws, Object.keys(VERBS)) as Verb | undefined
  if (!verb) fail(line, `don't know the action "${text}"`)
  let rest = ws.slice(starts(ws, verb!))
  const a: Action = { verb: verb! }
  const { takes, place } = VERBS[verb!]
  if (takes === "topic") {
    if (!rest[0]?.startsWith('"')) fail(line, `"${verb}" needs a topic in quotes`)
    a.topic = rest[0].slice(1, -1)
    rest = rest.slice(1)
  }
  if (takes === "optional" && rest[0] === "toward") rest = rest.slice(1)
  if (takes === "none") {
    if (rest.length) fail(line, `"${verb}" takes no target`)
    return a
  }
  if (!rest.length) {
    if (takes === "target") fail(line, `"${verb}" needs a target`)
    return a
  }
  const [t, n] = target(rest, line)
  if (n !== rest.length) fail(line, `don't know "${rest.slice(n).join(" ")}"`)
  if (t.side === "place" && !place) fail(line, `"${verb}" needs a unit as its target, not a place`)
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
      const m = text.match(/^(\d+)\s+(\w+)\s+([\w-]+)$/)
      if (!m) fail(line, `a unit line is "<count> <kind> <program>"`)
      if (!BUYABLE.includes(m![2] as Kind)) fail(line, `"${m![2]}" isn't a unit you can buy: ${BUYABLE.join(", ")}`)
      for (let i = 0; i < Number(m![1]); i++) army.units.push({ kind: m![2] as Kind, program: m![3], line })
      return
    }
    if (!program) fail(line, `a rule must sit under "program <name>:"`)
    if (/\d/.test(text.replace(/"[^"]*"/g, ""))) fail(line, `programs can't contain numbers`)
    const rule = text.match(/^(when\s+(.+?)|otherwise)\s*:\s*(.+)$/)
    if (!rule) fail(line, `a rule is "when <condition> : <action>" or "otherwise : <action>"`)
    const when = rule![2] ? rule![2].split(/\s+and\s+/).map((c) => cond(c, line)) : []
    program!.push({ when, then: action(rule![3], line), line })
  })
  for (const u of army.units) if (!army.programs[u.program]) fail(u.line, `no program named "${u.program}"`)
  const spent = army.units.reduce((sum, u) => sum + COST[u.kind], 0)
  if (spent > BUDGET) throw new ParseError(`units cost ${spent}, over the budget of ${BUDGET}`)
  if (!army.units.length) throw new ParseError(`no units`)
  return army
}

// ---------- help as you type ----------

/** One piece of a phrase the grammar allows: a word or words, or a quoted topic. */
type Piece = { text: string; role: Role } | { topic: true }

/** Every target a rule can name, as pieces, without places or with them. */
function targets(withPlaces: boolean): Piece[][] {
  // the order they're offered in: a pick first, then the rest
  const out: Piece[][] = []
  for (const pick of [...Object.keys(PICKS), undefined])
    for (const health of [undefined, ...Object.keys(HEALTHS)])
      for (const side of ["enemy", "ally"])
        for (const kind of [undefined, ...KINDS]) {
          const t: Piece[] = []
          if (pick) t.push({ text: pick, role: "pick" })
          if (health) t.push({ text: health, role: "health" })
          t.push({ text: side, role: "side" })
          if (kind) t.push({ text: kind, role: "kind" })
          out.push(t)
        }
  if (withPlaces) for (const p of Object.keys(PLACES)) out.push([{ text: p, role: "place" }])
  out.push([{ text: "me", role: "keyword" }], [{ text: "target of", role: "keyword" }, { topic: true }])
  return out
}

let conditionPhrases: Piece[][] | undefined
let actionPhrases: Piece[][] | undefined

/** Every condition the grammar allows, `not` or not. */
function conditions() {
  if (conditionPhrases) return conditionPhrases
  const plain: Piece[][] = [
    ...Object.keys(SELF).map((s): Piece[] => [{ text: s, role: "self" }]),
    [{ text: "heard", role: "keyword" }, { topic: true }],
  ]
  for (const t of targets(false)) {
    plain.push(t)
    for (const p of Object.keys(PREDICATES)) plain.push([...t, { text: p, role: "predicate" }])
  }
  conditionPhrases = [...plain, ...plain.map((p): Piece[] => [{ text: "not", role: "keyword" }, ...p])]
  return conditionPhrases
}

/** Every action the grammar allows. */
function actions() {
  if (actionPhrases) return actionPhrases
  const out: Piece[][] = [[{ text: "wait", role: "verb" }]]
  for (const [verb, v] of Object.entries(VERBS)) {
    const head: Piece = { text: verb, role: "verb" }
    const ts = targets(!!v.place)
    if (v.takes === "none") out.push([head])
    else if (v.takes === "topic") {
      out.push([head, { topic: true }])
      for (const t of ts) out.push([head, { topic: true }, ...t])
    } else if (v.takes === "optional") {
      out.push([head])
      for (const t of ts) out.push([head, { text: "toward", role: "keyword" }, ...t])
    } else for (const t of ts) out.push([head, ...t])
  }
  actionPhrases = out
  return actionPhrases
}

export interface Suggestion {
  /** what to insert in place of the word being typed */
  insert: string
  role: Role | "name"
  doc: string
}

/**
 * What can come next at a point in a platoon file: the phrases the grammar
 * allows there, each with what it means, filtered by the word being typed.
 * `from` is where in the source the word being typed starts.
 */
export function suggest(source: string, at: number): { from: number; items: Suggestion[] } {
  const before = source.slice(0, at)
  const lineStart = before.lastIndexOf("\n") + 1
  const line = before.slice(lineStart)
  const partial = line.match(/(?:"[^"]*|[\w-]*)$/)![0]
  const from = at - partial.length
  const lines = before.slice(0, lineStart).split("\n")
  const inUnits = (() => {
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i].replace(/#.*/, "").trim()
      if (l === "units:") return true
      if (/^program\s/.test(l)) return false
    }
    return false
  })()
  const match = (items: Suggestion[]) => ({ from, items: items.filter((s) => s.insert.startsWith(partial) && s.insert !== partial) })
  if (line.includes("#")) return { from, items: [] }
  const typed = line.slice(0, line.length - partial.length)

  // the first word of a line
  if (!typed.trim()) {
    if (inUnits) return match([])
    return match([
      { insert: "when ", role: "keyword", doc: KEYWORDS.when },
      { insert: "otherwise : ", role: "keyword", doc: KEYWORDS.otherwise },
      { insert: "program ", role: "keyword", doc: KEYWORDS.program },
      { insert: "units:", role: "keyword", doc: KEYWORDS["units:"] },
      { insert: "army ", role: "keyword", doc: KEYWORDS.army },
    ])
  }

  // a unit line: count, kind, program
  if (inUnits) {
    const ws = words(typed)
    if (ws.length === 1) return match(BUYABLE.map((k) => ({ insert: `${k} `, role: "kind", doc: `${KIND_DOCS[k]}; costs ${COST[k]}` })))
    if (ws.length === 2) {
      const names = [...source.matchAll(/^\s*program\s+([\w-]+)\s*:/gm)].map((m) => m[1])
      return match(names.map((n) => ({ insert: n, role: "name", doc: `the program called ${n}` })))
    }
    return match([])
  }

  // a rule: the part being typed is a condition (after when, and, not) or the action (after the colon)
  const colon = typed.indexOf(":")
  let slot: string
  let phrases: Piece[][]
  if (colon >= 0) {
    slot = typed.slice(colon + 1)
    phrases = actions()
  } else {
    const ws = words(typed)
    if (ws[0] !== "when") return match([])
    const lastAnd = typed.lastIndexOf(" and ")
    slot = lastAnd >= 0 ? typed.slice(lastAnd + 5) : typed.slice(typed.indexOf("when") + 4)
    phrases = conditions()
  }
  const done = words(slot)
  const next = new Map<string, Suggestion>()
  for (const phrase of phrases) {
    // walk the typed words through this phrase's pieces; whatever piece comes next is a suggestion
    let w = 0
    let ok = true
    let k = 0
    /** the rest of a piece of several words when the typed words stop part way through it */
    let rest: { text: string; role: Role; whole: string } | undefined
    for (; k < phrase.length && w < done.length && ok; k++) {
      const piece = phrase[k]
      if ("topic" in piece) {
        if (!done[w].startsWith('"')) ok = false
        w++
        continue
      }
      const parts = piece.text.split(" ")
      for (let q = 0; q < parts.length; q++) {
        if (w >= done.length) {
          rest = { text: parts.slice(q).join(" "), role: piece.role, whole: piece.text }
          break
        }
        if (done[w] !== parts[q]) {
          ok = false
          break
        }
        w++
      }
      if (rest) break
    }
    if (!ok || w !== done.length) continue
    if (rest) {
      if (!next.has(rest.text)) next.set(rest.text, { insert: `${rest.text} `, role: rest.role, doc: describe(rest.whole)?.doc ?? "" })
      continue
    }
    if (k === phrase.length) {
      // a whole phrase typed: in a condition, `and` or the colon may follow
      if (colon < 0) {
        next.set("and", { insert: "and ", role: "keyword", doc: KEYWORDS.and })
        next.set(":", { insert: ": ", role: "keyword", doc: KEYWORDS[":"] })
      }
      continue
    }
    const piece = phrase[k]
    if ("topic" in piece) next.set('"', { insert: '"', role: "topic", doc: "a topic in quotes, any word you like: the same word in a shout and in heard or target of" })
    else if (!next.has(piece.text)) next.set(piece.text, { insert: `${piece.text} `, role: piece.role, doc: describe(piece.text)?.doc ?? "" })
  }
  return match([...next.values()])
}

// ---------- checks for mistakes that parse ----------

export interface Warning {
  line: number
  message: string
}

/** Things a file that parses still gets wrong: rules that can never run, programs nobody runs, common traps. */
export function check(army: Army): Warning[] {
  const out: Warning[] = []
  const used = new Map<string, Set<Kind>>()
  for (const u of army.units) {
    if (!used.has(u.program)) used.set(u.program, new Set())
    used.get(u.program)!.add(u.kind)
  }
  for (const [name, rules] of Object.entries(army.programs)) {
    const kinds = used.get(name)
    const first = rules[0]?.line ?? 0
    if (!kinds) out.push({ line: first, message: `no unit runs the program "${name}"` })
    const otherwise = rules.findIndex((r) => !r.when.length)
    if (otherwise >= 0 && otherwise < rules.length - 1)
      out.push({ line: rules[otherwise + 1].line, message: `this rule comes after "otherwise", so it never runs` })
    if (otherwise < 0 && rules.length) out.push({ line: rules.at(-1)!.line, message: `no "otherwise": when no rule applies, these units stand still` })
    for (const r of rules) {
      const { who } = VERBS[r.then.verb]
      if (who && kinds) {
        const cant = [...kinds].filter((k) => !who.includes(k))
        if (cant.length) out.push({ line: r.line, message: `${cant.join(" and ")} can't ${r.then.verb}: for ${cant.length > 1 ? "them" : "it"} this rule is skipped` })
      }
      if (r.then.verb === "shoot" && (r.then.target?.side === "ally" || r.then.target?.side === "me"))
        out.push({ line: r.line, message: `a gun never fires on its own side, so this rule does nothing` })
      const waitsForLoad = r.when.some((c) => ("self" in c && c.self === "ready") || ("not" in c && "self" in c.not && c.not.self === "reloading"))
      if (r.then.verb === "shoot" && waitsForLoad)
        out.push({ line: r.line, message: `tip: "shoot" already waits for the reload. With "ready" first, the gun turns onto its target only once loaded, so it fires later. Keep it only to move between shots` })
    }
  }
  return out.sort((a, b) => a.line - b.line)
}

// ---------- colors ----------

export interface Token {
  text: string
  /** what colors it: a role from the vocabulary, or a comment, a topic, a count, a name, or a word the language doesn't know */
  role: Role | "comment" | "count" | "name" | "unknown" | "space"
}

let phraseRoles: [string[], Role][] | undefined

/** Every word and phrase the language knows, longest first, with its role. */
function vocabulary() {
  if (phraseRoles) return phraseRoles
  const all: [string, Role][] = [
    ...Object.keys(VERBS).map((v): [string, Role] => [v, "verb"]),
    ["wait", "verb"],
    ...Object.keys(PREDICATES).map((p): [string, Role] => [p, "predicate"]),
    ...Object.keys(SELF).map((s): [string, Role] => [s, "self"]),
    ...Object.keys(PLACES).map((p): [string, Role] => [p, "place"]),
    ...Object.keys(PICKS).map((p): [string, Role] => [p, "pick"]),
    ...KINDS.map((k): [string, Role] => [k, "kind"]),
    ["enemy", "side"],
    ["ally", "side"],
    ...Object.keys(KEYWORDS).map((k): [string, Role] => [k, "keyword"]),
    ["units", "keyword"],
  ]
  phraseRoles = all.map(([p, r]): [string[], Role] => [p.split(" "), r]).sort((a, b) => b[0].length - a[0].length)
  return phraseRoles
}

/** One line split into colored pieces that join back into exactly the line. */
export function tokenize(line: string): Token[] {
  const out: Token[] = []
  const hash = line.indexOf("#")
  const code = hash >= 0 ? line.slice(0, hash) : line
  const parts = code.match(/\s+|"[^"]*"?|:|[^\s:"]+/g) ?? []
  const head = /^\s*(program|army)\b/.exec(code)?.[1]
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (/^\s+$/.test(p)) {
      out.push({ text: p, role: "space" })
      continue
    }
    if (p.startsWith('"')) {
      out.push({ text: p, role: "topic" })
      continue
    }
    if (/^\d+$/.test(p)) {
      out.push({ text: p, role: "count" })
      continue
    }
    // the longest known phrase starting here, its words separated by single spaces
    let matched = false
    for (const [ws, role] of vocabulary()) {
      const need = ws.length * 2 - 1
      if (i + need > parts.length) continue
      let ok = true
      for (let k = 0; k < ws.length && ok; k++) {
        if (parts[i + k * 2] !== ws[k]) ok = false
        if (k < ws.length - 1 && !/^\s+$/.test(parts[i + k * 2 + 1])) ok = false
      }
      if (!ok) continue
      out.push({ text: parts.slice(i, i + need).join(""), role })
      i += need - 1
      matched = true
      break
    }
    if (!matched) out.push({ text: p, role: head || /^\s*\d+\s+\w+\s+$/.test(parts.slice(0, i).join("")) ? "name" : "unknown" })
  }
  if (hash >= 0) out.push({ text: line.slice(hash), role: "comment" })
  return out
}

/** The word or phrase under a point in a line, with what it means, for the help beside the editor. */
export function wordAt(line: string, col: number): Word | undefined {
  let at = 0
  for (const t of tokenize(line)) {
    if (col >= at && col <= at + t.text.length && t.role !== "space" && t.role !== "comment") {
      if (t.role === "topic") return { text: t.text, role: "topic", doc: "a topic: any word in quotes, the same in a shout and in heard or target of" }
      if (t.role === "count") return { text: t.text, role: "keyword", doc: "how many units run this program" }
      if (t.role === "name") return { text: t.text, role: "keyword", doc: "a name you choose" }
      return describe(t.text.replace(/\s+/g, " ")) ?? (t.text === "units" ? describe("units:") : undefined)
    }
    at += t.text.length
  }
}
