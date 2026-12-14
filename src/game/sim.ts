/**
 * War Games, the real thing: two platoons on voxel ground in a Rapier physics
 * world, each unit running its program one action at a time. Units walk and
 * drive over the voxel ground, a cell up or down at a step; shots are rays
 * cast step by step through the world, so they fly to where their target
 * stood and hit whatever is in the way; shells crater the ground and
 * engineers build it up. The same code runs headless in the arena and live on
 * the War Games screen.
 */
import RAPIER from "@dimforge/rapier3d-deterministic-compat"
import { type Action, type Army, type Cond, type Kind, type Target } from "./lang.ts"
import { CHUNK, EARTH, EMPTY, FORT, Terrain, type ChunkMesh } from "./world.ts"
import { Nav } from "./nav.ts"

let ready: Promise<void> | undefined
/** Rapier's WebAssembly has to load once before a match can start. */
export const loadPhysics = () => (ready ??= RAPIER.init())

interface Gun {
  damage: number
  reload: number
  min: number
  max: number
  speed: number
  steady: number
  spread: number
  splash?: number
  /** built wall cells a shot goes through before the next thing stops it */
  pierce?: number
}

interface Stats {
  hp: number
  speed: number
  turn: number
  aimTurn: number
  /** a soldier is a capsule this wide; a tank a box this far from its middle to its side */
  radius: number
  height: number
  vision: number
  cone: number
  /** cells of clearance its path needs on either side */
  clearance: number
  gun?: Gun
}

export const STATS: Record<Kind, Stats> = {
  marine: {
    hp: 100, speed: 2.2, turn: 6, aimTurn: 6, radius: 0.3, height: 1.5, vision: 18, cone: 1.75, clearance: 0,
    gun: { damage: 11, reload: 2.4, min: 0, max: 13, speed: 30, steady: 0.5, spread: 0.03 },
  },
  tank: {
    hp: 500, speed: 1.1, turn: 0.7, aimTurn: 0.8, radius: 1, height: 1.7, vision: 20, cone: 1.4, clearance: 2,
    gun: { damage: 80, reload: 4, min: 3, max: 20, speed: 9, steady: 1, spread: 0.012, splash: 1.5, pierce: 3 },
  },
  engineer: { hp: 90, speed: 1.8, turn: 6, aimTurn: 6, radius: 0.3, height: 1.5, vision: 14, cone: 1.4, clearance: 0 },
  tech: { hp: 80, speed: 1.9, turn: 6, aimTurn: 6, radius: 0.3, height: 1.5, vision: 16, cone: 2.1, clearance: 0 },
  // built by an engineer, never bought: a light gun on a post that sees all round and can't move
  turret: {
    hp: 150, speed: 0, turn: 3, aimTurn: 3, radius: 0.35, height: 1.2, vision: 16, cone: Math.PI, clearance: 0,
    gun: { damage: 9, reload: 2, min: 0, max: 14, speed: 30, steady: 0.4, spread: 0.03 },
  },
}

/**
 * Words the engine turns into numbers, and the other numbers that balance the
 * game. One object, so a balance run can change any of them before a match.
 */
export const RULES = {
  /** below this share of health a unit is hurt, and below the next, dying */
  hurt: 0.7,
  dying: 0.3,
  healRate: 16,
  repairRate: 20,
  /** how close a tech or engineer has to be to mend someone */
  reach: 1.6,
  shoutReach: 18,
  shoutTime: 1,
  heardFor: 6,
  fortifyTime: 0.6,
  splashDamage: 30,
  /** a crater's radius */
  crater: 1,
  /** within this, a unit sees all round it, not just in its cone */
  near: 3,
  alone: 6,
  crowd: 10,
  /** how far a walled-off line runs each side of its middle */
  wallReach: 8,
  /** how tall an engineer builds above the ground, in cells: enough to stop shots, sight and feet */
  wallCells: 3,
  /** the height, in cells, that stops a unit stepping over and a shot at chest height: a wall's first course */
  blockCells: 2,
  decideEvery: 0.25,
  /** seconds of an engineer's work to put up a turret */
  turretTime: 4,
  /** the hill in the middle of the field: how far out from its middle counts as on it */
  hillRadius: 4,
  /** seconds a side has to hold the hill, all told, to win there and then; 0 turns the hill off */
  hillWin: 60,
  /** a target this close is near, and one beyond this is far */
  closeBy: 5,
  farOff: 15,
  /** the canary: a unit that hasn't moved this far, fired, mended or built in this long is flagged as stuck */
  stuckMove: 0.5,
  stuckAfter: 8,
}

/** The middle of the hill. */
export const HILL_AT = { x: 0, z: 0 }
export const STEP = 1 / 30
export const LIMIT = 180

/** Heights on a unit, above its feet. */
const EYE = 1.35
const CHEST = 0.9
const TANK_EYE = 1.6
const TURRET_EYE = 1.05
const TURRET_CHEST = 0.7
const TURRET_MUZZLE = 0.95
const TANK_CHEST = 0.8
const TANK_MUZZLE = 1.15

export const FIELD = { x: 24, z: 14, cell: 0.5, bottom: -2, top: 6 }

export interface Unit {
  id: number
  team: 0 | 1
  kind: Kind
  program: string
  x: number
  y: number
  z: number
  yaw: number
  turret: number
  hp: number
  ammo: number
  steady: number
  act?: { key: string; action: Action; target?: number; t: number; point?: { x: number; z: number } }
  strafe: 1 | -1
  strafeT: number
  heard: Map<string, { target?: number; t: number }>
  /** where it's going this step, and which way it faces as it goes */
  want?: { dx: number; dz: number; face?: number }
  fall: number
  cover?: { x: number; z: number }
  /**
   * The line an engineer is walling: its middle, the way it faces, and its ground level, read once so the wall
   * can't raise its own floor. It keeps its line through cover breaks and a change of target, until it's far away.
   */
  line?: { x: number; z: number; dx: number; dz: number; floor: number }
  route?: { gx: number; gz: number; points: { x: number; y: number; z: number }[]; version: number; t: number }
  body: RAPIER.RigidBody
  collider: RAPIER.Collider
  shots: number
  hits: number
  dealt: number
  healed: number
  /** seconds since it fired, for the screen's muzzle flash and recoil */
  fired: number
  /** for a turret, the engineer who built it */
  builder?: number
  /** where and when it last got something done, for the canary that flags a stuck unit */
  still: { x: number; z: number; t: number; flagged: boolean; tried: number }
}

/** A unit that got nothing done for a while: didn't move, fire, mend or build. */
export interface Stuck {
  unit: number
  team: 0 | 1
  kind: Kind
  program: string
  /** blocked: it kept trying to move and couldn't; idle: it stood with its action getting nothing done */
  why: "blocked" | "idle"
  /** the rule's action, and the source line it came from */
  verb: string
  line?: number
  x: number
  z: number
  /** when it last got something done, and when the canary flagged it */
  since: number
  at: number
}

export interface Shot {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  gun: Gun
  owner: number
  team: 0 | 1
  flown: number
  at?: number
  /** the wall cells it has gone through */
  pierced: number
  /** where it was, a step ago, for drawing its streak */
  px: number
  py: number
  pz: number
}

/** Things that happened this step that the screen shows: blasts, heals, shouts, builds, kills. */
export type Event =
  | { kind: "blast"; x: number; y: number; z: number; big: boolean }
  | { kind: "hit"; x: number; y: number; z: number; unit: number }
  | { kind: "shout"; unit: number; topic: string }
  | { kind: "build"; x: number; y: number; z: number }
  | { kind: "death"; unit: number }

export interface Result {
  /** how it ended: one side wiped out, one side held the hill long enough, or time ran out */
  by: "rout" | "hill" | "time"
  /** seconds each side has held the hill */
  hold: [number, number]
  winner: 0 | 1 | "draw"
  time: number
  left: [number, number]
  units: Unit[]
  log: string[]
  stuck: Stuck[]
}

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

/** The maps a match can be played on. Every one is mirrored through its middle, so neither side starts with better ground. */
export const MAPS = ["field", "river", "pass", "town"] as const
export type MapName = (typeof MAPS)[number]

/** A box of ground [x0, x1, z0, z1, height]; each is laid twice, once as given and once mirrored through the middle. */
type Block = [number, number, number, number, number]

/** What each map adds to the open field: blocks of cover, and a shape the ground takes, given for the west half. */
const SHAPES: Record<MapName, { blocks: Block[]; shape?: (x: number, z: number, ground: number) => number }> = {
  // open ground with berms and rocks to fight from
  field: {
    blocks: [
      [-1, 0, 5.5, 8, 1.5],
      [-7, -6, 3, 7, 1],
      [-7, -6, -7, -3, 1],
      [-13, -12, -1.5, 1.5, 1.5],
      [-4, -2, -9, -8, 1],
      [-4, -2, 8, 9, 1],
    ],
  },
  // the hill is an island between two channels too deep to climb out of; each has a wide bridge and a narrow one
  // only soldiers fit across, so a bridge is a chokepoint worth walling and a bank worth shelling
  river: {
    blocks: [
      [-1, 0, 5.5, 8, 1.5],
      [-10, -9, 2, 5, 1],
      [-10, -9, -6, -3, 1],
      [-14, -13, -1.5, 1.5, 1.5],
    ],
    shape: (x, z, ground) => {
      if (x < -6.5 || x > -4.5) return ground
      const bridge = (z > -10 && z < -7) || Math.abs(z) < 0.75
      return bridge ? ground : -1
    },
  },
  // a ridge on each side of the hill with three gaps: one wide enough for a tank, two only a soldier fits
  pass: {
    blocks: [
      [-1, 0, 5.5, 8, 1.5],
      [-4, -2, -9, -8, 1],
      [-4, -2, 8, 9, 1],
    ],
    shape: (x, z, ground) => {
      if (x < -9.5 || x > -8) return ground
      const gap = (z > 3.5 && z < 7) || (z > -6.5 && z < -5.5) || Math.abs(z) < 0.5
      return gap ? ground : Math.max(ground, 2)
    },
  },
  // blocks of buildings too tall to see over, with streets just wide enough for a tank, around an open hill
  town: {
    blocks: [
      [-1, 0, 5.5, 8, 1.5],
      ...([-14.5, -9] as const).flatMap((x0) =>
        ([-10.5, -4.5, 1.5, 7.5] as const).map((z0): Block => [x0, x0 + 2.5, z0, z0 + 3, 2.5]),
      ),
    ],
  },
}

/** Lay a map's ground: hills at the field's edges, the hill's plateau in the middle, and the map's own shapes. */
export function layField(t: Terrain, map: MapName = "field") {
  const { blocks, shape } = SHAPES[map]
  const ground = (x: number, z: number) => {
    const edge = Math.max(0, Math.abs(z) - 10) * 0.7 + Math.max(0, Math.abs(x) - 21) * 0.8
    const roll = Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.6 + 0.6
    // the hill in the middle: a low plateau a step up, open on top, so a fight for it is a fight in the open
    const plateau = Math.hypot(x - HILL_AT.x, z - HILL_AT.z) < RULES.hillRadius ? 0.5 : 0
    const open = edge + (Math.abs(z) > 9 ? roll * 0.6 : 0) + plateau
    if (!shape) return open
    // the map's shape, given for the west half, laid on both halves through the middle
    return x <= 0 ? shape(x, z, open) : shape(-x, -z, open)
  }
  const cover = (x: number, z: number) => {
    let h = 0
    for (const [x0, x1, z0, z1, top] of blocks) {
      if (x > x0 && x < x1 && z > z0 && z < z1) h = Math.max(h, top)
      if (-x > x0 && -x < x1 && -z > z0 && -z < z1) h = Math.max(h, top)
    }
    return h
  }
  t.fill((x, y, z) => (y < ground(x, z) || y < cover(x, z) ? EARTH : EMPTY))
}

export class Match {
  units: Unit[] = []
  shots: Shot[] = []
  events: Event[] = []
  time = 0
  log: string[] = []
  armies: [Army, Army]
  rand: () => number
  terrain: Terrain
  nav: Nav
  world: RAPIER.World
  private ground: RAPIER.RigidBody
  private chunks = new Map<string, RAPIER.Collider>()
  private owners = new Map<number, Unit>()
  /** the latest marching of each chunk, for the screen to draw */
  meshes = new Map<string, ChunkMesh>()
  private decideIn = 0
  over?: Result
  /** seconds each side has held the hill, who holds it this step, and whether both sides are on it */
  hold: [number, number] = [0, 0]
  holder?: 0 | 1
  contested = false
  /** what each side last saw of each enemy, and when: the fog of war's memory */
  memory: [Map<number, { x: number; z: number; t: number }>, Map<number, { x: number; z: number; t: number }>] = [new Map(), new Map()]
  /** sight and line of fire, worked out at most once a step for each pair */
  private sightCache = new Map<number, boolean>()
  /** who's been healed or repaired this step: one mender at a time, so menders can't stack on one unit */
  private mended = new Set<number>()
  private fireCache = new Map<number, "clear" | "cover" | "ally" | "other">()

  /** the map this match is played on */
  map: MapName

  constructor(a: Army, b: Army, seed: number, map?: MapName) {
    this.armies = [a, b]
    this.rand = random(seed)
    this.terrain = new Terrain(
      { x: -FIELD.x, y: FIELD.bottom, z: -FIELD.z },
      { x: FIELD.x * 2, y: FIELD.top - FIELD.bottom, z: FIELD.z * 2 },
      FIELD.cell,
    )
    // the seed picks a map when none is named, so matches vary by themselves
    this.map = map ?? MAPS[seed % MAPS.length]
    layField(this.terrain, this.map)
    this.nav = new Nav(this.terrain)
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = STEP
    this.ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.rebuildGround()
    // the field's edges: walls no one can see, shoot through or walk past
    const tall = FIELD.top - FIELD.bottom + 10
    for (const [x, z, hx, hz] of [
      [FIELD.x + 0.5, 0, 0.5, FIELD.z + 1],
      [-FIELD.x - 0.5, 0, 0.5, FIELD.z + 1],
      [0, FIELD.z + 0.5, FIELD.x + 1, 0.5],
      [0, -FIELD.z - 0.5, FIELD.x + 1, 0.5],
    ])
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, tall, hz).setTranslation(x, 0, z), this.ground)
    ;[a, b].forEach((army, team) => this.deploy(army, team as 0 | 1))
    this.world.step()
  }

  /** Remarch the chunks that changed and swap in their new colliders. */
  private rebuildGround() {
    for (const m of this.terrain.takeDirty()) {
      const key = `${m.ci},${m.ck}`
      const old = this.chunks.get(key)
      if (old) this.world.removeCollider(old, false)
      this.meshes.set(key, m)
      if (!m.positions.length) {
        this.chunks.delete(key)
        continue
      }
      const indices = new Uint32Array(m.positions.length / 3).map((_, i) => i)
      this.chunks.set(key, this.world.createCollider(RAPIER.ColliderDesc.trimesh(m.positions, indices), this.ground))
    }
  }

  private deploy(army: Army, team: 0 | 1) {
    const side = team === 0 ? -1 : 1
    const front = army.units.filter((u) => u.kind !== "tank")
    const back = army.units.filter((u) => u.kind === "tank")
    const lay = (list: typeof army.units, x: number) =>
      list.forEach((u, i) => {
        const z = list.length === 1 ? 0 : -7 + (14 * i) / (list.length - 1)
        const px = side * (x + (this.rand() - 0.5))
        const pz = side * (z + (this.rand() - 0.5) * 2)
        this.spawn(team, u.kind, u.program, px, pz)
      })
    // clear of the hills at the field's ends, so even a tank has flat ground to start on
    lay(front, 17)
    lay(back, 19)
  }

  private spawn(team: 0 | 1, kind: Kind, program: string, x: number, z: number, yaw?: number) {
    const s = STATS[kind]
    const y = this.terrain.surface(x, z)
    const tank = kind === "tank"
    const centre = tank ? 0.6 : s.height / 2
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + centre + 0.05, z))
    const desc = tank ? RAPIER.ColliderDesc.cuboid(1, 0.55, 1.4) : RAPIER.ColliderDesc.capsule(s.height / 2 - s.radius, s.radius)
    const collider = this.world.createCollider(desc, body)
    const u: Unit = {
      id: this.units.length, team, kind, program, x, y, z, yaw: yaw ?? (team === 0 ? Math.PI / 2 : -Math.PI / 2), turret: 0,
      hp: s.hp, ammo: 0.3 + this.rand() * 0.5, steady: 0, strafe: this.rand() < 0.5 ? 1 : -1, strafeT: 0, heard: new Map(),
      fall: 0, body, collider, shots: 0, hits: 0, dealt: 0, healed: 0, fired: 99,
      still: { x, z, t: this.time, flagged: false, tried: 0 },
    }
    this.units.push(u)
    this.owners.set(collider.handle, u)
    return u
  }

  // ---------- seeing and shooting, by rays through the world ----------

  alive = (u: Unit) => u.hp > 0
  dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

  private eye(u: Unit) {
    return { x: u.x, y: u.y + (u.kind === "tank" ? TANK_EYE : u.kind === "turret" ? TURRET_EYE : EYE), z: u.z }
  }
  chest(u: Unit) {
    return { x: u.x, y: u.y + (u.kind === "tank" ? TANK_CHEST : u.kind === "turret" ? TURRET_CHEST : CHEST), z: u.z }
  }
  private head(u: Unit) {
    return { x: u.x, y: u.y + STATS[u.kind].height - 0.15, z: u.z }
  }
  muzzle(u: Unit) {
    const yaw = u.kind === "tank" ? u.yaw + u.turret : u.yaw
    const out = u.kind === "tank" ? 2.4 : 0.6
    const height = u.kind === "tank" ? TANK_MUZZLE : u.kind === "turret" ? TURRET_MUZZLE : CHEST
    return { x: u.x + Math.sin(yaw) * out, y: u.y + height, z: u.z + Math.cos(yaw) * out }
  }

  /** What a ray from a point toward another first hits before reaching it: nothing, the ground, or a unit. */
  private probe(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, skip?: Unit) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const dz = to.z - from.z
    const len = Math.hypot(dx, dy, dz)
    if (len < 1e-6) return { what: "nothing" as const }
    const ray = new RAPIER.Ray(from, { x: dx / len, y: dy / len, z: dz / len })
    const hit = this.world.castRay(ray, len, true, undefined, undefined, skip?.collider, undefined, (c) => {
      const o = this.owners.get(c.handle)
      return !o || this.alive(o)
    })
    if (!hit) return { what: "nothing" as const }
    const unit = this.owners.get(hit.collider.handle)
    const at = { x: from.x + (dx / len) * hit.timeOfImpact, y: from.y + (dy / len) * hit.timeOfImpact, z: from.z + (dz / len) * hit.timeOfImpact }
    return unit ? { what: "unit" as const, unit, at } : { what: "ground" as const, at }
  }

  sees(u: Unit, o: Unit) {
    const key = u.id * 1024 + o.id
    let seen = this.sightCache.get(key)
    if (seen === undefined) {
      seen = this.look(u, o)
      this.sightCache.set(key, seen)
      if (seen) this.memory[u.team].set(o.id, { x: o.x, z: o.z, t: this.time })
    }
    return seen
  }

  private look(u: Unit, o: Unit) {
    const d = this.dist(u, o)
    if (d > STATS[u.kind].vision) return false
    const facing = u.kind === "tank" ? u.yaw + u.turret : u.yaw
    if (d > RULES.near && Math.abs(wrap(Math.atan2(o.x - u.x, o.z - u.z) - facing)) > STATS[u.kind].cone) return false
    // its head, or failing that its chest, in plain view
    for (const point of [this.head(o), this.chest(o)]) {
      const p = this.probe(this.eye(u), point, u)
      if (p.what === "nothing" || (p.what === "unit" && p.unit === o)) return true
      if (p.what === "unit" && p.unit.kind !== "tank") return true
    }
    return false
  }

  /** What a shot from u at o would meet first: o itself, the ground, an ally of u's, or someone else. */
  lineOfFire(u: Unit, o: Unit): "clear" | "cover" | "ally" | "other" {
    const key = u.id * 1024 + o.id
    const known = this.fireCache.get(key)
    if (known) return known
    const line = this.traceFire(u, o)
    this.fireCache.set(key, line)
    return line
  }

  private traceFire(u: Unit, o: Unit): "clear" | "cover" | "ally" | "other" {
    const from = this.muzzle(u)
    const to = this.chest(o)
    const p = this.probe(from, to, u)
    if (p.what === "ground" && !this.pierces(u, from, to)) return "cover"
    if (p.what === "unit" && p.unit !== o) return p.unit.team === u.team ? "ally" : "other"
    // a shot strays by up to its gun's spread, so an ally beside the line is in the way too
    const g = STATS[u.kind].gun
    const ax = to.x - from.x
    const az = to.z - from.z
    const len = Math.hypot(ax, az)
    for (const a of this.units) {
      if (a === u || a.team !== u.team || !this.alive(a) || a.kind === "turret") continue
      const c = this.chest(a)
      const along = ((c.x - from.x) * ax + (c.z - from.z) * az) / len
      if (along <= 0 || along >= len + STATS[a.kind].radius) continue
      const off = Math.abs((c.x - from.x) * az - (c.z - from.z) * ax) / len
      if (off < STATS[a.kind].radius + 0.15 + along * (g?.spread ?? 0)) return "ally"
    }
    return "clear"
  }

  /** Whether u's gun goes through everything solid between two points: built wall only, no more cells than it pierces. */
  private pierces(u: Unit, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) {
    const most = STATS[u.kind].gun?.pierce ?? 0
    if (!most) return false
    const t = this.terrain
    const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
    const cells = new Set<string>()
    for (let d = 0; d <= len; d += t.cell / 4) {
      const f = d / len
      const cell = t.cellOf(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, from.z + (to.z - from.z) * f)
      const fill = t.get(...cell)
      if (fill === EARTH) return false
      if (fill === FORT) cells.add(cell.join())
      if (cells.size > most) return false
    }
    return true
  }

  // ---------- reading a program ----------

  resolve(u: Unit, t: Target | undefined): Unit | undefined {
    if (!t || t.side === "me") return u
    if (t.side === "heard") {
      const h = u.heard.get(t.topic!)
      const o = h && this.time - h.t <= RULES.heardFor && h.target !== undefined ? this.units[h.target] : undefined
      return o && this.alive(o) ? o : undefined
    }
    let pool = this.units.filter((o) => o !== u && this.alive(o) && (t.side === "ally" ? o.team === u.team : o.team !== u.team))
    if (t.kind) pool = pool.filter((o) => o.kind === t.kind)
    if (t.health === "hurt") pool = pool.filter((o) => o.hp / STATS[o.kind].hp < RULES.hurt)
    if (t.health === "dying") pool = pool.filter((o) => o.hp / STATS[o.kind].hp < RULES.dying)
    if (t.side === "enemy") pool = pool.filter((o) => this.sees(u, o))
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
      return !!h && this.time - h.t <= RULES.heardFor
    }
    if ("self" in c) {
      const gun = STATS[u.kind].gun
      switch (c.self) {
        case "dying": return share(u) < RULES.dying
        case "hurt": return share(u) < RULES.hurt
        case "fresh": return share(u) >= RULES.hurt
        case "reloading": return !!gun && u.ammo < 1
        case "ready": return !!gun && u.ammo >= 1
        case "incoming": return this.shots.some((p) => p.at === u.id)
        case "shell incoming": return this.shots.some((p) => p.at === u.id && !!p.gun.splash)
        case "bullet incoming": return this.shots.some((p) => p.at === u.id && !p.gun.splash)
        case "my turret stands": return this.units.some((t) => t.kind === "turret" && t.builder === u.id && this.alive(t))
        case "ours": return this.holder === u.team
        case "theirs": return this.holder !== undefined && this.holder !== u.team
        case "contested": return this.contested
        case "on hill": return this.onHill(u)
        case "alone": return !this.units.some((o) => o !== u && this.alive(o) && o.team === u.team && this.dist(u, o) < RULES.alone)
        case "outnumbered":
        case "outnumbering": {
          const foes = this.units.filter((o) => this.alive(o) && o.team !== u.team && this.sees(u, o)).length
          const friends = this.units.filter((o) => this.alive(o) && o.team === u.team && this.dist(u, o) < RULES.crowd).length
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
      case "near": return d <= RULES.closeBy
      case "far": return d > RULES.farOff
      case "can hit me": {
        // you're inside its gun's reach, past its minimum, with nothing in the way: wherever its gun points now,
        // it can turn
        const its = STATS[o.kind].gun
        if (!its || d < its.min || d > its.max) return false
        const p = this.probe(this.eye(o), this.chest(u), o)
        return p.what === "nothing" || (p.what === "unit" && p.unit === u)
      }
      case "out of range": return !!gun && d > gun.max
      case "reloading": return !!STATS[o.kind].gun && o.ammo < 1
      case "ready": return !!STATS[o.kind].gun && o.ammo >= 1
      case "about to fire": return this.aboutToFire(o)
      case "aiming at me": return o.act?.action.verb === "shoot" && o.act.target === u.id
      case "dying": return share(o) < RULES.dying
      case "hurt": return share(o) < RULES.hurt
      case "fresh": return share(o) >= RULES.hurt
      case "exposed": return this.lineOfFire(u, o) === "clear"
      case "covered": return this.lineOfFire(u, o) === "cover"
    }
  }

  /** Whether a gun can fire at a point without its blast catching an ally: always, if its shot doesn't burst. */
  private splashSafe(u: Unit, at: { x: number; y: number; z: number }) {
    const splash = STATS[u.kind].gun?.splash
    if (!splash) return true
    return !this.units.some((a) => {
      if (a === u || a.team !== u.team || !this.alive(a)) return false
      const c = this.chest(a)
      return Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < splash + STATS[a.kind].radius
    })
  }

  /** Where a place lies from a unit: straight down the field from it, at the enemy's end or its own. */
  /** Whether a unit counts as on the hill: alive, able to move, and within its reach. Turrets don't hold ground. */
  onHill(u: Unit) {
    return this.alive(u) && u.kind !== "turret" && this.dist(u, HILL_AT) <= RULES.hillRadius
  }

  private placeOf(u: Unit, t: Target) {
    if (t.place === "hill") return { ...HILL_AT }
    const home = u.team === 0 ? -1 : 1
    const end = t.place === "enemy" ? -home : home
    return { x: end * (FIELD.x - 4), z: u.z }
  }

  private decide(u: Unit) {
    if (u.kind === "turret") {
      // a turret's own program: the weakest enemy it can hit, else wait
      const g = STATS.turret.gun!
      let best: Unit | undefined
      for (const o of this.units) {
        if (o.team === u.team || !this.alive(o) || this.dist(u, o) > g.max) continue
        if (!this.sees(u, o) || this.lineOfFire(u, o) !== "clear") continue
        if (!best || o.hp < best.hp) best = o
      }
      const key = best ? `turret:${best.id}` : "turret:"
      if (u.act?.key !== key) {
        u.steady = 0
        u.act = best ? { key, action: { verb: "shoot" }, target: best.id, t: 0 } : undefined
      }
      return
    }
    for (const r of this.armies[u.team].programs[u.program]) {
      if (!r.when.every((c) => this.test(u, c))) continue
      if (r.then.target?.side === "place") {
        // a place is somewhere to go to, get away from, or build toward; nothing else takes one
        const v = r.then.verb
        if (!["approach", "retreat from", "wall off", "fortify between me and", "build turret"].includes(v)) continue
        if ((v === "wall off" || v === "fortify between me and" || v === "build turret") && u.kind !== "engineer") continue
        const key = `${r.line}:place`
        if (u.act?.key !== key) {
          u.act = { key, action: r.then, t: 0, point: this.placeOf(u, r.then.target) }
          u.cover = undefined
        }
        return
      }
      const o = r.then.target ? this.resolve(u, r.then.target) : undefined
      // an action aimed at nobody can't run, nor one this kind of unit can't do: on to the next rule
      if (r.then.target && !o) continue
      const v = r.then.verb
      if ((v === "shoot" || v === "breach") && !STATS[u.kind].gun) continue
      if (v === "breach" && u.kind !== "tank") continue
      // techs heal soldiers; engineers repair tanks and turrets
      if (v === "heal" && (u.kind !== "tech" || o === u || o?.kind === "tank" || o?.kind === "turret")) continue
      if (v === "repair" && (u.kind !== "engineer" || (o?.kind !== "tank" && o?.kind !== "turret"))) continue
      if (v === "build turret" && u.kind !== "engineer") continue
      // one mender at a time: when another already mends T, this one goes on to its next rule instead of standing idle
      if ((v === "repair" || v === "heal") && this.mendedBy(o!, u)) continue
      if (v === "shout" && u.kind !== "tech") continue
      if ((v === "fortify between me and" || v === "wall off") && u.kind !== "engineer") continue
      const key = `${r.line}:${o?.id ?? ""}`
      if (u.act?.key !== key) {
        if (u.act?.target !== o?.id || u.act?.action.verb !== v) u.steady = 0
        u.act = { key, action: r.then, target: o?.id, t: 0 }
        u.cover = undefined
      }
      return
    }
    u.act = undefined
  }

  /** Whether an ally other than u stands within reach of o and mends it, and has the better claim: u isn't in reach, or it came first. */
  private mendedBy(o: Unit, u: Unit) {
    const inReach = (m: Unit) => this.dist(m, o) <= RULES.reach + STATS[o.kind].radius
    return this.units.some(
      (m) =>
        m !== u && this.alive(m) && m.team === u.team && m.act?.target === o.id &&
        (m.act.action.verb === "repair" || m.act.action.verb === "heal") && inReach(m) && (!inReach(u) || m.id < u.id),
    )
  }

  // ---------- moving ----------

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

  /** Head along (dx, dz) this step, facing `face` if given. The physics does the moving. */
  private go(u: Unit, dx: number, dz: number, face?: number) {
    const len = Math.hypot(dx, dz)
    if (len < 1e-6) return
    u.want = { dx: dx / len, dz: dz / len, face }
  }

  /** Go to a point along a path round walls and pits, worked out again as the goal or the ground changes. */
  private travel(u: Unit, gx: number, gz: number, face?: number) {
    const r = u.route
    if (!r || Math.hypot(r.gx - gx, r.gz - gz) > 1.5 || r.version !== this.terrain.version || this.time - r.t > 2) {
      u.route = { gx, gz, points: this.nav.path(u, { x: gx, z: gz }, STATS[u.kind].clearance), version: this.terrain.version, t: this.time }
    }
    const pts = u.route!.points
    while (pts.length > 1 && this.dist(u, pts[0]) < 0.45) pts.shift()
    const next = pts.length && this.dist(u, pts[0]) > 0.2 ? pts[0] : { x: gx, z: gz }
    this.go(u, next.x - u.x, next.z - u.z, face)
  }

  /**
   * A unit whose way is blocked asks the ally in its way to step aside, off its line: allies jam each other in
   * gaps and behind tanks otherwise. A soldier can't shift a tank, and a turret doesn't move.
   */
  private shove(u: Unit, dx: number, dz: number) {
    const len = Math.hypot(dx, dz)
    const reach = STATS[u.kind].radius + len * 2
    for (const o of this.units) {
      if (o === u || o.team !== u.team || !this.alive(o) || o.kind === "turret") continue
      if (o.kind === "tank" && u.kind !== "tank") continue
      const ox = o.x - u.x
      const oz = o.z - u.z
      if (Math.hypot(ox, oz) > reach + STATS[o.kind].radius || ox * dx + oz * dz <= 0) continue
      // off to whichever side of u's line it already leans
      const side = ox * dz - oz * dx >= 0 ? 1 : -1
      const step = STATS[o.kind].speed * STEP
      const sx = (dz / len) * side * step
      const sz = (-dx / len) * side * step
      if (this.footing(o, o.x + sx, o.z + sz)) {
        o.x += sx
        o.z += sz
        o.body.setNextKinematicTranslation({ x: o.x, y: o.body.translation().y, z: o.z })
      }
    }
  }

  /** Whether a unit of this kind can stand at a point coming from where it is: ground no more than a step up or down, and room. */
  private footing(u: Unit, x: number, z: number) {
    const t = this.terrain
    const [i, , k] = t.cellOf(x, 0, z)
    const [i0, , k0] = t.cellOf(u.x, 0, u.z)
    if (i < 0 || k < 0 || i >= t.nx || k >= t.nz) return false
    const here = [Math.max(0, Math.min(t.nx - 1, i0)), Math.max(0, Math.min(t.nz - 1, k0))] as const
    if ((i !== i0 || k !== k0) && Math.abs(this.nav.top(i, k) - this.nav.top(...here)) > 1) return false
    // somewhere it can't stand is no place to step to, unless it's already stuck on such ground: then any step
    // within the same cell, or onto ground it can stand on, lets it work its way out
    const clear = STATS[u.kind].clearance
    if (!this.nav.canStand(i, k, clear) && (this.nav.canStand(...here, clear) || i !== i0 || k !== k0)) return false
    const r = STATS[u.kind].radius
    return !this.units.some((o) => o !== u && this.alive(o) && Math.hypot(o.x - x, o.z - z) < r + STATS[o.kind].radius && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - u.x, o.z - u.z))
  }

  /**
   * Move every unit that wants to across the voxel ground: a step goes if the ground there is no more than a cell
   * up or down and there's room, else it slides along whatever's in the way. Feet settle onto the surface, so a
   * ramp is climbed and a crater dropped into. The physics bodies follow, for the rays that shots and sight cast.
   */
  private move(dt: number) {
    for (const u of this.units) {
      if (!this.alive(u)) continue
      const s = STATS[u.kind]
      if (u.want) {
        const heading = Math.atan2(u.want.dx, u.want.dz)
        const onIt = this.turnTo(u, u.want.face ?? heading, dt)
        // a tank swings round to its way before it drives it, unless it's crabbing to the side while facing something
        const go = u.kind !== "tank" || u.want.face !== undefined || onIt || Math.abs(wrap(heading - u.yaw)) < 0.3
        if (go) {
          const dx = u.want.dx * s.speed * dt
          const dz = u.want.dz * s.speed * dt
          if (this.footing(u, u.x + dx, u.z + dz)) {
            u.x += dx
            u.z += dz
          } else if (Math.abs(dx) > 0.3 * Math.hypot(dx, dz) && this.footing(u, u.x + dx, u.z)) u.x += dx
          // a slide along a wall counts only when it's a real share of the step, not a sliver that gets nowhere
          else if (Math.abs(dz) > 0.3 * Math.hypot(dx, dz) && this.footing(u, u.x, u.z + dz)) u.z += dz
          else {
            // the way is blocked, often by a unit the path doesn't know about: veer round it, keeping to one side
            // so the unit works its way past instead of rocking in place
            this.shove(u, dx, dz)
            for (const turn of [0.8, 1.57, -0.8, -1.57]) {
              const c = Math.cos(turn * u.strafe)
              const sn = Math.sin(turn * u.strafe)
              const vx = dx * c + dz * sn
              const vz = dz * c - dx * sn
              if (!this.footing(u, u.x + vx, u.z + vz)) continue
              u.x += vx
              u.z += vz
              if (turn < 0) u.strafe = u.strafe === 1 ? -1 : 1
              break
            }
          }
        }
      }
      if (u.want) u.still.tried += dt
      u.want = undefined
      // feet onto the ground: up a ramp quickly, down into a hole under gravity
      const ground = this.terrain.surface(u.x, u.z)
      if (ground >= u.y) {
        u.y = Math.min(ground, u.y + Math.max(0.05, (ground - u.y) * 12 * dt))
        u.fall = 0
      } else {
        u.fall = Math.max(-20, u.fall - 9.81 * dt)
        u.y = Math.max(ground, u.y + u.fall * dt)
        if (u.y === ground) u.fall = 0
      }
      const centre = u.kind === "tank" ? 0.6 : s.height / 2
      u.body.setNextKinematicTranslation({ x: u.x, y: u.y + centre, z: u.z })
      if (u.kind === "tank") {
        const half = u.yaw / 2
        u.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) })
      }
    }
  }

  // ---------- doing ----------

  /** A spot out of `o`'s sight behind ground at least head high, within reach. */
  private coverFrom(u: Unit, o: Unit) {
    const t = this.terrain
    let best: { x: number; z: number } | undefined
    let near = Infinity
    const [ui, , uk] = t.cellOf(u.x, 0, u.z)
    const reach = Math.ceil(12 / t.cell)
    const ground = this.nav.top(Math.max(0, Math.min(t.nx - 1, ui)), Math.max(0, Math.min(t.nz - 1, uk)))
    for (let k = uk - reach; k <= uk + reach; k++)
      for (let i = ui - reach; i <= ui + reach; i++) {
        if (i < 0 || k < 0 || i >= t.nx || k >= t.nz) continue
        if (this.nav.top(i, k) - ground < 3) continue
        const c = t.centerOf(i, 0, k)
        const d = this.dist(u, c)
        if (d >= near) continue
        const away = Math.hypot(c.x - o.x, c.z - o.z)
        const spot = { x: c.x + ((c.x - o.x) / away) * 0.9, z: c.z + ((c.z - o.z) / away) * 0.9 }
        const [si, , sk] = t.cellOf(spot.x, 0, spot.z)
        if (si < 0 || sk < 0 || si >= t.nx || sk >= t.nz || !this.nav.canStand(si, sk, STATS[u.kind].clearance)) continue
        const sy = t.surface(spot.x, spot.z)
        if (this.probe(this.eye(o), { x: spot.x, y: sy + STATS[u.kind].height - 0.15, z: spot.z }, o).what !== "ground") continue
        near = d
        best = spot
      }
    return best
  }

  /** Raise the column at a point by one cell, up to a wall's height over the ground it stands on. */
  private build(x: number, z: number, floor: number) {
    const t = this.terrain
    const [i, , k] = t.cellOf(x, 0, z)
    if (i < 0 || k < 0 || i >= t.nx || k >= t.nz) return false
    if (this.units.some((v) => this.alive(v) && this.dist(v, { x, z }) < STATS[v.kind].radius + t.cell)) return false
    const top = t.top(i, k)
    if (top - floor >= RULES.wallCells) return false
    if (!t.set(i, top + 1, k, FORT)) return false
    const c = t.centerOf(i, top + 1, k)
    this.events.push({ kind: "build", x: c.x, y: c.y, z: c.z })
    return true
  }

  private act(u: Unit, dt: number) {
    const s = STATS[u.kind]
    if (s.gun) u.ammo = Math.min(1, u.ammo + dt / s.gun.reload)
    u.fired += dt
    const a = u.act
    if (!a) return
    a.t += dt
    const o = a.target !== undefined ? this.units[a.target] : undefined
    if (o && !this.alive(o)) return
    // a unit, or a place on the field
    const p = o ?? a.point
    const toward = p ? { dx: p.x - u.x, dz: p.z - u.z, d: this.dist(u, p) } : { dx: 0, dz: 0, d: 0 }
    const facing = p ? Math.atan2(toward.dx, toward.dz) : u.yaw
    const range = s.gun ? s.gun.max : RULES.reach
    const flip = () => {
      u.strafe = u.strafe === 1 ? -1 : 1
      u.strafeT = 0
    }
    switch (a.action.verb) {
      case "close in on": {
        // as close as this unit's gun still fires, and never into the target: a marine ends up inside a tank's
        // minimum range, a tank just outside its own
        const stop = Math.max((s.gun?.min ?? 0) + STATS[o!.kind].radius + 0.3, STATS[o!.kind].radius + s.radius + 0.6)
        if (toward.d > stop) this.travel(u, o!.x, o!.z)
        else this.turnTo(u, facing, dt)
        return
      }
      case "approach":
        // a unit is close enough well in range of its target, well inside the hill, or right at any other place
        if (toward.d > (o ? range * 0.85 : a.action.target?.place === "hill" ? RULES.hillRadius * 0.6 : 1)) this.travel(u, p!.x, p!.z)
        return
      case "follow":
        if (toward.d > 2) this.travel(u, o!.x, o!.z)
        return
      case "retreat from":
        this.go(u, -toward.dx, -toward.dz)
        return
      case "strafe":
        u.strafeT += dt
        this.go(u, -toward.dz * u.strafe, toward.dx * u.strafe, facing)
        if (u.strafeT > 1.6) flip()
        return
      case "keep range from":
        u.strafeT += dt
        if (toward.d < range * 0.7) this.go(u, -toward.dx, -toward.dz, facing)
        else if (toward.d > range * 0.92) this.travel(u, o!.x, o!.z)
        else {
          this.go(u, -toward.dz * u.strafe, toward.dx * u.strafe, facing)
          if (u.strafeT > 1.6) flip()
        }
        return
      case "flank": {
        const side = o!.yaw + (Math.PI / 2) * u.strafe
        const spot = { x: o!.x + Math.sin(side) * range * 0.7, z: o!.z + Math.cos(side) * range * 0.7 }
        if (this.dist(u, spot) > 0.6) this.travel(u, spot.x, spot.z)
        else this.turnTo(u, facing, dt)
        return
      }
      case "take cover from":
        u.cover ??= this.coverFrom(u, o!) ?? { x: u.x - toward.dx * 0.5, z: u.z - toward.dz * 0.5 }
        if (this.dist(u, u.cover) > 0.25) this.travel(u, u.cover.x, u.cover.z)
        else this.turnTo(u, facing, dt)
        return
      case "hold":
        return
      case "advance":
      case "fall back": {
        const home = u.team === 0 ? -1 : 1
        if (a.action.verb === "advance") {
          // toward the nearest place an enemy was last seen; with no sign of one, toward their end of the field
          let goal: { x: number; z: number } | undefined
          for (const [id, seen] of this.memory[u.team]) {
            if (!this.alive(this.units[id])) continue
            if (!goal || this.dist(u, seen) < this.dist(u, goal)) goal = seen
          }
          // somewhere it has already reached and found empty is forgotten
          if (goal && this.dist(u, goal) < 2) {
            for (const [id, seen] of this.memory[u.team]) if (seen === goal) this.memory[u.team].delete(id)
            goal = undefined
          }
          goal ??= { x: -home * (FIELD.x - 4), z: u.z }
          this.travel(u, goal.x, goal.z)
        } else this.travel(u, home * (FIELD.x - 4), u.z)
        return
      }
      case "shoot": {
        const g = s.gun!
        const on = u.kind === "tank" ? this.turnTo(u, facing, dt, true) : this.turnTo(u, facing, dt)
        u.steady = on ? u.steady + dt : 0
        // hold fire while cover or an ally is in the way: the gun stays ready for when it clears
        // a gun never fires on its own side, whatever the program names
        if (o!.team === u.team) return
        if (u.steady >= g.steady && u.ammo >= 1 && toward.d >= g.min && toward.d <= g.max && this.sees(u, o!)) {
          const line = this.lineOfFire(u, o!)
          // and a shell that would burst on its own side waits too
          if ((line === "clear" || line === "other") && this.splashSafe(u, this.chest(o!))) this.fire(u, this.chest(o!), o!.id)
        }
        return
      }
      case "breach": {
        // shell the first ground on the line to the target, to open a way through
        const g = s.gun!
        const p = this.probe(this.muzzle(u), this.chest(o!), u)
        if (p.what !== "ground" || this.dist(u, p.at) < g.min) return
        u.steady = this.turnTo(u, Math.atan2(p.at.x - u.x, p.at.z - u.z), dt, true) ? u.steady + dt : 0
        if (u.steady >= g.steady && u.ammo >= 1 && this.splashSafe(u, p.at)) this.fire(u, p.at)
        return
      }
      case "repair":
      case "heal": {
        if (toward.d > RULES.reach + STATS[o!.kind].radius) return void this.travel(u, o!.x, o!.z)
        this.turnTo(u, facing, dt)
        if (this.mended.has(o!.id)) return
        this.mended.add(o!.id)
        const before = o!.hp
        o!.hp = Math.min(STATS[o!.kind].hp, o!.hp + (a.action.verb === "repair" ? RULES.repairRate : RULES.healRate) * dt)
        u.healed += o!.hp - before
        return
      }
      case "shout":
        if (a.t >= RULES.shoutTime) {
          for (const l of this.units) if (this.alive(l) && l.team === u.team && this.dist(u, l) <= RULES.shoutReach) l.heard.set(a.action.topic!, { target: o?.id, t: this.time })
          this.events.push({ kind: "shout", unit: u.id, topic: a.action.topic! })
          a.t = 0
        }
        return
      case "fortify between me and": {
        this.turnTo(u, facing, dt)
        if (a.t < RULES.fortifyTime) return
        a.t = 0
        const fx = u.x + (toward.dx / toward.d) * 1.1
        const fz = u.z + (toward.dz / toward.d) * 1.1
        const [i, , k] = this.terrain.cellOf(fx, 0, fz)
        this.build(fx, fz, this.terrain.ground(Math.max(0, Math.min(this.terrain.nx - 1, i)), Math.max(0, Math.min(this.terrain.nz - 1, k))))
        return
      }
      case "build turret": {
        // a spot in front, toward the target if it names one, else the way the engineer faces; if an ally or a wall
        // is there, the nearest free spot round the engineer, turning as little from that way as it can
        const ahead = p ? Math.atan2(toward.dx, toward.dz) : u.yaw
        const t = this.terrain
        const free = (spot: { x: number; z: number }) => {
          const [i, , k] = t.cellOf(spot.x, 0, spot.z)
          return (
            i >= 0 && k >= 0 && i < t.nx && k < t.nz && this.nav.canStand(i, k, 0) &&
            !this.units.some((v) => this.alive(v) && this.dist(v, spot) < STATS[v.kind].radius + 0.4)
          )
        }
        let yaw = ahead
        let spot: { x: number; z: number } | undefined
        for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
          const at = { x: u.x + Math.sin(ahead + turn) * 1.2, z: u.z + Math.cos(ahead + turn) * 1.2 }
          if (!free(at)) continue
          yaw = ahead + turn
          spot = at
          break
        }
        // nowhere at all to put it: the work starts again once there is
        if (!spot) return void (a.t = 0)
        this.turnTo(u, yaw, dt)
        if (a.t < RULES.turretTime) return
        a.t = 0
        const built = this.spawn(u.team, "turret", "", spot.x, spot.z, yaw)
        built.builder = u.id
        const c = this.chest(built)
        this.events.push({ kind: "build", x: c.x, y: c.y, z: c.z })
        this.log.push(`${this.time.toFixed(1)}s ${this.name(u)} built ${this.name(built)}`)
        return
      }
      case "wall off": {
        const t = this.terrain
        const d = toward.d || 1
        const dx = toward.dx / d
        const dz = toward.dz / d
        const line = u.line
        // keep the line while it still stands between the engineer and what it walls off; a new one only if there's
        // none, it's far away, or the target has got round behind it
        const behind = line && p ? (p.x - line.x) * line.dx + (p.z - line.z) * line.dz < 0 : false
        if (!line || this.dist(u, line) > RULES.wallReach + 4 || behind) {
          let x = u.x + dx * 1.5
          let z = u.z + dz * 1.5
          // fall in with an ally's line facing the same way close by, so the engineers build one barricade
          for (const o of this.units) {
            const l = o.line
            if (o === u || !l || !this.alive(o) || o.team !== u.team || l.dx * dx + l.dz * dz < 0.9) continue
            const ahead = (x - l.x) * l.dx + (z - l.z) * l.dz
            if (Math.abs(ahead) > 2.5) continue
            x -= ahead * l.dx
            z -= ahead * l.dz
            break
          }
          const [i, , k] = t.cellOf(x, 0, z)
          const floor = t.ground(Math.max(0, Math.min(t.nx - 1, i)), Math.max(0, Math.min(t.nz - 1, k)))
          u.line = { x, z, dx, dz, floor }
        }
        const w = u.line!
        // the line goes up in courses: every column first to the height that stops feet and shots, then to full
        // height, which stops sight too; within a course, the unfinished column nearest the engineer is next
        let cell: { x: number; z: number } | undefined
        for (const course of [RULES.blockCells, RULES.wallCells]) {
          let best = Infinity
          for (let n = -RULES.wallReach / t.cell; n <= RULES.wallReach / t.cell; n++) {
            const p = { x: w.x - w.dz * n * t.cell, z: w.z + w.dx * n * t.cell }
            const [i, , k] = t.cellOf(p.x, 0, p.z)
            if (i < 0 || k < 0 || i >= t.nx || k >= t.nz || t.top(i, k) - w.floor >= course) continue
            if (this.units.some((v) => this.alive(v) && this.dist(v, p) < STATS[v.kind].radius + t.cell)) continue
            const far = this.dist(u, p)
            if (far < best) {
              best = far
              cell = p
            }
          }
          if (cell) break
        }
        if (!cell) return
        const stand = { x: cell.x - w.dx * 0.9, z: cell.z - w.dz * 0.9 }
        if (this.dist(u, stand) > 0.5) return void this.travel(u, stand.x, stand.z)
        this.turnTo(u, Math.atan2(cell.x - u.x, cell.z - u.z), dt)
        if (a.t < RULES.fortifyTime) return
        a.t = 0
        this.build(cell.x, cell.z, w.floor)
        return
      }
    }
  }

  /** The gun goes off at a point, with a little wander. */
  private fire(u: Unit, at: { x: number; y: number; z: number }, target?: number) {
    const g = STATS[u.kind].gun!
    u.ammo = 0
    u.steady = 0
    u.shots++
    u.fired = 0
    const from = this.muzzle(u)
    const yaw = Math.atan2(at.x - from.x, at.z - from.z) + (this.rand() - 0.5) * 2 * g.spread
    const flat = Math.hypot(at.x - from.x, at.z - from.z)
    const pitch = Math.atan2(at.y - from.y, flat) + (this.rand() - 0.5) * g.spread
    this.shots.push({
      x: from.x, y: from.y, z: from.z, px: from.x, py: from.y, pz: from.z,
      dx: Math.sin(yaw) * Math.cos(pitch), dy: Math.sin(pitch), dz: Math.cos(yaw) * Math.cos(pitch),
      gun: g, owner: u.id, team: u.team, flown: 0, at: target, pierced: 0,
    })
  }

  /** Every shot flies on by a ray as long as its step, and lands on the first thing that ray meets, unless it can pierce it. */
  private fly(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i]
      let len = p.gun.speed * dt
      p.px = p.x
      p.py = p.y
      p.pz = p.z
      const owner = this.units[p.owner]
      let landed = false
      // a pierced wall cell stays in the physics until the step ends, so a ray can meet it again: it passes on
      for (let tries = 0; tries < 12 && len > 0; tries++) {
        const ray = new RAPIER.Ray({ x: p.x, y: p.y, z: p.z }, { x: p.dx, y: p.dy, z: p.dz })
        const hit = this.world.castRay(ray, len, true, undefined, undefined, owner.collider, undefined, (c) => {
          const o = this.owners.get(c.handle)
          return !o || this.alive(o)
        })
        if (!hit) break
        const at = { x: p.x + p.dx * hit.timeOfImpact, y: p.y + p.dy * hit.timeOfImpact, z: p.z + p.dz * hit.timeOfImpact }
        const o = this.owners.get(hit.collider.handle)
        // ground: a shell bores through built wall, a cell at a time, and goes on from the far side
        const past = o ? undefined : this.bore(p, at)
        if (past !== undefined) {
          const on = past + 0.05
          p.x += p.dx * on
          p.y += p.dy * on
          p.z += p.dz * on
          p.flown += on
          len -= on
          continue
        }
        if (!o) {
          const stop = this.stopAt(p, at)
          this.land(p, stop)
          landed = true
          break
        }
        this.land(p, at, o)
        landed = true
        break
      }
      if (landed) {
        this.shots.splice(i, 1)
        continue
      }
      len = Math.max(0, len)
      p.x += p.dx * len
      p.y += p.dy * len
      p.z += p.dz * len
      p.flown += len
      if (p.flown > p.gun.max * 1.5 || Math.abs(p.x) > FIELD.x + 2 || Math.abs(p.z) > FIELD.z + 2) this.shots.splice(i, 1)
    }
  }

  /**
   * Walks a shot on from where it met the ground, cell by cell. Built wall gives way, up to the cells the gun pierces;
   * an empty stretch past it, or no solid cell at all (one already pierced, not yet out of the physics), lets the shot
   * on: then the distance to the far side, else undefined, and the shot stops in the cell it reached.
   */
  private bore(p: Shot, at: { x: number; y: number; z: number }) {
    const t = this.terrain
    const most = p.gun.pierce ?? 0
    let entered = false
    let last = ""
    for (let d = 0.02; d <= t.cell * (most + 3); d += t.cell / 4) {
      const cell = t.cellOf(at.x + p.dx * d, at.y + p.dy * d, at.z + p.dz * d)
      if (cell.join() === last) continue
      const fill = t.get(...cell)
      if (fill === EMPTY) {
        if (entered) return d
        if (d > t.cell * 2.5) return d
        continue
      }
      entered = true
      if (fill !== FORT || p.pierced >= most) return undefined
      t.set(...cell, EMPTY)
      this.events.push({ kind: "blast", ...t.centerOf(...cell), big: false })
      p.pierced++
      last = cell.join()
    }
    return undefined
  }

  /** Where a stopped shot bursts: in the first solid cell past the point it met. */
  private stopAt(p: Shot, at: { x: number; y: number; z: number }) {
    const t = this.terrain
    for (let d = 0; d <= t.cell * 6; d += t.cell / 4) {
      const here = { x: at.x + p.dx * d, y: at.y + p.dy * d, z: at.z + p.dz * d }
      if (t.get(...t.cellOf(here.x, here.y, here.z)) !== EMPTY) return d ? here : at
    }
    return at
  }

  /** A shot's full damage to the unit it struck. */
  private strike(p: Shot, at: { x: number; y: number; z: number }, hit: Unit) {
    this.units[p.owner].hits++
    this.hurt(p, hit, p.gun.damage)
    this.events.push({ kind: "hit", ...at, unit: hit.id })
  }

  private hurt(p: Shot, o: Unit, amount: number) {
    if (!this.alive(o)) return
    const owner = this.units[p.owner]
    o.hp -= amount
    owner.dealt += amount
    if (o.hp <= 0) {
      this.events.push({ kind: "death", unit: o.id })
      this.log.push(`${this.time.toFixed(1)}s ${this.name(owner)} killed ${this.name(o)}${o.team === owner.team ? " (friendly fire)" : ""}`)
    }
  }

  private land(p: Shot, at: { x: number; y: number; z: number }, hit?: Unit) {
    if (hit) this.strike(p, at, hit)
    if (p.gun.splash) {
      for (const o of this.units) {
        if (o === hit) continue
        const c = this.chest(o)
        if (Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < p.gun.splash + STATS[o.kind].radius) this.hurt(p, o, RULES.splashDamage)
      }
      // a crater: ground and walls within reach are blasted away, all but the bedrock
      this.terrain.sphere(at.x, at.y, at.z, RULES.crater, (old, j) => (j === 0 ? old : EMPTY))
      this.events.push({ kind: "blast", ...at, big: true })
    } else if (!hit) this.events.push({ kind: "blast", ...at, big: false })
  }

  name(u: Unit) {
    return `${u.team === 0 ? "blue" : "red"} ${u.kind}#${u.id}`
  }

  side(team: 0 | 1) {
    const all = this.units.filter((u) => u.team === team)
    const start = all.reduce((s, u) => s + STATS[u.kind].hp, 0)
    return all.reduce((s, u) => s + Math.max(0, u.hp), 0) / start
  }

  /** One step of the match: decide (four times a second), act, move, fly, and rebuild what the blasts and builders changed. */
  step() {
    if (this.over) return
    this.events = []
    this.sightCache.clear()
    this.mended.clear()
    this.fireCache.clear()
    if (this.decideIn <= 0) {
      for (const u of this.units) if (this.alive(u)) this.decide(u)
      this.decideIn = RULES.decideEvery
    }
    for (const u of this.units) {
      if (!this.alive(u)) continue
      const was = { shots: u.shots, healed: u.healed, events: this.events.length }
      this.act(u, STEP)
      if (u.shots > was.shots || u.healed > was.healed || this.events.slice(was.events).some((e) => e.kind === "build" || e.kind === "shout")) this.progress(u)
    }
    this.move(STEP)
    this.canary()
    this.world.step()
    for (const u of this.units) {
      // anything that somehow falls out of the world is lost
      if (this.alive(u) && u.y < FIELD.bottom - 4) {
        u.hp = 0
        this.events.push({ kind: "death", unit: u.id })
        this.log.push(`${this.time.toFixed(1)}s ${this.name(u)} fell out of the world`)
      }
      // the dead are out of the way
      if (!this.alive(u) && u.collider.isEnabled()) u.collider.setEnabled(false)
    }
    this.fly(STEP)
    if (this.terrain.dirty.size) this.rebuildGround()
    this.time += STEP
    this.decideIn -= STEP
    // the hill: a side alone on it holds it for this step
    const there = [0, 1].map((t) => this.units.some((u) => u.team === t && this.onHill(u)))
    this.contested = there[0] && there[1]
    this.holder = there[0] !== there[1] ? (there[0] ? 0 : 1) : undefined
    if (this.holder !== undefined) this.hold[this.holder] += STEP
    const up = [0, 1].map((t) => this.units.some((u) => u.team === t && this.alive(u)))
    const hillWinner = RULES.hillWin ? ([0, 1] as const).find((t) => this.hold[t] >= RULES.hillWin) : undefined
    if (!up[0] || !up[1] || hillWinner !== undefined || this.time >= LIMIT) {
      const left: [number, number] = [this.side(0), this.side(1)]
      const winner =
        hillWinner ?? (left[0] === 0 && left[1] > 0 ? 1 : left[1] === 0 && left[0] > 0 ? 0 : Math.abs(left[0] - left[1]) < 0.05 ? "draw" : left[0] > left[1] ? 0 : 1)
      const by = hillWinner !== undefined ? "hill" : !up[0] || !up[1] ? "rout" : "time"
      this.over = { winner, by, hold: [...this.hold] as [number, number], time: this.time, left, units: this.units, log: this.log, stuck: this.stuck }
    }
  }

  /** Units flagged as stuck this match, each once until it gets going again. */
  stuck: Stuck[] = []

  private progress(u: Unit) {
    u.still = { x: u.x, z: u.z, t: this.time, flagged: false, tried: 0 }
  }

  /** Flag a unit that wants to do something but has got nothing done for a while: a pathing or rule bug to look at. */
  private canary() {
    for (const u of this.units) {
      if (!this.alive(u) || u.kind === "turret") continue
      // standing still on purpose is no fault, and nor is standing once a move has got where it was going; a unit
      // whose action should get something done (fire, mend, build) and does nothing is
      const working = ["shoot", "breach", "heal", "repair", "build turret"].includes(u.act?.action.verb ?? "")
      if (!u.act || u.act.action.verb === "hold" || (!working && u.still.tried < this.time - u.still.t - 1)) {
        this.progress(u)
        continue
      }
      if (Math.hypot(u.x - u.still.x, u.z - u.still.z) > RULES.stuckMove) {
        this.progress(u)
        continue
      }
      if (u.still.flagged || this.time - u.still.t < RULES.stuckAfter) continue
      u.still.flagged = true
      const line = Number(u.act.key.split(":")[0]) || undefined
      const why = u.still.tried > RULES.stuckAfter * 0.75 ? "blocked" : "idle"
      this.stuck.push({ unit: u.id, team: u.team, kind: u.kind, program: u.program, why, verb: u.act.action.verb, line, x: u.x, z: u.z, since: u.still.t, at: this.time })
      this.log.push(`${this.time.toFixed(1)}s ${this.name(u)} ${why} at (${u.x.toFixed(1)}, ${u.z.toFixed(1)}) on "${u.act.action.verb}" since ${u.still.t.toFixed(1)}s`)
    }
  }

  run(): Result {
    while (!this.over) this.step()
    return this.over
  }

  free() {
    this.world.free()
  }
}

export { CHUNK, EARTH, EMPTY, FORT }
