/**
 * How fun is War Games right now? Plays every platoon in a folder against
 * every other, in one process, and reports what makes a game fun to play and
 * watch: no platoon that beats everything, every kind of unit pulling its
 * weight, matches that end in time, and leads that change hands.
 *
 *   node scripts/fun.ts game/meta --games 6
 *   node scripts/fun.ts game/meta --set tank.gun.speed=12 --set rules.splashDamage=40
 *   node scripts/fun.ts game/meta --json
 *   node scripts/fun.ts game/meta --stuck     where the canary found units stuck
 */
import fs from "node:fs"
import path from "node:path"
import { COST, KINDS, parse, type Army, type Kind } from "../src/game/lang.ts"
import { LIMIT, MAPS, Match, RULES, STATS, STEP, loadPhysics, type MapName } from "../src/game/sim.ts"

const args = process.argv.slice(2)
const dir = args[0]
const games = Number(args[args.indexOf("--games") + 1]) || 6
const json = args.includes("--json")
/** one map only, or every map in turn */
const only = args.includes("--map") ? (args[args.indexOf("--map") + 1] as MapName) : undefined

/** Each --set path=value changes a unit's stats (marine.gun.damage=16) or a rule (rules.healRate=20). */
for (let i = 0; i < args.length; i++) {
  if (args[i] !== "--set") continue
  const [key, value] = args[i + 1].split("=")
  const parts = key.split(".")
  let at: Record<string, unknown> = parts[0] === "rules" ? RULES : (STATS as Record<string, unknown>)
  if (parts[0] === "rules") parts.shift()
  for (const p of parts.slice(0, -1)) at = at[p] as Record<string, unknown>
  if (!(parts.at(-1)! in at)) throw new Error(`no such setting: ${key}`)
  at[parts.at(-1)!] = Number(value)
}

await loadPhysics()
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".war")).sort()
const armies = files.map((f) => ({ name: f.replace(/\.war$/, ""), army: parse(fs.readFileSync(path.join(dir, f), "utf8")) as Army }))

const share = armies.map(() => armies.map(() => 0))
/** each platoon's wins and games on each map */
const onMap = new Map<MapName, { wins: number[]; games: number[] }>(MAPS.map((m) => [m, { wins: armies.map(() => 0), games: armies.map(() => 0) }]))
let total = 0
let timeouts = 0
let draws = 0
let length = 0
let decided = 0
let comebacks = 0
const ends = { rout: 0, hill: 0, time: 0 }
const worth = new Map<Kind, { points: number; value: number }>()
/** the canary: units flagged as stuck, by why, kind and action, with a few places for each */
const stuck = new Map<string, { n: number; where: string[] }>()
const showStuck = args.includes("--stuck")

for (let i = 0; i < armies.length; i++)
  for (let j = i + 1; j < armies.length; j++)
    for (let n = 0; n < games; n++) {
      // the first platoon plays blue on even games and red on odd ones; four games cover the four maps, and eight
      // play each map once from each side
      const iBlue = n % 2 === 0
      const map = only ?? MAPS[(Math.floor(n / 2) + (n % 2) * 2) % MAPS.length]
      const m = iBlue ? new Match(armies[i].army, armies[j].army, 1000 + n, map) : new Match(armies[j].army, armies[i].army, 1000 + n, map)
      const samples: [number, number][] = []
      let steps = 0
      while (!m.over) {
        m.step()
        if (++steps % Math.round(1 / STEP) === 0) samples.push([m.side(0), m.side(1)])
      }
      const r = m.over!
      const iTeam = iBlue ? 0 : 1
      const score = r.winner === "draw" ? 0.5 : r.winner === iTeam ? 1 : 0
      share[i][j] += score / games
      share[j][i] += (1 - score) / games
      const tally = onMap.get(map)!
      tally.wins[i] += score
      tally.wins[j] += 1 - score
      tally.games[i]++
      tally.games[j]++
      total++
      length += r.time
      ends[r.by]++
      if (r.time >= LIMIT - STEP) timeouts++
      if (r.winner === "draw") draws++
      else {
        decided++
        // who led at two fifths of the way through, and did they hold on
        const at = samples[Math.floor(samples.length * 0.4)]
        if (at && at[0] !== at[1] && (at[0] > at[1] ? 0 : 1) !== r.winner) comebacks++
      }
      for (const s of r.stuck) {
        const key = `${s.why} ${s.kind} "${s.verb}"`
        const e = stuck.get(key) ?? { n: 0, where: [] }
        e.n++
        if (e.where.length < 4) e.where.push(`${(s.team === 0) === iBlue ? armies[i].name : armies[j].name} line ${s.line} on ${map} at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) from ${s.since.toFixed(0)}s`)
        stuck.set(key, e)
      }
      for (const u of r.units) {
        // a turret's work counts for the engineers who build them
        const kind = u.kind === "turret" ? "engineer" : u.kind
        const w = worth.get(kind) ?? { points: 0, value: 0 }
        w.points += COST[u.kind]
        w.value += u.dealt + u.healed
        worth.set(kind, w)
      }
      m.free()
    }

const means = armies.map((_, i) => share[i].reduce((a, b) => a + b, 0) / (armies.length - 1))
const report = {
  matrix: Object.fromEntries(armies.map((a, i) => [a.name, Object.fromEntries(armies.map((b, j) => [b.name, i === j ? null : Math.round(share[i][j] * 100)]))])),
  mean: Object.fromEntries(armies.map((a, i) => [a.name, Math.round(means[i] * 100)])),
  spread: Math.round((Math.max(...means) - Math.min(...means)) * 100),
  games: total,
  meanLength: Math.round(length / total),
  timeouts: Math.round((100 * timeouts) / total),
  draws: Math.round((100 * draws) / total),
  comebacks: decided ? Math.round((100 * comebacks) / decided) : 0,
  /** how the games ended, as shares: one side wiped out, the hill held, or time */
  ends: { rout: Math.round((100 * ends.rout) / total), hill: Math.round((100 * ends.hill) / total), time: Math.round((100 * ends.time) / total) },
  /** each platoon's mean on each map played */
  byMap: Object.fromEntries(
    [...onMap].filter(([, t]) => t.games.some((g) => g)).map(([map, t]) => [map, Object.fromEntries(armies.map((a, i) => [a.name, Math.round((100 * t.wins[i]) / t.games[i])]))]),
  ),
  /** units the canary flagged per game, and the commonest kinds */
  stuckPerGame: Math.round((10 * [...stuck.values()].reduce((a, e) => a + e.n, 0)) / total) / 10,
  stuck: Object.fromEntries([...stuck].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => [k, showStuck ? e : e.n])),
  valuePerPoint: Object.fromEntries(KINDS.filter((k) => worth.has(k)).map((k) => [k, Math.round(worth.get(k)!.value / worth.get(k)!.points)])),
}

if (json) console.log(JSON.stringify(report))
else {
  const w = Math.max(...armies.map((a) => a.name.length), 8)
  console.log(" ".repeat(w) + " " + armies.map((a) => a.name.slice(0, 6).padStart(7)).join("") + "   mean")
  armies.forEach((a, i) => {
    const row = share[i].map((v, j) => (i === j ? "     - " : `${Math.round(v * 100)}%`.padStart(6) + " ")).join("")
    console.log(a.name.padEnd(w) + " " + row + `${Math.round(means[i] * 100)}%`.padStart(6))
  })
  console.log(`\n${total} games, mean ${report.meanLength}s; spread between best and worst ${report.spread} points`)
  console.log(`went to time ${report.timeouts}%, draws ${report.draws}%, comebacks ${report.comebacks}% of decided games`)
  console.log(`ended by rout ${report.ends.rout}%, by the hill ${report.ends.hill}%, by time ${report.ends.time}%`)
  console.log(`value (damage + healing) per point: ${Object.entries(report.valuePerPoint).map(([k, v]) => `${k} ${v}`).join(", ")}`)
  const top = [...stuck].sort((a, b) => b[1].n - a[1].n)
  console.log(`stuck units per game ${report.stuckPerGame}: ${top.slice(0, 5).map(([k, e]) => `${k} ${e.n}`).join(", ") || "none"}`)
  if (showStuck) for (const [k, e] of top) console.log(`  ${k} ×${e.n}: ${e.where.join("; ")}`)
  console.log(`\nmean by map:`)
  for (const [map, row] of Object.entries(report.byMap)) console.log(`  ${map.padEnd(6)} ${Object.entries(row).map(([k, v]) => `${k.slice(0, 6)} ${v}%`).join(", ")}`)
}
