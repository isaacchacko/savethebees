/**
 * War Games arena: check a platoon file, play matches, and rate a folder of
 * platoons against each other with Elo.
 *
 *   node scripts/arena.ts check game/armies/mine.war
 *   node scripts/arena.ts match a.war b.war --games 10 --log
 *   node scripts/arena.ts ladder game/armies --games 10
 */
import fs from "node:fs"
import path from "node:path"
import { BUDGET, COST, parse, type Army } from "../src/game/lang.ts"
import { MAPS, Match, loadPhysics, type Result } from "../src/game/sim.ts"

const [cmd, ...args] = process.argv.slice(2)
await loadPhysics()
const flag = (name: string, fallback: number) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : Number(args[i + 1])
}
const load = (file: string): Army => {
  try {
    return parse(fs.readFileSync(file, "utf8"))
  } catch (e) {
    console.error(`${file}: ${(e as Error).message}`)
    process.exit(1)
  }
}

/** Game n puts a on blue for even n and on red for odd n, so neither side's start decides it. */
function play(a: Army, b: Army, n: number): { a: number; result: Result; aTeam: 0 | 1 } {
  const aTeam = (n % 2) as 0 | 1
  // four games cover the four maps, and eight play each map once from each side
  const map = MAPS[(Math.floor(n / 2) + (n % 2) * 2) % MAPS.length]
  const match = aTeam === 0 ? new Match(a, b, 1000 + n, map) : new Match(b, a, 1000 + n, map)
  const result = match.run()
  match.free()
  const score = result.winner === "draw" ? 0.5 : result.winner === aTeam ? 1 : 0
  return { a: score, result, aTeam }
}

function stats(results: { result: Result; aTeam: 0 | 1 }[], who: "a" | "b") {
  const rows = new Map<string, { n: number; shots: number; hits: number; dealt: number; healed: number; died: number }>()
  for (const { result, aTeam } of results) {
    const team = who === "a" ? aTeam : 1 - aTeam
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
  }
  for (const [kind, r] of rows) {
    const acc = r.shots ? `${Math.round((100 * r.hits) / r.shots)}% of ${r.shots} shots` : "no shots"
    console.log(`    ${kind.padEnd(9)} x${r.n}: ${acc}, ${Math.round(r.dealt)} dealt, ${Math.round(r.healed)} healed, ${r.died} died`)
  }
}

if (cmd === "check") {
  const army = load(args[0])
  const cost = army.units.reduce((s, u) => s + COST[u.kind], 0)
  console.log(`"${army.name}": ${army.units.length} units, cost ${cost}/${BUDGET}, programs ${Object.keys(army.programs).join(", ")}`)
} else if (cmd === "match") {
  const [fa, fb] = args
  const a = load(fa)
  const b = load(fb)
  const games = flag("games", 10)
  const results = []
  let score = 0
  for (let n = 0; n < games; n++) {
    const r = play(a, b, n)
    results.push(r)
    score += r.a
    const res = r.result
    const verdict = r.a === 1 ? `${a.name} wins` : r.a === 0 ? `${b.name} wins` : "draw"
    console.log(`game ${n + 1} (${a.name} as ${r.aTeam === 0 ? "blue" : "red"}): ${verdict} at ${res.time.toFixed(0)}s, health left ${Math.round(res.left[r.aTeam] * 100)}% vs ${Math.round(res.left[1 - r.aTeam] * 100)}%`)
    if (args.includes("--log")) for (const line of res.log) console.log(`    ${line}`)
  }
  console.log(`\n${a.name} ${score} - ${games - score} ${b.name}`)
  console.log(`  ${a.name}:`)
  stats(results, "a")
  console.log(`  ${b.name}:`)
  stats(results, "b")
} else if (cmd === "ladder") {
  const dir = args[0]
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".war")).sort()
  const armies = files.map((f) => ({ file: f, army: load(path.join(dir, f)), elo: 1000, w: 0, l: 0, d: 0 }))
  const games = flag("games", 10)
  const K = 16
  // one round at a time across every pairing, so no pairing's games all land before another's
  for (let n = 0; n < games; n++)
    for (let i = 0; i < armies.length; i++)
      for (let j = i + 1; j < armies.length; j++) {
        const A = armies[i]
        const B = armies[j]
        const { a } = play(A.army, B.army, n)
        const expect = 1 / (1 + 10 ** ((B.elo - A.elo) / 400))
        A.elo += K * (a - expect)
        B.elo -= K * (a - expect)
        if (a === 1) (A.w++, B.l++)
        else if (a === 0) (A.l++, B.w++)
        else (A.d++, B.d++)
      }
  armies.sort((x, y) => y.elo - x.elo)
  console.log("rank  elo   w-l-d     platoon")
  armies.forEach((x, i) => console.log(`${String(i + 1).padEnd(5)} ${Math.round(x.elo).toString().padEnd(5)} ${`${x.w}-${x.l}-${x.d}`.padEnd(9)} ${x.army.name} (${x.file})`))
} else if (cmd === "matrix") {
  // every platoon against every other: win share by row, then how the games went
  const dir = args[0]
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".war")).sort()
  const armies = files.map((f) => ({ name: f.replace(/\.war$/, ""), army: load(path.join(dir, f)) }))
  const games = flag("games", 20)
  const share = armies.map(() => armies.map(() => 0))
  let total = 0, draws = 0, length = 0, friendly = 0, timeouts = 0
  for (let i = 0; i < armies.length; i++)
    for (let j = i + 1; j < armies.length; j++)
      for (let n = 0; n < games; n++) {
        const r = play(armies[i].army, armies[j].army, n)
        share[i][j] += r.a / games
        share[j][i] += (1 - r.a) / games
        total++
        draws += r.result.winner === "draw" ? 1 : 0
        length += r.result.time
        timeouts += r.result.time >= 179.9 ? 1 : 0
        friendly += r.result.log.filter((l) => l.includes("friendly fire")).length
      }
  const w = Math.max(...armies.map((a) => a.name.length), 8)
  console.log(" ".repeat(w) + " " + armies.map((a) => a.name.slice(0, 6).padStart(7)).join("") + "   mean")
  armies.forEach((a, i) => {
    const row = share[i].map((v, j) => (i === j ? "     - " : `${Math.round(v * 100)}%`.padStart(6) + " ")).join("")
    const mean = share[i].reduce((x, y) => x + y, 0) / (armies.length - 1)
    console.log(a.name.padEnd(w) + " " + row + `${Math.round(mean * 100)}%`.padStart(6))
  })
  console.log(`\n${total} games: mean length ${Math.round(length / total)}s, ${Math.round((100 * timeouts) / total)}% went to time, ${Math.round((100 * draws) / total)}% draws, ${(friendly / total).toFixed(2)} friendly-fire kills a game`)
} else {
  console.log("usage: node scripts/arena.ts check <file> | match <a> <b> [--games N] [--log] | ladder <dir> [--games N] | matrix <dir> [--games N]")
}
