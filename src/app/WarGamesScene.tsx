"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { parse, type Army } from "@/game/lang"
import { FORT, HILL_AT, Match, RULES, STATS, STEP, loadPhysics, type Result, type Unit } from "@/game/sim"

/** Lines the scene renders at, before the CRT pass scales it up. */
const LINES = 320

const BLUE = 0x3f5f8f
const RED = 0x8f3f36
const SKY = 0x9fb2bf

/** Every mesh's vertices land on the low-res pixel grid, so edges wobble as the camera moves. */
const snap = { value: new THREE.Vector2(427, LINES) }

function ps1<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.snapRes = snap
    shader.vertexShader = "uniform vec2 snapRes;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 snapped = gl_Position;
      snapped.xy = floor(snapped.xy / snapped.w * snapRes * 0.5 + 0.5) / (snapRes * 0.5) * snapped.w;
      gl_Position = snapped;`,
    )
  }
  return m
}

const flat = (color: THREE.ColorRepresentation) => ps1(new THREE.MeshLambertMaterial({ color, flatShading: true }))

function mesh(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, flat(color))
  m.position.set(x, y, z)
  return m
}

const box = (w: number, h: number, d: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0) =>
  mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z)

/** The scene's own CRT: 252 colors (6x7x6) with ordered dither, then glass curve, scanlines, mask and vignette. */
const CRT = {
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D src;
    uniform vec2 srcRes;
    uniform float time;
    varying vec2 vUv;
    const float bayer[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
    vec2 curve(vec2 uv) {
      uv = uv * 2.0 - 1.0;
      vec2 off = abs(uv.yx) / vec2(5.5, 4.5);
      uv += uv * off * off;
      return uv * 0.5 + 0.5;
    }
    vec3 pick(vec2 uv) { return texture2D(src, (floor(uv * srcRes) + 0.5) / srcRes).rgb; }
    void main() {
      vec2 uv = curve(vUv);
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      float fringe = 0.35 / srcRes.x;
      vec3 c = vec3(pick(uv + vec2(fringe, 0.0)).r, pick(uv).g, pick(uv - vec2(fringe, 0.0)).b);
      // the scene is drawn in linear light; the palette and the eye want sRGB
      c = pow(c, vec3(1.0 / 2.2));
      vec2 px = floor(uv * srcRes);
      int i = int(mod(px.x, 4.0)) + int(mod(px.y, 4.0)) * 4;
      // softened ordered dither over a 6x7x6 palette, 252 colors
      float d = 0.5 + ((bayer[i] + 0.5) / 16.0 - 0.5) * 0.45;
      vec3 levels = vec3(5.0, 6.0, 5.0);
      c = clamp(floor(c * levels + d) / levels, 0.0, 1.0);
      float row = sin(fract(uv.y * srcRes.y) * 3.14159);
      c *= mix(0.84, 1.0, row);
      vec3 mask = vec3(0.95);
      int m = int(mod(gl_FragCoord.x, 3.0));
      if (m == 0) mask.r = 1.05; else if (m == 1) mask.g = 1.05; else mask.b = 1.05;
      c *= mask * 1.12;
      c *= pow(16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.2);
      c *= 0.97 + 0.03 * sin(time * 50.0);
      c += 0.025 * smoothstep(0.0, 0.08, 0.08 - abs(fract(uv.y - time * 0.12) - 0.5));
      gl_FragColor = vec4(c, 1.0);
    }`,
}

function pine(x: number, z: number, y: number) {
  const g = new THREE.Group()
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 5), 0x5a4030, 0, 0.5, 0))
  g.add(mesh(new THREE.ConeGeometry(1.1, 1.8, 6), 0x2f4f2a, 0, 1.6, 0))
  g.add(mesh(new THREE.ConeGeometry(0.8, 1.5, 6), 0x365a2f, 0, 2.5, 0))
  g.position.set(x, y, z)
  g.scale.setScalar(0.9 + Math.random() * 0.6)
  g.rotation.y = Math.random() * Math.PI
  return g
}

/**
 * A soldier: boots, fatigues, a vest in the team's color, and what the job
 * gives them, on a rig with hips, shoulders and a neck that the scene poses.
 */
function soldier(team: number, job: "marine" | "engineer" | "tech") {
  const g = new THREE.Group()
  const body = new THREE.Group()
  g.add(body)
  // a limb hangs from its joint, so turning the joint swings the limb
  const limb = (w: number, h: number, d: number, color: number, x: number, y: number) => {
    const joint = new THREE.Group()
    joint.position.set(x, y, 0)
    joint.add(box(w, h, d, color, 0, -h / 2, 0))
    body.add(joint)
    return joint
  }
  const legL = limb(0.18, 0.55, 0.2, 0x3d3a2e, -0.11, 0.55)
  const legR = limb(0.18, 0.55, 0.2, 0x3d3a2e, 0.11, 0.55)
  body.add(box(0.5, 0.55, 0.3, team, 0, 0.83, 0))
  body.add(box(0.4, 0.42, 0.16, 0x4a4636, 0, 0.85, -0.22))
  const armL = limb(0.14, 0.48, 0.14, team, -0.33, 1.06)
  const armR = limb(0.14, 0.48, 0.14, team, 0.33, 1.06)
  const head = new THREE.Group()
  head.position.y = 1.25
  head.add(box(0.26, 0.28, 0.26, 0xc49a74))
  body.add(head)
  if (job === "engineer") {
    head.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 6), 0xd9a520, 0, 0.18, 0))
    body.add(box(0.3, 0.2, 0.16, 0xb03a2e, 0.42, 0.45, 0.1))
    armR.add(box(0.05, 0.05, 0.32, 0x5a4030, 0, -0.5, 0.1), box(0.18, 0.1, 0.1, 0x55554c, 0, -0.5, 0.28))
  } else {
    head.add(mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 6), team, 0, 0.17, 0))
  }
  let weapon: THREE.Group | undefined
  if (job === "marine") {
    weapon = new THREE.Group()
    weapon.position.set(0.18, 0.95, 0.12)
    weapon.add(box(0.08, 0.09, 0.75, 0x2a2a2a, 0, 0, 0.3))
    body.add(weapon)
    g.userData.tip = { at: weapon, point: new THREE.Vector3(0, 0, 0.68) }
  }
  let light: THREE.Mesh | undefined
  if (job === "tech") {
    body.add(box(0.3, 0.3, 0.02, 0xeeeeee, 0, 0.88, -0.31))
    body.add(box(0.2, 0.06, 0.03, 0xc0262b, 0, 0.88, -0.32), box(0.06, 0.2, 0.03, 0xc0262b, 0, 0.88, -0.32))
    body.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 3), 0x222222, 0.15, 1.45, -0.25))
    light = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xff3030 }))
    light.position.set(0.15, 1.9, -0.25)
    body.add(light)
  }
  Object.assign(g.userData, { body, legL, legR, armL, armR, head, weapon, light })
  return g
}

/**
 * A scarab: a tank. Tracks on road wheels, a sloped hull, and a turret whose
 * long gun kicks back when it fires. Its front is +z.
 */
function scarab(team: number) {
  const g = new THREE.Group()
  const body = new THREE.Group()
  g.add(body)
  const wheels: THREE.Mesh[] = []
  for (const side of [-1, 1]) {
    body.add(box(0.42, 0.42, 2.7, 0x2b2b27, side * 0.95, 0.27, 0))
    for (let i = 0; i < 5; i++) {
      const wheel = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 6), 0x55554c, side * 1.18, 0.24, -1.0 + i * 0.5)
      wheel.rotation.z = Math.PI / 2
      body.add(wheel)
      wheels.push(wheel)
    }
  }
  body.add(box(1.55, 0.45, 2.3, team, 0, 0.66, -0.1))
  const glacis = box(1.55, 0.36, 0.6, team, 0, 0.6, 1.15)
  glacis.rotation.x = 0.55
  body.add(glacis)
  body.add(box(1.7, 0.08, 2.6, 0x4a3a30, 0, 0.9, 0))

  const turret = new THREE.Group()
  turret.position.set(0, 1.12, -0.2)
  turret.add(mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.38, 6), team))
  turret.add(box(0.36, 0.3, 0.3, 0x55554c, 0, 0, 0.62))
  turret.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 6), 0x2b2b27, -0.25, 0.25, -0.15))
  const barrel = new THREE.Group()
  const tube = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.9, 6), 0x2b2b27, 0, 0.02, 1.6)
  tube.rotation.x = Math.PI / 2
  barrel.add(tube, mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 6).rotateX(Math.PI / 2), 0x2b2b27, 0, 0.02, 2.5))
  turret.add(barrel)
  body.add(turret)

  let kick = 0
  g.userData = {
    turret,
    big: true,
    tip: { at: barrel, point: new THREE.Vector3(0, 0.02, 2.62) },
    fire() {
      kick = 1
    },
    /** Idle rumble, the wheels turned by how far it drove, and the gun's kick settling. */
    rumble(t: number, dt: number, drove: number) {
      body.position.y = Math.sin(t * (drove ? 31 : 23)) * (drove ? 0.014 : 0.008)
      for (const w of wheels) w.rotateY(drove / 0.19)
      kick = Math.max(0, kick - dt * 3)
      barrel.position.z = -0.3 * kick
      body.rotation.x = -0.03 * kick
    },
  }
  return g
}


/** A turret: a gun on a short post, in the team's color, that turns as a whole to its target. */
function sentry(team: number) {
  const g = new THREE.Group()
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.25, 6), 0x55554c, 0, 0.12, 0))
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 5), 0x333333, 0, 0.5, 0))
  g.add(box(0.5, 0.32, 0.55, team, 0, 0.92, 0))
  g.add(box(0.08, 0.08, 0.7, 0x222222, 0, 0.95, 0.55))
  return g
}

/** A reload bar that floats above a unit and always faces the camera: a dark track, and a fill that grows to full before the shot. */
function meter() {
  const g = new THREE.Group()
  const track = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.14), new THREE.MeshBasicMaterial({ color: 0x111111, depthTest: false }))
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.08), new THREE.MeshBasicMaterial({ color: 0xf2f2e8, depthTest: false }))
  fill.geometry.translate(0.41, 0, 0)
  fill.position.set(-0.41, 0, 0.001)
  track.renderOrder = 10
  fill.renderOrder = 11
  g.add(track, fill)
  g.userData.fill = fill
  return g
}

/** A flat dark hexagon under a unit, in place of a real shadow. */
const blob = (r: number) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }))
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.02
  return m
}
/** The archetypes the screen plays, two at a time, round and round. */
const PLATOONS = ["hive", "artillery", "kite", "rush", "armor", "fortress"]

/** Each face of the ground, colored by what it's made of and how it faces: concrete walls, grass tops, dirt banks, rock up high. */
function shade(nx: number, ny: number, nz: number, x: number, y: number, z: number, fill: number, out: THREE.Color) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  const r = n - Math.floor(n)
  if (fill === FORT) out.set(0x8a8a82)
  else if (ny < 0.6) out.set(y > 2 ? 0x7d7468 : 0x7a6447)
  else if (y > 2) out.set(0x7d7468)
  else if (y < -0.1) out.set(0x6a5640)
  else out.set(0x5f7d3b)
  return out.offsetHSL(0, 0, (r - 0.5) * 0.06)
}

interface Look {
  o: THREE.Group
  bar: THREE.Group
  health: THREE.Group
  label: HTMLDivElement
  shadow: THREE.Mesh
  /** where the engine had it a step ago and now, for smooth drawing between steps */
  was: { x: number; y: number; z: number; yaw: number }
  now: { x: number; y: number; z: number; yaw: number }
  phase: number
  shouted: number
  fell: number
}

/** Words for what a unit is doing, over its head. */
function say(m: Match, u: Unit) {
  const a = u.act
  if (!a) return "wait"
  const v = a.action.verb
  if (v === "shout") return `shout "${a.action.topic}"`
  const o = a.target !== undefined && a.target !== u.id ? m.units[a.target] : undefined
  return o ? `${v} ${o.kind}` : v
}

/**
 * War Games on a CRT, live: two platoons fight on the real engine, a step at
 * a time, and every crater, wall, shot and fall on screen is the engine's own.
 * When one side is down, the next pair of platoons takes the field.
 */
export interface Fight {
  mine: Army
  foe: Army
  seed: number
}

export interface SceneProps {
  /** a match to play, the player's platoon as blue; without one, the screen plays archetypes against each other */
  fight?: Fight
  /** how many times real time the match runs */
  speed?: number
  paused?: boolean
  /** called once when a fight ends */
  onOver?: (result: Result) => void
}

export default function WarGamesScene({ fight, speed = 1, paused = false, onOver }: SceneProps) {
  const host = useRef<HTMLDivElement>(null)
  // what the parent asks for, read by the render loop each frame
  const asked = useRef({ fight, speed, paused, onOver })
  asked.current = { fight, speed, paused, onOver }
  const start = useRef<(f?: Fight) => void>(() => {})

  useEffect(() => start.current(fight), [fight])

  useEffect(() => {
    const el = host.current!
    let alive = true
    const renderer = new THREE.WebGLRenderer({ antialias: false })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.appendChild(renderer.domElement)
    const board = document.createElement("div")
    board.className = "war-games-board"
    el.appendChild(board)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(SKY)
    scene.fog = new THREE.Fog(SKY, 30, 70)
    scene.add(new THREE.HemisphereLight(0xc8d6e8, 0x6a5a40, 1.5))
    const sun = new THREE.DirectionalLight(0xffe2b0, 3)
    sun.position.set(-10, 18, 8)
    scene.add(sun)

    // beyond the field: open grass and pines, only scenery
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), ps1(new THREE.MeshLambertMaterial({ color: 0x5a7838 })))
    lawn.rotation.x = -Math.PI / 2
    lawn.position.y = -0.05
    scene.add(lawn)
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + Math.sin(i * 7.1) * 0.1
      const r = 30 + (Math.sin(i * 3.7) * 0.5 + 0.5) * 18
      scene.add(pine(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.75, 0))
    }

    const groundMaterial = ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    const chunks = new Map<string, { mesh: THREE.Mesh; from: unknown }>()
    const field = new THREE.Group()
    scene.add(field)
    // the hill's edge, drawn on the plateau in the color of whoever holds it
    const hill = new THREE.Mesh(
      new THREE.RingGeometry(RULES.hillRadius - 0.18, RULES.hillRadius, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    )
    hill.rotation.x = -Math.PI / 2
    hill.position.set(HILL_AT.x, 0.53, HILL_AT.z)
    hill.visible = RULES.hillWin > 0
    scene.add(hill)
    const fx: { o: THREE.Mesh; life: number; age: number; tick: (k: number) => void }[] = []
    const add = (o: THREE.Mesh, life: number, tick: (k: number) => void = () => {}) => {
      scene.add(o)
      fx.push({ o, life, age: 0, tick })
    }
    const puff = (at: { x: number; y: number; z: number }, color: number, size = 0.16, life = 0.35) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size), new THREE.MeshBasicMaterial({ color, transparent: true }))
      m.position.set(at.x, at.y, at.z)
      add(m, life, (k) => {
        m.scale.setScalar(1 + k * 2)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
    const ring = (at: { x: number; y: number; z: number }, color: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 16), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide }))
      m.rotation.x = -Math.PI / 2
      m.position.set(at.x, at.y + 0.06, at.z)
      add(m, 2.4, (k) => {
        m.scale.setScalar(0.3 + k * 8)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }

    let match: Match | undefined
    let looks: Look[] = []
    const streaks = new Map<object, THREE.Mesh>()
    let names: [string, string] = ["", ""]
    let endedAt = 0
    let shake = 0

    /** Swap in the chunks of ground the engine has remarched since the last frame. */
    const syncGround = () => {
      const c = new THREE.Color()
      for (const [key, m] of match!.meshes) {
        const had = chunks.get(key)
        if (had?.from === m) continue
        if (had) {
          field.remove(had.mesh)
          had.mesh.geometry.dispose()
        }
        const p = m.positions
        const colors = new Float32Array(p.length)
        for (let t = 0; t < p.length; t += 9) {
          const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2]
          const vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2]
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
          const len = Math.hypot(nx, ny, nz) || 1
          nx /= len
          ny /= len
          nz /= len
          shade(nx, ny, nz, (p[t] + p[t + 3] + p[t + 6]) / 3, (p[t + 1] + p[t + 4] + p[t + 7]) / 3, (p[t + 2] + p[t + 5] + p[t + 8]) / 3, m.fills[t / 9], c)
          for (let v = 0; v < 3; v++) c.toArray(colors, t + v * 3)
        }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute("position", new THREE.BufferAttribute(p, 3))
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
        geo.computeVertexNormals()
        const mesh = new THREE.Mesh(geo, groundMaterial)
        field.add(mesh)
        chunks.set(key, { mesh, from: m })
      }
    }

    const clear = () => {
      for (const l of looks) {
        scene.remove(l.o, l.bar, l.health, l.shadow)
        l.label.remove()
      }
      for (const { mesh } of chunks.values()) {
        field.remove(mesh)
        mesh.geometry.dispose()
      }
      chunks.clear()
      for (const s of streaks.values()) scene.remove(s)
      streaks.clear()
      looks = []
      match?.free()
    }

    /** A unit's model, its health and reload bars, its shadow and the words over its head. */
    const dress = (u: Unit): Look => {
      const color = u.team === 0 ? BLUE : RED
      const o = u.kind === "tank" ? scarab(color) : u.kind === "turret" ? sentry(color) : soldier(color, u.kind as "marine" | "engineer" | "tech")
      o.position.set(u.x, u.y, u.z)
      o.rotation.y = u.yaw
      scene.add(o)
      const bar = meter()
      const health = meter()
      scene.add(bar, health)
      const shadow = blob(u.kind === "tank" ? 1.5 : 0.45)
      scene.add(shadow)
      const label = document.createElement("div")
      label.className = "unit-label"
      el.appendChild(label)
      const at = { x: u.x, y: u.y, z: u.z, yaw: u.yaw }
      return { o, bar, health, label, shadow, was: { ...at }, now: { ...at }, phase: 0, shouted: -9, fell: 0 }
    }

    /** Put two platoons on the field and dress each unit in its model, bars and words. */
    const begin = (a: Army, b: Army, seed: number) => {
      clear()
      match = new Match(a, b, seed)
      names = [a.name, b.name]
      endedAt = 0
      looks = match.units.map(dress)
      syncGround()
    }

    /** One engine step, and everything it did turned into something to see. */
    const advance = () => {
      const m = match!
      for (const l of looks) l.was = { ...l.now }
      m.step()
      // an engineer's turret joins the field part way through
      while (looks.length < m.units.length) looks.push(dress(m.units[looks.length]))
      for (let i = 0; i < looks.length; i++) {
        const u = m.units[i]
        looks[i].now = { x: u.x, y: u.y, z: u.z, yaw: u.yaw }
      }
      for (const e of m.events) {
        if (e.kind === "blast") {
          puff(e, e.big ? 0xff7a20 : 0x9a8a70, e.big ? 0.5 : 0.12, e.big ? 0.6 : 0.3)
          if (e.big) shake = 0.3
        } else if (e.kind === "hit") puff(e, 0xff6040, 0.14, 0.3)
        else if (e.kind === "build") puff(e, 0x9fe0ff, 0.12, 0.4)
        else if (e.kind === "shout") {
          const u = m.units[e.unit]
          looks[e.unit].shouted = m.time
          ring(u, u.team === 0 ? 0x9fe0ff : 0xffb0a0)
        } else if (e.kind === "death") puff(m.chest(m.units[e.unit]), 0x333333, 0.4, 0.8)
      }
      if (m.over && !endedAt) endedAt = performance.now()
    }

    /** Pose a soldier for what it's doing: walk, raise and kick the rifle, hammer, reach out, call out, look around. */
    const pose = (u: Unit, l: Look, moving: boolean, dt: number, t: number) => {
      const r = l.o.userData
      const v = u.act?.action.verb
      const ease = Math.min(1, dt * 10)
      const to = (o: { [k: string]: number }, key: string, value: number) => (o[key] += (value - o[key]) * ease)
      if (moving) l.phase += dt * 9
      const swing = moving ? Math.sin(l.phase) * 0.6 : 0
      to(r.legL.rotation, "x", swing)
      to(r.legR.rotation, "x", -swing)
      let armL = -swing * 0.8
      let armR = swing * 0.8
      let spreadL = 0
      let spreadR = 0
      let lean = 0
      let look = 0
      if (!v || v === "hold") look = Math.sin(t * 0.9 + u.id) * 0.7
      if (r.weapon) {
        const up = v === "shoot" || v === "strafe" || v === "keep range from" || u.fired < 0.4
        // to aim, the rifle comes in to the middle of the chest: the right hand on its grip, the left under its barrel
        if (up) {
          armR = -0.83
          spreadR = -0.74
          armL = -1.18
          spreadL = 0.66
        }
        to(r.weapon.rotation, "x", up ? 0 : 0.7)
        to(r.weapon.position, "x", up ? 0.02 : 0.18)
        to(r.weapon.position, "y", up ? 0.93 : 0.95)
        const kick = Math.max(0, 1 - u.fired * 5)
        r.weapon.position.z = 0.12 - kick * 0.14
        r.weapon.rotation.x -= kick * 0.3
      }
      const building = (v === "fortify between me and" || v === "wall off" || v === "repair") && !moving
      if (building) {
        armR = -1.7 + Math.sin(t * 10) * 0.75
        armL = -0.4
        lean = 0.18
      }
      if (v === "heal" && !moving) {
        armL = armR = -1.25 + Math.sin(t * 3) * 0.08
        lean = 0.12
      }
      const shouting = match!.time - l.shouted < 1.2
      if (shouting) {
        armL = armR = -2.75 + Math.sin(t * 7) * 0.15
        spreadL = 0.35
        spreadR = -0.35
      }
      to(r.armL.rotation, "x", armL)
      to(r.armR.rotation, "x", armR)
      to(r.armL.rotation, "z", spreadL)
      to(r.armR.rotation, "z", spreadR)
      to(r.body.rotation, "x", lean)
      to(r.head.rotation, "y", look)
      r.body.position.y = moving ? Math.abs(Math.sin(l.phase)) * 0.05 : Math.sin(t * 2 + u.id) * 0.012
      if (r.light) r.light.scale.setScalar(shouting ? 1.6 + Math.sin(t * 14) * 0.5 : 1 + Math.sin(t * 2) * 0.1)
    }

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160)
    // the camera circles the field slowly until someone takes it: drag to turn, right-drag to move, scroll to zoom
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const home = () => {
      camera.position.set(Math.cos(0.9) * 30, 19, Math.sin(0.9) * 30)
      controls.target.set(0, 0.5, 0)
      controls.autoRotate = !still
    }
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 8
    controls.maxDistance = 60
    // never under the ground
    controls.maxPolarAngle = 1.4
    controls.autoRotateSpeed = 0.4
    controls.addEventListener("start", () => (controls.autoRotate = false))
    // a double-click puts it back to circling
    renderer.domElement.addEventListener("dblclick", home)
    home()
    const hint = document.createElement("div")
    hint.className = "war-games-hint"
    hint.textContent = "drag to turn · right-drag to move · scroll to zoom · double-click to reset"
    el.appendChild(hint)
    const target = new THREE.WebGLRenderTarget(320, LINES, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    const crt = new THREE.ShaderMaterial({
      uniforms: { src: { value: target.texture }, srcRes: { value: new THREE.Vector2(320, LINES) }, time: { value: 0 } },
      ...CRT,
    })
    const screenScene = new THREE.Scene()
    screenScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), crt))
    const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    const size = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const cols = Math.round((LINES * w) / h)
      target.setSize(cols, LINES)
      crt.uniforms.srcRes.value.set(cols, LINES)
      snap.value.set(cols, LINES)
    }
    size()
    const observer = new ResizeObserver(size)
    observer.observe(el)

    /** Where a point in the world shows on the curved glass, as a fraction of the screen. */
    const screenPoint = new THREE.Vector3()
    const onGlass = (x: number, y: number, z: number) => {
      screenPoint.set(x, y, z).project(camera)
      const src = new THREE.Vector2((screenPoint.x + 1) / 2, (screenPoint.y + 1) / 2)
      // the CRT pass bends the picture; walk back through its curve to find where this lands
      const out = src.clone()
      for (let i = 0; i < 4; i++) {
        const u = out.clone().multiplyScalar(2).subScalar(1)
        const off = new THREE.Vector2(Math.abs(u.y) / 5.5, Math.abs(u.x) / 4.5)
        const curved = u.clone().add(u.clone().multiply(off).multiply(off)).multiplyScalar(0.5).addScalar(0.5)
        out.sub(curved.sub(src))
      }
      return { x: out.x, y: 1 - out.y, behind: screenPoint.z > 1 }
    }

    // the platoons, then the physics, then the first match
    let armies: Army[] = []
    let round = 0
    let playing: Fight | undefined
    let reported = false
    const nextMatch = () => {
      if (!armies.length) return
      const pair = [armies[round % armies.length], armies[(round + 1 + Math.floor(round / armies.length)) % armies.length]]
      const [a, b] = round % 2 ? [pair[1], pair[0]] : pair
      begin(a, b, 7 + round)
      round++
    }
    let loaded = false
    // a fight the player asked for, or back to watching when there's none
    start.current = (f?: Fight) => {
      playing = f
      reported = false
      if (!loaded) return
      if (f) begin(f.mine, f.foe, f.seed)
      else nextMatch()
    }
    Promise.all([loadPhysics(), ...PLATOONS.map((n) => fetch(`/war/${n}.war`).then((r) => r.text()))]).then(([, ...texts]) => {
      if (!alive) return
      armies = (texts as string[]).map(parse)
      loaded = true
      start.current(asked.current.fight)
    })

    let acc = 0
    /** this frame's shake, taken back off before the controls read where the camera is */
    const shook = new THREE.Vector3()
    let last = performance.now()
    let frame = 0
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const t = now / 1000

      camera.position.sub(shook)
      shook.set(0, 0, 0)
      // keep what it looks at over the field
      controls.target.x = Math.max(-24, Math.min(24, controls.target.x))
      controls.target.z = Math.max(-14, Math.min(14, controls.target.z))
      controls.target.y = Math.max(0, Math.min(3, controls.target.y))
      controls.update(dt)
      if (shake > 0) {
        shake -= dt
        shook.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)
        camera.position.add(shook)
      }
      camera.updateMatrixWorld()

      const m = match
      if (m) {
        const { speed, paused, onOver } = asked.current
        if (!m.over) {
          if (!paused) acc += dt * speed
          // never fall more than a few frames' work behind
          for (let n = 0; acc >= STEP && !m.over && n < 16 * speed; n++) {
            advance()
            acc -= STEP
          }
          acc = Math.min(acc, STEP)
        } else if (playing) {
          if (!reported) {
            reported = true
            onOver?.(m.over)
          }
        } else if (performance.now() - endedAt > 6000) nextMatch()
        syncGround()
        const k = Math.min(acc / STEP, 1)
        m.units.forEach((u, i) => {
          const l = looks[i]
          const x = l.was.x + (l.now.x - l.was.x) * k
          const y = l.was.y + (l.now.y - l.was.y) * k
          const z = l.was.z + (l.now.z - l.was.z) * k
          const yaw = l.was.yaw + Math.atan2(Math.sin(l.now.yaw - l.was.yaw), Math.cos(l.now.yaw - l.was.yaw)) * k
          l.o.position.set(x, y, z)
          l.o.rotation.y = yaw
          l.shadow.position.set(x, y + 0.03, z)
          const moving = Math.hypot(l.now.x - l.was.x, l.now.z - l.was.z) > 0.002
          const up = u.hp > 0
          if (!up) {
            // the fallen topple and lie where they fell
            l.fell = Math.min(1, l.fell + dt * 2)
            const r = l.o.userData
            if (r.body && u.kind !== "tank") r.body.rotation.x = (Math.PI / 2) * l.fell
            else l.o.rotation.z = 0.2 * l.fell
          } else if (u.kind === "tank") {
            l.o.userData.turret.rotation.y = u.turret
            if (u.fired < 0.05) l.o.userData.fire()
            l.o.userData.rumble(t, dt, moving ? STATS.tank.speed * dt : 0)
          } else if (u.kind !== "turret") pose(u, l, moving, dt, t)

          const s = STATS[u.kind]
          const top = u.kind === "tank" ? 2.4 : u.kind === "turret" ? 1.6 : 2
          l.health.visible = l.bar.visible = up
          l.label.style.display = up ? "" : "none"
          if (!up) return
          const life = u.hp / s.hp
          const hf = l.health.userData.fill as THREE.Mesh
          hf.scale.x = Math.max(life, 0.001)
          ;(hf.material as THREE.MeshBasicMaterial).color.set(life > 0.6 ? 0x6ae04a : life > 0.3 ? 0xf0c040 : 0xff4a3a)
          l.health.position.set(x, y + top + 0.2, z)
          l.health.quaternion.copy(camera.quaternion)
          l.bar.visible = !!s.gun
          if (s.gun) {
            const bf = l.bar.userData.fill as THREE.Mesh
            bf.scale.x = Math.max(u.ammo, 0.001)
            ;(bf.material as THREE.MeshBasicMaterial).color.set(u.ammo >= 1 ? 0xff5a3a : 0xf2f2e8)
            l.bar.position.set(x, y + top, z)
            l.bar.quaternion.copy(camera.quaternion)
          }
          const at = onGlass(x, y + top + 0.55, z)
          // the canary's flag: a unit that's got nothing done for a while says so
          l.label.textContent = u.still.flagged ? `${say(m, u)} · stuck` : say(m, u)
          l.label.classList.toggle("is-stuck", u.still.flagged)
          l.label.style.display = at.behind ? "none" : ""
          l.label.style.left = `${at.x * 100}%`
          l.label.style.top = `${at.y * 100}%`
        })

        // shots in flight: a streak for a bullet, a ball for a shell, drawn between steps
        const live = new Set<object>(m.shots)
        for (const [shot, mesh] of streaks) if (!live.has(shot)) (scene.remove(mesh), streaks.delete(shot))
        for (const p of m.shots) {
          let mesh = streaks.get(p)
          if (!mesh) {
            mesh = p.gun.splash
              ? new THREE.Mesh(new THREE.IcosahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xffb040 }))
              : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: p.team === 0 ? 0xa8e0ff : 0xffe08a }))
            scene.add(mesh)
            streaks.set(p, mesh)
            puff({ x: p.px, y: p.py, z: p.pz }, 0xfff0a0, p.gun.splash ? 0.35 : 0.12, 0.1)
          }
          mesh.position.set(p.px + (p.x - p.px) * k, p.py + (p.y - p.py) * k, p.pz + (p.z - p.pz) * k)
          mesh.lookAt(mesh.position.x + p.dx, mesh.position.y + p.dy, mesh.position.z + p.dz)
        }

        const clock = `${Math.floor(m.time / 60)}:${String(Math.floor(m.time % 60)).padStart(2, "0")}`
        const verdict = m.over
          ? m.over.winner === "draw"
            ? "draw"
            : `${names[m.over.winner]} ${m.over.by === "hill" ? "takes the hill" : "wins"}`
          : clock
        const held = RULES.hillWin
          ? ` · hill <span class="blue">${Math.floor(m.hold[0])}</span>–<span class="red">${Math.floor(m.hold[1])}</span> of ${RULES.hillWin}`
          : ""
        // in a fight the player's platoon is always blue
        board.innerHTML = `<span class="blue">${names[0]}${playing ? " (you)" : ""}</span> vs <span class="red">${names[1]}</span> on ${m.map} · ${verdict}${held}`
        // the ring takes the holder's color, and flickers while both sides are on it
        const ring = hill.material as THREE.MeshBasicMaterial
        if (m.contested) ring.color.set(Math.sin(t * 12) > 0 ? 0xffe080 : 0xffffff)
        else ring.color.set(m.holder === 0 ? 0x7fb0ff : m.holder === 1 ? 0xff9080 : 0xffffff)
        ring.opacity = m.holder !== undefined || m.contested ? 0.85 : 0.45
      }

      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]
        f.age += dt
        f.tick(Math.min(f.age / f.life, 1))
        if (f.age >= f.life) {
          scene.remove(f.o)
          f.o.geometry.dispose()
          ;(f.o.material as THREE.Material).dispose()
          fx.splice(i, 1)
        }
      }

      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      crt.uniforms.time.value = t
      renderer.render(screenScene, flatCam)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      alive = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      renderer.domElement.removeEventListener("dblclick", home)
      hint.remove()
      clear()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        }
      })
      target.dispose()
      crt.dispose()
      renderer.dispose()
      board.remove()
      el.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={host} className="war-games-scene" />
}
