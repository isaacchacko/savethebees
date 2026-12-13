"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import { EARTH, EMPTY, FORT, Voxels } from "./voxels"

/** Lines the scene renders at, before the CRT pass scales it up. */
const LINES = 320

const BLUE = 0x3f5f8f
const UP = new THREE.Vector3(0, 1, 0)
const SHELL_SPEED = 6
const BULLET_SPEED = 9
/** The wall the engineer keeps up: fortified cells this side of the field. */
const WALL = { x: [2, 3], z: [-3, 3], top: 1.5 }
/** Where the blue marine strafes from. */
const STRAFE_FROM = new THREE.Vector3(-1, 0, -6.5)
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

/** The hills' surface: flat around the field, rolling out beyond it. */
const height = (x: number, z: number) => {
  const r = Math.hypot(x - 2, z)
  const hills = Math.sin(x * 0.32) * Math.cos(z * 0.27) * 2.2 + Math.sin(x * 0.8 + z * 0.6) * 0.6 + 1.2
  return hills * THREE.MathUtils.smoothstep(r, 11, 22)
}

const inWall = (p: THREE.Vector3) => p.x > WALL.x[0] && p.x < WALL.x[1] && p.z > WALL.z[0] && p.z < WALL.z[1] && p.y < WALL.top

/** Earth up to the hills, the engineer's wall fortified on top, each face shaded by what it's made of and how it faces. */
function terrain() {
  const shade = new THREE.Color()
  const ground = new Voxels(
    new THREE.Vector3(-27.5, -2, -32),
    new THREE.Vector3(64, 8, 64),
    0.5,
    ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    (n, at, fill) => {
      // the same face always gets the same jitter, so a remesh doesn't make the ground flicker
      const jitter = Math.sin(at.x * 12.9898 + at.y * 78.233 + at.z * 37.719) * 43758.5453
      const r = jitter - Math.floor(jitter)
      if (fill === FORT) shade.set(0x8a8a82)
      else if (n.y < 0.6) shade.set(at.y > 2.4 ? 0x7d7468 : 0x7a6447)
      else if (at.y > 2.4) shade.set(0x7d7468)
      // worn patches in the field: broad, soft-edged, the same on every remesh
      else shade.set(Math.sin(at.x * 0.55) * Math.cos(at.z * 0.45) + Math.sin(at.x * 0.21 + at.z * 0.33) > 1.25 && Math.hypot(at.x - 2, at.z) < 11 ? 0x7a6447 : 0x5f7d3b)
      return shade.offsetHSL(0, 0, (r - 0.5) * 0.06)
    },
  )
  ground.fill((c) => (c.y < height(c.x, c.z) ? EARTH : inWall(c) ? FORT : EMPTY))
  ground.meshAll()
  return ground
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

function turret(team: number) {
  const g = new THREE.Group()
  for (let i = 0; i < 3; i++) {
    const leg = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 3), 0x333333, 0, 0.42, 0)
    leg.rotation.y = (i / 3) * Math.PI * 2
    leg.rotation.z = 0.35
    leg.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.18, 0.42, Math.sin((i / 3) * Math.PI * 2) * 0.18)
    g.add(leg)
  }
  const head = new THREE.Group()
  head.position.y = 0.95
  head.add(box(0.5, 0.35, 0.6, team), box(0.08, 0.08, 0.8, 0x222222, 0, 0.02, 0.6))
  g.add(head)
  g.userData.head = head
  g.userData.tip = { at: head, point: new THREE.Vector3(0, 0.02, 1.0) }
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

/**
 * War Games on a CRT: a low-poly field where two sides trade fire, rendered at
 * 320 lines, cut to 256 colors and shown through curved, scanlined glass.
 */
export default function WarGamesScene() {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: false })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(SKY)
    scene.fog = new THREE.Fog(SKY, 22, 48)
    scene.add(new THREE.HemisphereLight(0xc8d6e8, 0x6a5a40, 1.5))
    const sun = new THREE.DirectionalLight(0xffe2b0, 3)
    sun.position.set(-10, 18, 8)
    scene.add(sun)

    const ground = terrain()
    scene.add(ground.group)
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 13 + Math.random() * 14
      const x = 2 + Math.cos(a) * r
      const z = Math.sin(a) * r
      scene.add(pine(x, z, height(x, z)))
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 8 + Math.random() * 6
      const rx = 2 + Math.cos(a) * r
      const rz = Math.sin(a) * r
      const rock = mesh(new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.5), 0x7d7468, rx, height(rx, rz) + 0.1, rz)
      rock.rotation.set(Math.random(), Math.random(), Math.random())
      scene.add(rock)
    }

    const place = <T extends THREE.Object3D>(o: T, x: number, z: number, r = 0.45) => {
      o.position.set(x, 0, z)
      scene.add(o)
      const b = blob(r)
      b.position.set(x, 0.02, z)
      scene.add(b)
      o.userData.blob = b
      return o
    }

    const gun = place(turret(BLUE), 0.8, -4.3)
    const engineer = place(soldier(BLUE, "engineer"), 0.6, 3.4)
    const marineA = place(soldier(BLUE, "marine"), STRAFE_FROM.x, STRAFE_FROM.z)
    const techA = place(soldier(BLUE, "tech"), -3.5, -4)
    const beetle = place(scarab(RED), 9.5, 0.8, 1.5)
    const marineB1 = place(soldier(RED, "marine"), 6.5, -6)
    const marineB2 = place(soldier(RED, "marine"), 5, 6)
    const techB = place(soldier(RED, "tech"), 11.5, 5.5)

    // shots, rings and blasts in flight, each with how long it has left
    const fx: { o: THREE.Mesh; life: number; age: number; tick: (k: number) => void }[] = []
    let alive = true
    const add = (o: THREE.Mesh, life: number, tick: (k: number) => void = () => {}) => {
      if (!alive) return
      scene.add(o)
      fx.push({ o, life, age: 0, tick })
    }
    const later = (seconds: number, then: () => void) => setTimeout(() => alive && then(), seconds * 1000)
    const chest = (o: THREE.Object3D) => new THREE.Vector3(o.position.x, 0.95, o.position.z)
    /** Where a gun's barrel ends, in the world, as it stands this frame. */
    const tip = (o: THREE.Object3D) => {
      const { at, point } = o.userData.tip as { at: THREE.Object3D; point: THREE.Vector3 }
      at.updateWorldMatrix(true, false)
      return at.localToWorld(point.clone())
    }
    const puff = (at: THREE.Vector3, color: number, size = 0.16, life = 0.35) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size), new THREE.MeshBasicMaterial({ color, transparent: true }))
      m.position.copy(at)
      add(m, life, (k) => {
        m.scale.setScalar(1 + k * 2)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
    const streak = (from: THREE.Vector3, to: THREE.Vector3, color: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), new THREE.MeshBasicMaterial({ color }))
      m.lookAt(to.clone().sub(from))
      const flight = from.distanceTo(to) / BULLET_SPEED
      add(m, flight, (k) => m.position.copy(from).lerp(to, k))
      return flight
    }
    /**
     * A bullet flies to where its target stood when it left the gun. A wall in
     * the way stops it. If the target has stepped off that spot by the time it
     * arrives, it misses and flies on past.
     */
    const bullet = (from: THREE.Vector3, target: THREE.Object3D | THREE.Vector3, color: number, landed: () => void) => {
      const aim = target instanceof THREE.Vector3 ? target.clone() : chest(target)
      const dir = aim.clone().sub(from).normalize()
      const wall = ground.cast(from, dir, from.distanceTo(aim))
      const to = wall ?? aim
      puff(from, 0xfff0a0, 0.12, 0.1)
      later(streak(from, to, color), () => {
        if (wall) {
          puff(wall, 0x9a8a70)
          return landed()
        }
        if (target instanceof THREE.Object3D && !target.userData.big && Math.hypot(target.position.x - aim.x, target.position.z - aim.z) > 0.45) {
          const on = ground.cast(to, dir, 8) ?? to.clone().addScaledVector(dir, 8)
          return later(streak(to, on, color), landed)
        }
        puff(to, 0xff6040)
        landed()
      })
    }
    const ring = (o: THREE.Object3D, color: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 12), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide }))
      m.rotation.x = -Math.PI / 2
      m.position.set(o.position.x, 0.06, o.position.z)
      add(m, 3.2, (k) => {
        m.scale.setScalar(0.3 + k * 6)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
    /** A green cross that rises off someone being healed. */
    const mote = (o: THREE.Object3D) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x7dff6a, transparent: true }))
      m.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), m.material))
      const from = chest(o).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.2, (Math.random() - 0.5) * 0.5))
      add(m, 1, (k) => {
        m.position.copy(from).setY(from.y + k * 0.9)
        ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
    /** The tank's shell: straight down the barrel, no drop, to the first solid cell, which it craters. */
    const shell = (landed: () => void) => {
      const from = tip(beetle)
      beetle.userData.fire()
      puff(from, 0xffd070, 0.35, 0.12)
      const breech = beetle.userData.tip.at.localToWorld(new THREE.Vector3(0, 0.02, 0))
      const dir = from.clone().sub(breech).normalize()
      const hit = ground.cast(from, dir, 30)
      const to = hit ?? from.clone().addScaledVector(dir, 30)
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffb040 }))
      const flight = from.distanceTo(to) / SHELL_SPEED
      add(s, flight, (k) => s.position.copy(from).lerp(to, k))
      later(flight, () => {
        if (hit) {
          ground.crater(hit, 0.9)
          puff(hit, 0xff7a20, 0.5, 0.6)
          shake = 0.25
        }
        landed()
      })
    }

    /** The cleared wall cell an engineer should fill next: the lowest, then the nearest. */
    const breach = (near: THREE.Vector3): [number, number, number] | undefined => {
      const [i0, , k0] = ground.cellOf(new THREE.Vector3(WALL.x[0], 0, WALL.z[0]))
      const [i1, j1, k1] = ground.cellOf(new THREE.Vector3(WALL.x[1], WALL.top, WALL.z[1]))
      let best: [number, number, number] | undefined
      let score = Infinity
      for (let k = k0; k <= k1; k++)
        for (let i = i0; i <= i1; i++)
          for (let j = 0; j <= j1; j++) {
            const c = ground.centerOf(i, j, k)
            if (!inWall(c) || c.y < 0 || ground.get(i, j, k) !== EMPTY) continue
            // bottom up, so the wall never floats
            const d = c.distanceTo(near) + c.y * 4
            if (d < score) {
              score = d
              best = [i, j, k]
            }
          }
      return best
    }
    const fortify = (cell: [number, number, number]) => {
      ground.set(...cell, FORT)
      ground.remeshAround(cell[0], cell[2], 1)
      puff(ground.centerOf(...cell), 0x9fe0ff, 0.12, 0.4)
    }

    // ---- units: one action at a time, from a plan that loops ----

    type Step =
      | { do: "move"; to: () => THREE.Vector3; face?: () => THREE.Vector3; say?: string }
      // aim turns onto the target and holds steady; the shot after it waits on the reload, not the aim
      | { do: "aim"; at: () => THREE.Vector3; time: number }
      | { do: "shoot"; fire: (landed: () => void) => void }
      | { do: "wait"; until: () => boolean; say: string }
      | { do: "build" }
      | { do: "heal"; who: () => THREE.Object3D; time: number }
      | { do: "shout"; topic: string; color: number; time: number }

    interface Unit {
      o: THREE.Object3D
      kind: "soldier" | "tank" | "turret"
      speed: number
      turn: number
      height: number
      plan: Step[]
      i: number
      k: number
      started: boolean
      inFlight: number
      phase: number
      kick: number
      drove: number
      /** seconds a full reload takes; 0 for a unit without a gun */
      reload: number
      /** how loaded the gun is, from just fired (0) to ready (1); it reloads whatever the unit is doing */
      ammo: number
      bar: THREE.Group
      label: HTMLDivElement
    }

    const unit = (o: THREE.Object3D, kind: Unit["kind"], speed: number, turn: number, height: number, reload = 0): Unit => {
      const bar = meter()
      scene.add(bar)
      const label = document.createElement("div")
      label.className = "unit-label"
      el.appendChild(label)
      return { o, kind, speed, turn, height, reload, ammo: Math.random() * 0.6, plan: [], i: 0, k: 0, started: false, inFlight: 0, phase: 0, kick: 0, drove: 0, bar, label }
    }

    const A = unit(marineA, "soldier", 1.7, 5, 2, 2.4)
    const B1 = unit(marineB1, "soldier", 1.7, 5, 2, 2.4)
    const B2 = unit(marineB2, "soldier", 1.7, 5, 2, 2.6)
    const eng = unit(engineer, "soldier", 1.3, 4, 2)
    const tA = unit(techA, "soldier", 1.4, 4, 2.2)
    const tB = unit(techB, "soldier", 1.4, 4, 2.2)
    const tank = unit(beetle, "tank", 0.8, 0.5, 2.4, 7)
    const sentry = unit(gun, "turret", 0, 1.2, 1.75, 3)
    const units = [A, B1, B2, eng, tA, tB, tank, sentry]

    const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z)
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    /** Turn something's yaw toward a heading at a limited rate; true once it's on it. */
    const turnTo = (o: THREE.Object3D, yaw: number, rate: number, dt: number) => {
      const diff = wrap(yaw - o.rotation.y)
      o.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt)
      return Math.abs(diff) < 0.04
    }
    /** Point the unit's gun at a spot: a soldier turns, a sentry turns its head, a tank its turret. */
    const aimAt = (u: Unit, at: THREE.Vector3, dt: number) => {
      const yaw = yawTo(u.o.position, at)
      if (u.kind === "soldier") return turnTo(u.o, yaw, u.turn, dt)
      const head = u.kind === "turret" ? u.o.userData.head : u.o.userData.turret
      return turnTo(head, yaw - u.o.rotation.y, u.turn, dt)
    }
    /** Loaded, on target and steadying: the shot is coming. */
    const aboutToFire = (u: Unit) => {
      const s = u.plan[u.i]
      return s.do === "aim" && u.ammo >= 1 && u.k / s.time > 0.4
    }

    /** Run one frame of a unit's current step, and move on when it's done. */
    const run = (u: Unit, dt: number, t: number) => {
      const s = u.plan[u.i]
      const next = () => {
        u.i = (u.i + 1) % u.plan.length
        u.k = 0
        u.started = false
      }
      const first = !u.started
      u.started = true
      u.drove = 0
      const pos = u.o.position
      switch (s.do) {
        case "move": {
          const to = s.to()
          const d = new THREE.Vector3(to.x - pos.x, 0, to.z - pos.z)
          const dist = d.length()
          if (dist < 0.06) return next()
          d.normalize()
          const onIt = turnTo(u.o, s.face ? yawTo(pos, s.face()) : Math.atan2(d.x, d.z), u.turn, dt)
          // a tank turns on the spot before it drives; a soldier turns as it walks
          if (u.kind === "tank" && !onIt) return
          u.drove = Math.min(u.speed * dt, dist)
          pos.addScaledVector(d, u.drove)
          return
        }
        case "aim":
          if (aimAt(u, s.at(), dt)) u.k = Math.min(u.k + dt, s.time)
          if (u.k >= s.time && u.ammo >= 1) next()
          return
        case "shoot":
          u.ammo = 0
          u.kick = 1
          u.inFlight++
          s.fire(() => u.inFlight--)
          return next()
        case "wait":
          if (s.until()) next()
          return
        case "build": {
          const cell = breach(pos)
          if (!cell) return next()
          turnTo(u.o, yawTo(pos, ground.centerOf(...cell)), u.turn, dt)
          u.k += dt
          if (u.k >= 1) {
            u.k = 0
            fortify(cell)
          }
          return
        }
        case "heal": {
          turnTo(u.o, yawTo(pos, s.who().position), u.turn, dt)
          const before = Math.floor(u.k / 0.4)
          u.k += dt
          if (Math.floor(u.k / 0.4) > before) mote(s.who())
          if (u.k >= s.time) next()
          return
        }
        case "shout":
          if (first) ring(u.o, s.color)
          u.k += dt
          if (u.k >= s.time) next()
          return
      }
    }

    const across = new THREE.Vector3().subVectors(marineB1.position, STRAFE_FROM).normalize().applyAxisAngle(UP, Math.PI / 2)
    const side = (n: number) => () => STRAFE_FROM.clone().addScaledVector(across, n * 1.4)
    const wallBreached = () => !!breach(eng.o.position)
    const landed = (u: Unit) => () => u.inFlight === 0
    const near = (o: THREE.Object3D, dx: number, dz: number) => () => new THREE.Vector3(o.position.x + dx, 0, o.position.z + dz)
    const spot = (x: number, z: number) => () => new THREE.Vector3(x, 0, z)

    // the blue marine trades shots with the tank, and steps aside whenever the red marine is about to fire
    A.plan = [
      { do: "aim", at: () => chest(beetle), time: 0.6 },
      { do: "shoot", fire: (l) => bullet(tip(marineA), beetle, 0xffe08a, l) },
      { do: "wait", until: () => aboutToFire(B1), say: "marine about to fire" },
      { do: "move", to: side(1), face: () => marineB1.position, say: "strafe" },
      { do: "aim", at: () => chest(beetle), time: 0.6 },
      { do: "shoot", fire: (l) => bullet(tip(marineA), beetle, 0xffe08a, l) },
      { do: "wait", until: () => aboutToFire(B1), say: "marine about to fire" },
      { do: "move", to: side(-1), face: () => marineB1.position, say: "strafe" },
    ]
    B1.plan = [
      { do: "aim", at: () => chest(marineA), time: 0.7 },
      { do: "shoot", fire: (l) => bullet(tip(marineB1), marineA, 0xffe08a, l) },
      { do: "wait", until: landed(B1), say: "shot lands" },
    ]
    B2.plan = [
      { do: "move", to: spot(5, 6) },
      { do: "aim", at: () => new THREE.Vector3(2.6, 1, 2.2), time: 0.6 },
      { do: "shoot", fire: (l) => bullet(tip(marineB2), new THREE.Vector3(2.6, 1, 2.2), 0xffe08a, l) },
      { do: "move", to: spot(5.8, 4.2) },
      { do: "aim", at: () => new THREE.Vector3(2.6, 1, 1.4), time: 0.6 },
      { do: "shoot", fire: (l) => bullet(tip(marineB2), new THREE.Vector3(2.6, 1, 1.4), 0xffe08a, l) },
    ]
    tank.plan = [
      { do: "aim", at: () => new THREE.Vector3(2.5, 1, -1.2), time: 1.2 },
      { do: "shoot", fire: shell },
      { do: "wait", until: landed(tank), say: "shell lands" },
      { do: "move", to: spot(8.2, -0.4) },
      { do: "aim", at: () => new THREE.Vector3(2.5, 1, 1.3), time: 1.2 },
      { do: "shoot", fire: shell },
      { do: "wait", until: landed(tank), say: "shell lands" },
      { do: "move", to: spot(9.5, 0.8) },
    ]
    sentry.plan = [
      { do: "aim", at: () => chest(marineB1), time: 0.8 },
      { do: "shoot", fire: (l) => bullet(tip(gun), marineB1, 0xa8e0ff, l) },
      { do: "wait", until: landed(sentry), say: "shot lands" },
    ]
    eng.plan = [
      { do: "wait", until: wallBreached, say: "wall breached" },
      { do: "move", to: () => {
          const cell = breach(eng.o.position)
          return cell ? ground.centerOf(...cell).setX(WALL.x[0] - 0.6).setY(0) : eng.o.position.clone()
        } },
      { do: "build" },
      { do: "move", to: spot(0.6, 3.4) },
    ]
    tA.plan = [
      { do: "move", to: near(marineA, -0.9, -0.3) },
      { do: "heal", who: () => marineA, time: 2.5 },
      { do: "move", to: spot(-3.5, -4) },
      { do: "shout", topic: "blue", color: 0x9fe0ff, time: 1.6 },
      { do: "wait", until: () => aboutToFire(tank), say: "tank about to fire" },
    ]
    tB.plan = [
      { do: "shout", topic: "red", color: 0xffb0a0, time: 1.6 },
      { do: "move", to: near(marineB2, 0.8, 0.6) },
      { do: "heal", who: () => marineB2, time: 2.5 },
      { do: "move", to: spot(11.5, 5.5) },
      { do: "wait", until: landed(tank), say: "shell lands" },
    ]

    // everyone starts facing the fight
    beetle.rotation.y = yawTo(beetle.position, new THREE.Vector3(2.5, 0, 0))
    for (const o of [marineA, marineB1, marineB2, engineer, techA, techB]) o.rotation.y = yawTo(o.position, new THREE.Vector3(4.5, 0, 0))

    /** Words for what a unit is doing, shown over its head. */
    const say = (u: Unit) => {
      const s = u.plan[u.i]
      if (s.do === "move") return s.say ?? "move"
      if (s.do === "wait") return `wait · ${s.say}`
      if (s.do === "shout") return `shout "${s.topic}"`
      return s.do
    }
    /** A gun's bar is its reload, always; anyone else's is how far through its act it is, none while it moves or waits. */
    const progress = (u: Unit) => {
      if (u.reload) return u.ammo
      const s = u.plan[u.i]
      if (s.do === "aim" || s.do === "heal" || s.do === "shout") return u.k / s.time
      if (s.do === "build") return u.k
      return undefined
    }

    /** Pose a soldier for what it's doing: walk, raise and kick the rifle, hammer, reach out, call out, look around. */
    const pose = (u: Unit, dt: number, t: number) => {
      const r = u.o.userData
      const s = u.plan[u.i]
      const ease = Math.min(1, dt * 10)
      const to = (o: { [k: string]: number }, key: string, v: number) => (o[key] += (v - o[key]) * ease)
      const moving = s.do === "move"
      if (moving) u.phase += dt * 8
      const swing = moving ? Math.sin(u.phase) * 0.6 : 0
      to(r.legL.rotation, "x", swing)
      to(r.legR.rotation, "x", -swing)
      let armL = -swing * 0.8
      let armR = swing * 0.8
      let spreadL = 0
      let spreadR = 0
      let lean = 0
      let look = 0
      if (s.do === "wait") look = Math.sin(t * 0.9 + u.o.position.x) * 0.7
      if (r.weapon) {
        // a strafe keeps the rifle up; otherwise it's lowered until there's something to aim at
        const up = s.do === "aim" || s.do === "shoot" || (moving && !!s.face)
        if (up) {
          armR = -1.45
          armL = -1.3
          spreadL = -0.35
        }
        to(r.weapon.rotation, "x", up ? 0 : 0.7)
        u.kick = Math.max(0, u.kick - dt * 4)
        r.weapon.position.z = 0.12 - u.kick * 0.14
        r.weapon.rotation.x -= u.kick * 0.3
      }
      if (s.do === "build") {
        armR = -1.7 + Math.sin(t * 10) * 0.75
        armL = -0.4
        lean = 0.18
      }
      if (s.do === "heal") {
        armL = armR = -1.25 + Math.sin(t * 3) * 0.08
        lean = 0.12
      }
      if (s.do === "shout") {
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
      r.body.position.y = moving ? Math.abs(Math.sin(u.phase)) * 0.05 : Math.sin(t * 2 + u.o.position.x) * 0.012
      if (r.light) r.light.scale.setScalar(s.do === "shout" ? 1.6 + Math.sin(t * 14) * 0.5 : 1 + Math.sin(t * 2) * 0.1)
    }

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120)
    const target = new THREE.WebGLRenderTarget(320, LINES, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    const crt = new THREE.ShaderMaterial({
      uniforms: { src: { value: target.texture }, srcRes: { value: new THREE.Vector2(320, LINES) }, time: { value: 0 } },
      ...CRT,
    })
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), crt)
    const screenScene = new THREE.Scene()
    screenScene.add(screen)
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

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    let shake = 0
    let last = performance.now()
    let frame = 0
    const screenPoint = new THREE.Vector3()
    /** Where a point in the world shows on the curved glass, as a fraction of the screen. */
    const onGlass = (p: THREE.Vector3) => {
      screenPoint.copy(p).project(camera)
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
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const t = now / 1000

      const angle = still ? 0.9 : 0.9 + t * 0.05
      camera.position.set(4.5 + Math.cos(angle) * 17, 10, Math.sin(angle) * 17)
      if (shake > 0) {
        shake -= dt
        camera.position.x += (Math.random() - 0.5) * shake
        camera.position.y += (Math.random() - 0.5) * shake
      }
      camera.lookAt(4.5, 0.8, 0)
      camera.updateMatrixWorld()

      for (const u of units) {
        if (u.reload) u.ammo = Math.min(1, u.ammo + dt / u.reload)
        run(u, dt, t)
        if (u.kind === "soldier") pose(u, dt, t)
        if (u.kind === "tank") beetle.userData.rumble(t, dt, u.drove)
        // a sentry with nothing to do scans the field
        if (u.kind === "turret" && u.plan[u.i].do === "wait") gun.userData.head.rotation.y += Math.sin(t * 0.8) * dt * 0.4
        u.o.userData.blob.position.set(u.o.position.x, 0.02, u.o.position.z)

        const k = progress(u)
        u.bar.visible = k !== undefined
        if (k !== undefined) {
          const fill = u.bar.userData.fill as THREE.Mesh
          fill.scale.x = Math.max(Math.min(k, 1), 0.001)
          // red once the gun is loaded: it can fire as soon as its aim is steady
          ;(fill.material as THREE.MeshBasicMaterial).color.set(u.reload && k >= 1 ? 0xff5a3a : 0xf2f2e8)
          u.bar.position.set(u.o.position.x, u.height, u.o.position.z)
          u.bar.quaternion.copy(camera.quaternion)
        }
        const at = onGlass(new THREE.Vector3(u.o.position.x, u.height + 0.35, u.o.position.z))
        u.label.textContent = say(u)
        u.label.style.display = at.behind ? "none" : ""
        u.label.style.left = `${at.x * 100}%`
        u.label.style.top = `${at.y * 100}%`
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
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          ;(o.material as THREE.Material).dispose()
        }
      })
      for (const u of units) u.label.remove()
      ground.dispose()
      target.dispose()
      crt.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={host} className="war-games-scene" />
}
