/**
 * The War Games simulation, headless: two platoons on a field with cover,
 * each unit running its program one action at a time. Shots are real
 * projectiles that fly to where their target stood, so a unit that moves can
 * be missed; tank shells knock cover down and engineers build it back up.
 */
import { type Action, type Army, type Cond, type Kind, type Target } from "./lang.ts"

interface Gun {
  damage: number
  /** seconds from one shot to the next ready */
  reload: number
  min: number
  max: number
  /** projectile speed, units a second */
  speed: number
  /** seconds the gun must hold on target before it fires */
  steady: number
  /** radians of random wander on each shot */
  spread: number
  /** damage radius around where it lands, and how many cover levels it knocks off there */
  splash?: number
  crater?: number
}

interface Stats {
  hp: number
  speed: number
  /** radians a second the body turns; a tank's turret turns at `aimTurn` */
  turn: number
  aimTurn: number
  radius: number
  height: number
  vision: number
  /** half the width of the vision cone, radians */
  cone: number
  gun?: Gun
}

export const STATS: Record<Kind, Stats> = {
  marine: {
    hp: 100, speed: 2, turn: 6, aimTurn: 6, radius: 0.35, height: 1.5, vision: 16, cone: 1.75,
    gun: { damage: 14, reload: 2.4, min: 0, max: 12, speed: 30, steady: 0.5, spread: 0.035 },
  },
  tank: {
    hp: 340, speed: 0.9, turn: 0.6, aimTurn: 0.7, radius: 1.3, height: 1.7, vision: 18, cone: 1.4,
    gun: { damage: 75, reload: 7, min: 3, max: 18, speed: 9, steady: 1, spread: 0.012, splash: 1.5, crater: 2 },
  },
  engineer: { hp: 90, speed: 1.6, turn: 6, aimTurn: 6, radius: 0.35, height: 1.5, vision: 12, cone: 1.4 },
  tech: { hp: 80, speed: 1.7, turn: 6, aimTurn: 6, radius: 0.35, height: 1.5, vision: 14, cone: 2.1 },
}

/** Words the engine turns into numbers. */
const HURT = 0.7
const DYING = 0.3
const HEAL_RATE = 16
/** what a shell's blast does to everyone near where it lands, besides the one it hits */
const SPLASH_DAMAGE = 30
const HEAL_REACH = 1.5
const SHOUT_REACH = 16
const SHOUT_TIME = 1
const HEARD_FOR = 6
const FORTIFY_TIME = 0.6
const NEAR = 3
const ALONE = 6
const CROWD = 10
const DECIDE_EVERY = 0.25
const STEP = 0.05
export const LIMIT = 180

/** The field: cells half a unit across, each with a cover height in levels of half a unit. */
const CELL = 0.5
const HALF_X = 20
const HALF_Z = 12
const NX = (HALF_X * 2) / CELL
const NZ = (HALF_Z * 2) / CELL
const MAX_LEVEL = 4
/** a crater's floor: one step down is rough ground that slows a walker, two is a pit nothing crosses */
const MIN_LEVEL = -2
/** how many cells of clearance a unit needs around it to pass: a tank needs a wide gap, a soldier one cell */
const CLEARANCE: Record<Kind, number> = { marine: 0, engineer: 0, tech: 0, tank: 2 }
const WALL_REACH = 8

export interface Unit {
  id: number
  team: 0 | 1
  kind: Kind
  program: string
  x: number
  z: number
  yaw: number
  /** a tank's turret, relative to its hull */
  turret: number
  hp: number
  ammo: number
  steady: number
  /** what it's doing: the action, the unit it's aimed at, and how long it's been at it */
  act?: { key: string; action: Action; target?: number; t: number }
  strafe: 1 | -1
  strafeT: number
  heard: Map<string, { target?: number; t: number }>
  cover?: { x: number; z: number }
  /** where a `wall off` line runs: its middle, and the way it faces */
  anchor?: { x: number; z: number; dx: number; dz: number }
  /** the path it's walking, cell by cell, and what it was for */
  route?: { gx: number; gz: number; cells: number[]; version: number; t: number }
  shots: number
  hits: number
  dealt: number
  healed: number
}

interface Shot {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  gun: Gun
  owner: number
  team: 0 | 1
  flown: number
  /** who it was fired at */
  at?: number
}

export interface Result {
  winner: 0 | 1 | "draw"
  time: number
  /** each side's share of its starting health still standing */
  left: [number, number]
  units: Unit[]
  log: string[]
}

/** A small seeded random source, so a match replays exactly. */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Match {
  units: Unit[] = []
  shots: Shot[] = []
  cells = new Int8Array(NX * NZ)
  /** bumped whenever the ground changes, so paths across it get worked out again */
  version = 0
  time = 0
  log: string[] = []
  armies: [Army, Army]
  rand: () => number
  /** called after every step, for a viewer to record */
  onStep?: (m: Match) => void

  constructor(a: Army, b: Army, seed: number) {
    this.armies = [a, b]
    this.rand = random(seed)
    this.layField()
    ;[a, b].forEach((army, team) => this.deploy(army, team as 0 | 1))
  }

  // ---------- the field ----------

  private cellIndex(x: number, z: number) {
    const i = Math.floor((x + HALF_X) / CELL)
    const k = Math.floor((z + HALF_Z) / CELL)
    if (i < 0 || k < 0 || i >= NX || k >= NZ) return -1
    return k * NX + i
  }

  /** Cover height at a point, in units; past the edge of the field, a wall. */
  cover(x: number, z: number) {
    const c = this.cellIndex(x, z)
    return c < 0 ? 99 : this.cells[c] * CELL
  }

  private raise(x: number, z: number, by: number) {
    const c = this.cellIndex(x, z)
    if (c < 0) return false
    const next = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, this.cells[c] + by))
    const changed = next !== this.cells[c]
    this.cells[c] = next
    if (changed) this.version++
    return changed
  }

  /** A shell's crater: it knocks two steps off cover, or digs one step into open ground. */
  private dig(x: number, z: number) {
    const c = this.cellIndex(x, z)
    if (c < 0) return
    const level = this.cells[c]
    this.raise(x, z, level > 0 ? -Math.min(2, level) : -1)
  }

  /** True if a cell stops a walker: cover of half a unit and up, or a pit. */
  private wallCell(c: number) {
    return c < 0 || this.cells[c] >= 1 || this.cells[c] <= MIN_LEVEL
  }

  /** True if a unit of this kind can stand on cell c: free of walls and pits for as far round it as it's wide. */
  private passable(c: number, kind: Kind) {
    const r = CLEARANCE[kind]
    const i0 = c % NX
    const k0 = Math.floor(c / NX)
    for (let k = k0 - r; k <= k0 + r; k++)
      for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || k < 0 || i >= NX || k >= NZ) return false
        if (this.wallCell(k * NX + i)) return false
      }
    return true
  }

  private centerOf(c: number) {
    return { x: -HALF_X + ((c % NX) + 0.5) * CELL, z: -HALF_Z + (Math.floor(c / NX) + 0.5) * CELL }
  }

  /** The cells from u to a goal, round walls and pits, by A*; rough ground costs double. Undefined if there's no way. */
  private findPath(u: Unit, gx: number, gz: number): number[] | undefined {
    const start = this.cellIndex(u.x, u.z)
    let goal = this.cellIndex(gx, gz)
    if (start < 0 || goal < 0) return undefined
    const open: number[] = [start]
    const cost = new Map<number, number>([[start, 0]])
    const from = new Map<number, number>()
    const guess = (c: number) => {
      const a = this.centerOf(c)
      const b = this.centerOf(goal)
      const dx = Math.abs(a.x - b.x)
      const dz = Math.abs(a.z - b.z)
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
    }
    // a goal no one can stand on, like a unit's own cell beside a wall: settle for the nearest cell reached
    let best = start
    let bestGuess = guess(start)
    for (let expanded = 0; open.length && expanded < 6000; expanded++) {
      let at = 0
      for (let i = 1; i < open.length; i++) if (cost.get(open[i])! + guess(open[i]) < cost.get(open[at])! + guess(open[at])) at = i
      const c = open.splice(at, 1)[0]
      if (c === goal) break
      const g = guess(c)
      if (g < bestGuess) {
        bestGuess = g
        best = c
      }
      const i0 = c % NX
      const k0 = Math.floor(c / NX)
      for (let dk = -1; dk <= 1; dk++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dk) continue
          const i = i0 + di
          const k = k0 + dk
          if (i < 0 || k < 0 || i >= NX || k >= NZ) continue
          const n = k * NX + i
          if (!this.passable(n, u.kind) && n !== goal) continue
          // no cutting a corner past a wall
          if (di && dk && (!this.passable(k0 * NX + i, u.kind) || !this.passable(k * NX + i0, u.kind))) continue
          const step = (di && dk ? 1.414 : 1) * (this.cells[n] === MIN_LEVEL + 1 ? 2 : 1)
          const next = cost.get(c)! + step
          if (next < (cost.get(n) ?? Infinity)) {
            cost.set(n, next)
            from.set(n, c)
            if (!open.includes(n)) open.push(n)
          }
        }
    }
    if (!from.has(goal)) goal = best
    if (goal === start) return []
    const cells = [goal]
    while (from.has(cells[0]) && from.get(cells[0]) !== start) cells.unshift(from.get(cells[0])!)
    return cells
  }

  /** Go to a point along a path round whatever's in the way, worked out again as the goal or the ground changes. */
  private travel(u: Unit, gx: number, gz: number, dt: number, face?: number) {
    const r = u.route
    if (!r || Math.hypot(r.gx - gx, r.gz - gz) > 1.5 || r.version !== this.version || this.time - r.t > 2) {
      const cells = this.findPath(u, gx, gz)
      u.route = cells ? { gx, gz, cells, version: this.version, t: this.time } : undefined
    }
    const route = u.route
    while (route?.cells.length && this.dist(u, this.centerOf(route.cells[0])) < 0.4) route.cells.shift()
    // past the path's end, or with no path at all, head straight for it
    const next = route?.cells.length ? this.centerOf(route.cells[0]) : { x: gx, z: gz }
    return this.go(u, next.x - u.x, next.z - u.z, dt, face)
  }

  /** Mirrored cover, so neither side starts with better ground: berms mid-field and rocks near each base. */
  private layField() {
    const block = (x0: number, x1: number, z0: number, z1: number, level: number) => {
      for (let x = x0; x < x1; x += CELL)
        for (let z = z0; z < z1; z += CELL) {
          this.raise(x + CELL / 2, z + CELL / 2, level)
          this.raise(-(x + CELL / 2), -(z + CELL / 2), level)
        }
    }
    block(-0.5, 0.5, -2.5, 2.5, 3)
    block(-6, -5, 3, 7, 2)
    block(-6, -5, -9, -5, 2)
    block(-11, -10, -1.5, 1.5, 3)
  }

  private deploy(army: Army, team: 0 | 1) {
    const side = team === 0 ? -1 : 1
    const order = [...army.units].sort((a, b) => (a.kind === "tank" ? 1 : 0) - (b.kind === "tank" ? 1 : 0))
    const front = order.filter((u) => u.kind !== "tank")
    const back = order.filter((u) => u.kind === "tank")
    const lay = (list: typeof order, x: number) =>
      list.forEach((u, i) => {
        const z = list.length === 1 ? 0 : -6 + (12 * i) / (list.length - 1)
        const s = STATS[u.kind]
        // each game shuffles the start a little, so no two games play out the same
        this.units.push({
          id: this.units.length, team, kind: u.kind, program: u.program,
          x: side * (x + (this.rand() - 0.5)), z: side * (z + (this.rand() - 0.5) * 2), yaw: team === 0 ? Math.PI / 2 : -Math.PI / 2, turret: 0,
          hp: s.hp, ammo: 0.3 + this.rand() * 0.5, steady: 0, strafe: this.rand() < 0.5 ? 1 : -1, strafeT: 0, heard: new Map(),
          shots: 0, hits: 0, dealt: 0, healed: 0,
        })
      })
    lay(front, 15)
    lay(back, 17.5)
  }

  // ---------- what a unit can see ----------

  /** True if nothing taller than the line between two points stands on it. */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const d = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.ceil(d / (CELL / 2)))
    for (let s = 1; s < n; s++) {
      const f = s / n
      if (this.cover(ax + (bx - ax) * f, az + (bz - az) * f) > ay + (by - ay) * f) return false
    }
    return true
  }

  /** True if a shot from `u` at chest height reaches `o` without cover as tall as it in the way. */
  lineOfFire(u: Unit, o: Unit) {
    const y = u.kind === "tank" ? 1.15 : 1
    const d = this.dist(u, o)
    const n = Math.max(1, Math.ceil(d / (CELL / 2)))
    for (let s = 1; s < n; s++) {
      const f = s / n
      if (this.cover(u.x + (o.x - u.x) * f, u.z + (o.z - u.z) * f) >= y) return false
    }
    return true
  }

  /** True if an ally of `u` stands in the line from `u` to `o`, where a shot would hit it first. */
  allyInTheWay(u: Unit, o: Unit) {
    const d = this.dist(u, o)
    const dx = (o.x - u.x) / d
    const dz = (o.z - u.z) / d
    return this.units.some((a) => {
      if (a === u || a === o || !this.alive(a) || a.team !== u.team) return false
      const along = (a.x - u.x) * dx + (a.z - u.z) * dz
      if (along <= 0 || along >= d) return false
      const off = Math.abs((a.x - u.x) * dz - (a.z - u.z) * dx)
      return off < STATS[a.kind].radius + 0.15
    })
  }

  sees(u: Unit, o: Unit) {
    const d = Math.hypot(o.x - u.x, o.z - u.z)
    if (d > STATS[u.kind].vision) return false
    const facing = u.kind === "tank" ? u.yaw + u.turret : u.yaw
    const off = Math.abs(wrap(Math.atan2(o.x - u.x, o.z - u.z) - facing))
    if (d > NEAR && off > STATS[u.kind].cone) return false
    // eyes to head height: a unit behind cover that tops its head can't be seen
    return this.clear(u.x, 1.3, u.z, o.x, STATS[o.kind].height - 0.1, o.z)
  }

  alive = (u: Unit) => u.hp > 0
  dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

  /** Who a target names, from what this unit can see (enemies) or knows (allies). */
  resolve(u: Unit, t: Target | undefined): Unit | undefined {
    if (!t || t.side === "me") return u
    if (t.side === "heard") {
      const h = u.heard.get(t.topic!)
      const o = h && this.time - h.t <= HEARD_FOR && h.target !== undefined ? this.units[h.target] : undefined
      return o && this.alive(o) ? o : undefined
    }
    let pool = this.units.filter((o) => o !== u && this.alive(o) && (t.side === "ally" ? o.team === u.team : o.team !== u.team))
    if (t.side === "enemy") pool = pool.filter((o) => this.sees(u, o))
    if (t.kind) pool = pool.filter((o) => o.kind === t.kind)
    if (t.health === "hurt") pool = pool.filter((o) => o.hp / STATS[o.kind].hp < HURT)
    if (t.health === "dying") pool = pool.filter((o) => o.hp / STATS[o.kind].hp < DYING)
    if (!pool.length) return undefined
    const score = (o: Unit) =>
      t.pick === "nearest" ? this.dist(u, o) : t.pick === "farthest" ? -this.dist(u, o) : t.pick === "weakest" ? o.hp : -o.hp
    return pool.reduce((best, o) => (score(o) < score(best) ? o : best))
  }

  aboutToFire(o: Unit) {
    const g = STATS[o.kind].gun
    return !!g && o.act?.action.verb === "shoot" && o.ammo >= 1 && o.steady >= g.steady * 0.4
  }

  test(u: Unit, c: Cond): boolean {
    if ("not" in c) return !this.test(u, c.not)
    const share = (o: Unit) => o.hp / STATS[o.kind].hp
    if ("heard" in c) {
      const h = u.heard.get(c.heard)
      return !!h && this.time - h.t <= HEARD_FOR
    }
    if ("self" in c) {
      const gun = STATS[u.kind].gun
      switch (c.self) {
        case "dying": return share(u) < DYING
        case "hurt": return share(u) < HURT
        case "fresh": return share(u) >= HURT
        case "reloading": return !!gun && u.ammo < 1
        case "ready": return !!gun && u.ammo >= 1
        case "incoming": return this.shots.some((p) => p.at === u.id)
        case "alone": return !this.units.some((o) => o !== u && this.alive(o) && o.team === u.team && this.dist(u, o) < ALONE)
        case "outnumbered":
        case "outnumbering": {
          const foes = this.units.filter((o) => this.alive(o) && o.team !== u.team && this.sees(u, o)).length
          const friends = this.units.filter((o) => this.alive(o) && o.team === u.team && this.dist(u, o) < CROWD).length
          return c.self === "outnumbered" ? foes > friends : friends > foes && foes > 0
        }
      }
    }
    const o = this.resolve(u, c.target)
    if (!o) return false
    const gun = STATS[u.kind].gun
    const d = this.dist(u, o)
    switch (c.is) {
      case "seen": return true
      case "in sight": return o === u || this.sees(u, o)
      case "hidden": return !this.sees(u, o)
      case "in range": return !!gun && d >= gun.min && d <= gun.max
      case "too close": return !!gun && d < gun.min + STATS[o.kind].radius
      case "out of range": return !!gun && d > gun.max
      case "reloading": return !!STATS[o.kind].gun && o.ammo < 1
      case "ready": return !!STATS[o.kind].gun && o.ammo >= 1
      case "about to fire": return this.aboutToFire(o)
      case "aiming at me": return o.act?.action.verb === "shoot" && o.act.target === u.id
      case "dying": return share(o) < DYING
      case "hurt": return share(o) < HURT
      case "fresh": return share(o) >= HURT
      case "exposed": return this.lineOfFire(u, o)
      case "covered": return !this.lineOfFire(u, o)
    }
  }

  // ---------- deciding and doing ----------

  private decide(u: Unit) {
    const rules = this.armies[u.team].programs[u.program]
    for (const r of rules) {
      if (!r.when.every((c) => this.test(u, c))) continue
      const o = r.then.target ? this.resolve(u, r.then.target) : undefined
      // an action aimed at nobody can't run; fall through to the next rule
      if (r.then.target && !o) continue
      if (r.then.verb === "shoot" && !STATS[u.kind].gun) continue
      // techs heal soldiers; engineers repair tanks
      if (r.then.verb === "heal" && (u.kind !== "tech" || o === u || o?.kind === "tank")) continue
      if (r.then.verb === "repair" && (u.kind !== "engineer" || o?.kind !== "tank")) continue
      if (r.then.verb === "wall off" && u.kind !== "engineer") continue
      if (r.then.verb === "shout" && u.kind !== "tech") continue
      if (r.then.verb === "fortify between me and" && u.kind !== "engineer") continue
      const key = `${r.line}:${o?.id ?? ""}`
      if (u.act?.key !== key) {
        if (u.act?.target !== o?.id || u.act?.action.verb !== r.then.verb) u.steady = 0
        u.act = { key, action: r.then, target: o?.id, t: 0 }
        u.cover = undefined
        u.anchor = undefined
      }
      return
    }
    u.act = undefined
  }

  /** Turn toward a heading at the unit's rate; true once it's on it. */
  private turnTo(u: Unit, yaw: number, dt: number, turret = false) {
    const s = STATS[u.kind]
    if (turret) {
      const diff = wrap(yaw - u.yaw - u.turret)
      u.turret += Math.sign(diff) * Math.min(Math.abs(diff), s.aimTurn * dt)
      return Math.abs(diff) < 0.03
    }
    const diff = wrap(yaw - u.yaw)
    u.yaw += Math.sign(diff) * Math.min(Math.abs(diff), s.turn * dt)
    return Math.abs(diff) < 0.03
  }

  private blocked(u: Unit, x: number, z: number) {
    const r = STATS[u.kind].radius * (CLEARANCE[u.kind] ? 0.8 : 0)
    for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.wallCell(this.cellIndex(x + ox, z + oz))) return true
    return this.units.some((o) => o !== u && this.alive(o) && Math.hypot(o.x - x, o.z - z) < STATS[o.kind].radius + STATS[u.kind].radius)
  }

  /** Walk or drive along (dx, dz), facing `face` if given (a strafe), else the way it goes. Returns false if it couldn't move. */
  private go(u: Unit, dx: number, dz: number, dt: number, face?: number) {
    const len = Math.hypot(dx, dz)
    if (len < 1e-6) return true
    const rough = this.cells[this.cellIndex(u.x, u.z)] === MIN_LEVEL + 1
    const step = STATS[u.kind].speed * dt * (rough ? 0.5 : 1)
    const heading = Math.atan2(dx, dz)
    // the straight way if it's free, else the smallest turn off it that is, trying the strafe side first
    const ways = [0, 0.5, 1, Math.PI / 2, 2.2].flatMap((off) => (off ? [heading + off * u.strafe, heading - off * u.strafe] : [heading]))
    for (const yaw of ways) {
      const tx = u.x + Math.sin(yaw) * step
      const tz = u.z + Math.cos(yaw) * step
      if (this.blocked(u, tx, tz)) continue
      if (u.kind === "tank") {
        // a tank swings round to the way before it drives it
        const onIt = this.turnTo(u, face ?? yaw, dt)
        if (!onIt && face === undefined && Math.abs(wrap(yaw - u.yaw)) > 0.3) return true
      } else this.turnTo(u, face ?? yaw, dt)
      u.x = tx
      u.z = tz
      return true
    }
    return false
  }

  /** A spot behind cover from `o`: the far side of the nearest tall cell, within reach. */
  private coverFrom(u: Unit, o: Unit) {
    let best: { x: number; z: number } | undefined
    let near = Infinity
    for (let k = 0; k < NZ; k++)
      for (let i = 0; i < NX; i++) {
        if (this.cells[k * NX + i] < 2) continue
        const cx = -HALF_X + (i + 0.5) * CELL
        const cz = -HALF_Z + (k + 0.5) * CELL
        const d = this.dist(u, { x: cx, z: cz })
        if (d > 12 || d >= near) continue
        const away = Math.hypot(cx - o.x, cz - o.z)
        const spot = { x: cx + ((cx - o.x) / away) * 0.8, z: cz + ((cz - o.z) / away) * 0.8 }
        if (this.blocked(u, spot.x, spot.z) || this.clear(o.x, 1.3, o.z, spot.x, 1.2, spot.z)) continue
        near = d
        best = spot
      }
    return best
  }

  private act(u: Unit, dt: number) {
    const s = STATS[u.kind]
    if (s.gun) u.ammo = Math.min(1, u.ammo + dt / s.gun.reload)
    const a = u.act
    if (!a) return
    a.t += dt
    const o = a.target !== undefined ? this.units[a.target] : undefined
    if (o && !this.alive(o)) return
    const toward = o ? { dx: o.x - u.x, dz: o.z - u.z, d: this.dist(u, o) } : { dx: 0, dz: 0, d: 0 }
    const facing = o ? Math.atan2(toward.dx, toward.dz) : u.yaw
    const range = s.gun ? s.gun.max : HEAL_REACH
    switch (a.action.verb) {
      case "approach":
        if (toward.d > range * 0.85) this.travel(u, o!.x, o!.z, dt)
        return
      case "follow":
        if (toward.d > 2) this.travel(u, o!.x, o!.z, dt)
        return
      case "retreat from":
        if (!this.go(u, -toward.dx, -toward.dz, dt)) this.go(u, -toward.dz * u.strafe, toward.dx * u.strafe, dt)
        return
      case "strafe": {
        u.strafeT += dt
        const moved = this.go(u, -toward.dz * u.strafe, toward.dx * u.strafe, dt, facing)
        if (!moved || u.strafeT > 1.6) {
          u.strafe = u.strafe === 1 ? -1 : 1
          u.strafeT = 0
        }
        return
      }
      case "keep range from": {
        u.strafeT += dt
        if (toward.d < range * 0.7) this.go(u, -toward.dx, -toward.dz, dt, facing)
        else if (toward.d > range * 0.92) this.go(u, toward.dx, toward.dz, dt)
        else if (!this.go(u, -toward.dz * u.strafe, toward.dx * u.strafe, dt, facing) || u.strafeT > 1.6) {
          u.strafe = u.strafe === 1 ? -1 : 1
          u.strafeT = 0
        }
        return
      }
      case "flank": {
        // swing round to the target's side, out of the line it faces
        const side = o!.yaw + (Math.PI / 2) * u.strafe
        const spot = { x: o!.x + Math.sin(side) * range * 0.7, z: o!.z + Math.cos(side) * range * 0.7 }
        if (this.dist(u, spot) > 0.5) this.travel(u, spot.x, spot.z, dt)
        else this.turnTo(u, facing, dt)
        return
      }
      case "take cover from": {
        u.cover ??= this.coverFrom(u, o!) ?? { x: u.x - toward.dx, z: u.z - toward.dz }
        if (this.dist(u, u.cover) > 0.15) this.travel(u, u.cover.x, u.cover.z, dt)
        else this.turnTo(u, facing, dt)
        return
      }
      case "breach": {
        // shell the first tall cover on the line to the target, to open a way through
        const g = s.gun
        if (u.kind !== "tank" || !g) return
        const n = Math.ceil(toward.d / (CELL / 2))
        let spot: { x: number; z: number } | undefined
        for (let i = 1; i < n && !spot; i++) {
          const f = i / n
          const p = { x: u.x + toward.dx * f, z: u.z + toward.dz * f }
          if (this.cover(p.x, p.z) >= 1.15 && this.dist(u, p) >= g.min) spot = p
        }
        if (!spot) return
        const yaw = Math.atan2(spot.x - u.x, spot.z - u.z)
        u.steady = this.turnTo(u, yaw, dt, true) ? u.steady + dt : 0
        if (u.steady >= g.steady && u.ammo >= 1) this.fire(u, { ...u, x: spot.x, z: spot.z, id: -1 } as Unit)
        return
      }
      case "hold":
        return
      case "advance":
      case "fall back": {
        // toward the far end of the field, or back toward home
        const home = u.team === 0 ? -1 : 1
        const end = a.action.verb === "advance" ? -home : home
        this.travel(u, end * (HALF_X - 3), u.z, dt)
        return
      }
      case "shoot": {
        const g = s.gun!
        const on = u.kind === "tank" ? this.turnTo(u, facing, dt, true) : this.turnTo(u, facing, dt)
        u.steady = on ? u.steady + dt : 0
        // hold fire while cover or an ally blocks the shot: the gun stays ready for when it clears
        if (u.steady >= g.steady && u.ammo >= 1 && toward.d >= g.min && toward.d <= g.max && this.sees(u, o!) && this.lineOfFire(u, o!) && !this.allyInTheWay(u, o!)) this.fire(u, o!)
        return
      }
      case "repair":
      case "heal": {
        if (toward.d > HEAL_REACH) return void this.travel(u, o!.x, o!.z, dt)
        this.turnTo(u, facing, dt)
        const before = o!.hp
        o!.hp = Math.min(STATS[o!.kind].hp, o!.hp + HEAL_RATE * dt)
        u.healed += o!.hp - before
        return
      }
      case "shout":
        if (a.t >= SHOUT_TIME) {
          for (const l of this.units) if (this.alive(l) && this.dist(u, l) <= SHOUT_REACH) l.heard.set(a.action.topic!, { target: o?.id, t: this.time })
          a.t = 0
        }
        return
      case "wall off": {
        // a line of cover across the way the target would come, built out from its middle a cell at a time
        if (!u.anchor) {
          const d = toward.d || 1
          u.anchor = { x: u.x + (toward.dx / d) * 1.5, z: u.z + (toward.dz / d) * 1.5, dx: toward.dx / d, dz: toward.dz / d }
        }
        const w = u.anchor
        let cell: { x: number; z: number } | undefined
        for (let n = 0; n <= (WALL_REACH / CELL) * 2 && !cell; n++) {
          const off = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * CELL
          const p = { x: w.x - w.dz * off, z: w.z + w.dx * off }
          const c = this.cellIndex(p.x, p.z)
          if (c < 0 || this.cells[c] >= 2 || this.units.some((v) => this.alive(v) && this.dist(v, p) < STATS[v.kind].radius + CELL)) continue
          cell = p
        }
        if (!cell) return
        // stand on the near side of the cell to work on it
        const stand = { x: cell.x - w.dx * 0.9, z: cell.z - w.dz * 0.9 }
        if (this.dist(u, stand) > 0.5) return void this.travel(u, stand.x, stand.z, dt)
        this.turnTo(u, Math.atan2(cell.x - u.x, cell.z - u.z), dt)
        if (a.t < FORTIFY_TIME) return
        a.t = 0
        this.raise(cell.x, cell.z, 1)
        return
      }
      case "fortify between me and": {
        this.turnTo(u, facing, dt)
        if (a.t < FORTIFY_TIME) return
        a.t = 0
        const fx = u.x + (toward.dx / toward.d) * 1.1
        const fz = u.z + (toward.dz / toward.d) * 1.1
        if (!this.units.some((v) => this.alive(v) && Math.hypot(v.x - fx, v.z - fz) < STATS[v.kind].radius + CELL)) this.raise(fx, fz, 1)
        return
      }
    }
  }

  /** The gun goes off at where the target stands now, with a little wander. */
  private fire(u: Unit, o: Unit) {
    const g = STATS[u.kind].gun!
    u.ammo = 0
    u.steady = 0
    u.shots++
    const yaw = Math.atan2(o.x - u.x, o.z - u.z) + (this.rand() - 0.5) * 2 * g.spread
    const out = STATS[u.kind].radius + 0.1
    this.shots.push({
      x: u.x + Math.sin(yaw) * out, y: u.kind === "tank" ? 1.15 : 1, z: u.z + Math.cos(yaw) * out,
      dx: Math.sin(yaw), dz: Math.cos(yaw), gun: g, owner: u.id, team: u.team, flown: 0, at: o.id >= 0 ? o.id : undefined,
    })
  }

  private fly(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i]
      let left = p.gun.speed * dt
      let landed = false
      while (left > 0 && !landed) {
        const step = Math.min(left, 0.1)
        left -= step
        p.x += p.dx * step
        p.z += p.dz * step
        p.flown += step
        // cover as tall as the shot stops it: a berm at chest height blocks shots but not sight
        if (this.cover(p.x, p.z) >= p.y) landed = this.land(p)
        else {
          const hit = this.units.find((o) => this.alive(o) && o.id !== p.owner && Math.hypot(o.x - p.x, o.z - p.z) < STATS[o.kind].radius)
          if (hit) landed = this.land(p, hit)
        }
        if (p.flown > p.gun.max * 1.4) landed = true
      }
      if (landed) this.shots.splice(i, 1)
    }
  }

  private land(p: Shot, hit?: Unit) {
    const owner = this.units[p.owner]
    const hurt = (o: Unit, amount: number) => {
      if (!this.alive(o)) return
      o.hp -= amount
      owner.dealt += amount
      if (o.hp <= 0) this.log.push(`${this.time.toFixed(1)}s ${this.name(owner)} killed ${this.name(o)}${o.team === owner.team ? " (friendly fire)" : ""}`)
    }
    if (hit) {
      owner.hits++
      hurt(hit, p.gun.damage)
    }
    if (p.gun.splash) {
      for (const o of this.units) if (o !== hit && this.dist(o, p) < p.gun.splash + STATS[o.kind].radius) hurt(o, SPLASH_DAMAGE)
      for (let x = -p.gun.splash; x <= p.gun.splash; x += CELL)
        for (let z = -p.gun.splash; z <= p.gun.splash; z += CELL) if (Math.hypot(x, z) <= p.gun.splash * 0.6) this.dig(p.x + x, p.z + z)
    }
    return true
  }

  name(u: Unit) {
    return `${u.team === 0 ? "blue" : "red"} ${u.kind}#${u.id}`
  }

  // ---------- the match ----------

  side(team: 0 | 1) {
    const all = this.units.filter((u) => u.team === team)
    const start = all.reduce((s, u) => s + STATS[u.kind].hp, 0)
    return all.reduce((s, u) => s + Math.max(0, u.hp), 0) / start
  }

  run(): Result {
    let decideIn = 0
    while (this.time < LIMIT) {
      if (decideIn <= 0) {
        for (const u of this.units) if (this.alive(u)) this.decide(u)
        decideIn = DECIDE_EVERY
      }
      for (const u of this.units) if (this.alive(u)) this.act(u, STEP)
      this.fly(STEP)
      this.time += STEP
      decideIn -= STEP
      this.onStep?.(this)
      const up = [0, 1].map((t) => this.units.some((u) => u.team === t && this.alive(u)))
      if (!up[0] || !up[1]) break
    }
    const left: [number, number] = [this.side(0), this.side(1)]
    const winner = left[0] === 0 && left[1] > 0 ? 1 : left[1] === 0 && left[0] > 0 ? 0 : Math.abs(left[0] - left[1]) < 0.05 ? "draw" : left[0] > left[1] ? 0 : 1
    return { winner, time: this.time, left, units: this.units, log: this.log }
  }
}
