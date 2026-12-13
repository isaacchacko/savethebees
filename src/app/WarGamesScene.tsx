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

/** A soldier: boots, fatigues, a vest in the team's color, and what the job gives them. */
function soldier(team: number, job: "marine" | "engineer" | "tech") {
  const g = new THREE.Group()
  const body = new THREE.Group()
  g.add(body)
  body.add(box(0.18, 0.55, 0.2, 0x3d3a2e, -0.11, 0.28, 0), box(0.18, 0.55, 0.2, 0x3d3a2e, 0.11, 0.28, 0))
  body.add(box(0.5, 0.55, 0.3, team, 0, 0.83, 0))
  body.add(box(0.14, 0.48, 0.14, team, -0.33, 0.82, 0.05), box(0.14, 0.48, 0.14, team, 0.33, 0.82, 0.05))
  body.add(box(0.26, 0.28, 0.26, 0xc49a74, 0, 1.25, 0))
  body.add(box(0.4, 0.42, 0.16, 0x4a4636, 0, 0.85, -0.22))
  if (job === "engineer") {
    body.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 6), 0xd9a520, 0, 1.43, 0))
    body.add(box(0.3, 0.2, 0.16, 0xb03a2e, 0.42, 0.45, 0.1))
  } else {
    body.add(mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 6), team, 0, 1.42, 0))
  }
  if (job === "marine") {
    body.add(box(0.08, 0.09, 0.75, 0x2a2a2a, 0.18, 0.9, 0.35))
    g.userData.tip = { at: body, point: new THREE.Vector3(0.18, 0.9, 0.73) }
  }
  if (job === "tech") {
    body.add(box(0.3, 0.3, 0.02, 0xeeeeee, 0, 0.88, -0.31))
    body.add(box(0.2, 0.06, 0.03, 0xc0262b, 0, 0.88, -0.32), box(0.06, 0.2, 0.03, 0xc0262b, 0, 0.88, -0.32))
    body.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 3), 0x222222, 0.15, 1.45, -0.25))
    body.add(box(0.06, 0.06, 0.06, 0xff3030, 0.15, 1.9, -0.25))
  }
  g.userData.body = body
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
  for (const side of [-1, 1]) {
    body.add(box(0.42, 0.42, 2.7, 0x2b2b27, side * 0.95, 0.27, 0))
    for (let i = 0; i < 5; i++) {
      const wheel = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 6), 0x55554c, side * 1.18, 0.24, -1.0 + i * 0.5)
      wheel.rotation.z = Math.PI / 2
      body.add(wheel)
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
    tip: { at: barrel, point: new THREE.Vector3(0, 0.02, 2.62) },
    fire() {
      kick = 1
    },
    rumble(t: number, dt: number) {
      body.position.y = Math.sin(t * 23) * 0.008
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

    const barrier = new THREE.Object3D()
    barrier.position.set((WALL.x[0] + WALL.x[1]) / 2, 0, 0)
    const gun = place(turret(BLUE), 0.8, -4.3)
    const engineer = place(soldier(BLUE, "engineer"), 0.6, 3.4)
    const marineA = place(soldier(BLUE, "marine"), STRAFE_FROM.x, STRAFE_FROM.z)
    const techA = place(soldier(BLUE, "tech"), -5, 1.5)
    const beetle = place(scarab(RED), 9, 0.5, 1.5)
    const marineB1 = place(soldier(RED, "marine"), 6.5, -6)
    const marineB2 = place(soldier(RED, "marine"), 5, 6)
    const techB = place(soldier(RED, "tech"), 11.5, 5.5)
    const face = (o: THREE.Object3D, t: THREE.Object3D) => o.lookAt(t.position.x, 0, t.position.z)
    face(beetle, barrier)
    face(marineA, beetle)
    face(marineB1, marineA)
    const wallSpot = new THREE.Object3D()
    wallSpot.position.set(2.4, 0, 2.4)
    face(marineB2, wallSpot)
    face(engineer, barrier)
    face(techA, marineA)
    face(techB, beetle)

    // shots, rings and blasts in flight, each with how long it has left
    const fx: { o: THREE.Mesh; life: number; age: number; tick: (k: number) => void }[] = []
    let alive = true
    const add = (o: THREE.Mesh, life: number, tick: (k: number) => void = () => {}) => {
      if (!alive) return
      scene.add(o)
      fx.push({ o, life, age: 0, tick })
    }
    const muzzle = (o: THREE.Object3D, y: number) => new THREE.Vector3(o.position.x, y, o.position.z)
    /** Where a gun's barrel ends, in the world, as it stands this frame. */
    const tip = (o: THREE.Object3D) => {
      const { at, point } = o.userData.tip as { at: THREE.Object3D; point: THREE.Vector3 }
      at.updateWorldMatrix(true, false)
      return at.localToWorld(point.clone())
    }
    /** A bullet: a short streak that flies from the muzzle, slow enough to watch, and stops at the first solid cell. */
    const tracer = (from: THREE.Vector3, aim: THREE.Vector3, color = 0xffe08a, miss = false) => {
      // a miss goes wide of the target and carries on past it
      const dir = aim.clone().sub(from).normalize()
      if (miss) dir.applyAxisAngle(UP, (Math.random() < 0.5 ? -1 : 1) * 0.08)
      const reach = from.distanceTo(aim) + (miss ? 6 : 0)
      const stop = ground.cast(from, dir, reach)
      const to = stop ?? from.clone().addScaledVector(dir, reach)
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), new THREE.MeshBasicMaterial({ color }))
      m.lookAt(dir)
      add(m, from.distanceTo(to) / BULLET_SPEED, (k) => m.position.copy(from).lerp(to, k))
      const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }))
      flash.position.copy(from)
      add(flash, 0.1)
    }
    const shout = (o: THREE.Object3D, color: number) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 12), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide }))
      ring.rotation.x = -Math.PI / 2
      ring.position.set(o.position.x, 0.06, o.position.z)
      add(ring, 3.2, (k) => {
        ring.scale.setScalar(0.3 + k * 6)
        ;(ring.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
    const shell = () => {
      const from = tip(beetle)
      beetle.userData.fire()
      const blast = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffd070 }))
      blast.position.copy(from)
      add(blast, 0.1)
      // straight down the barrel, no drop, to the first solid cell it meets
      const breech = beetle.userData.tip.at.localToWorld(new THREE.Vector3(0, 0.02, 0))
      const dir = from.clone().sub(breech).normalize()
      const hit = ground.cast(from, dir, 30)
      const to = hit ?? from.clone().addScaledVector(dir, 30)
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffb040 }))
      const flight = from.distanceTo(to) / SHELL_SPEED
      add(s, flight, (k) => s.position.copy(from).lerp(to, k))
      if (!hit) return
      setTimeout(() => {
        if (!alive) return
        ground.crater(hit, 0.9)
        const boom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true }))
        boom.position.copy(hit)
        add(boom, 0.6, (k) => {
          boom.scale.setScalar(1 + k * 3)
          ;(boom.material as THREE.MeshBasicMaterial).opacity = 1 - k
        })
        shake = 0.25
      }, flight * 1000)
    }

    /** The engineer fortifies: one cleared cell of the wall, the nearest to it, filled back in. */
    const fortify = () => {
      const [i0, , k0] = ground.cellOf(new THREE.Vector3(WALL.x[0], 0, WALL.z[0]))
      const [i1, j1, k1] = ground.cellOf(new THREE.Vector3(WALL.x[1], WALL.top, WALL.z[1]))
      let best: [number, number, number] | undefined
      let near = Infinity
      for (let k = k0; k <= k1; k++)
        for (let i = i0; i <= i1; i++)
          for (let j = 0; j <= j1; j++) {
            const c = ground.centerOf(i, j, k)
            if (!inWall(c) || c.y < 0 || ground.get(i, j, k) !== EMPTY) continue
            // fill from the bottom up, so the wall never floats
            const d = c.distanceTo(engineer.position) + c.y * 4
            if (d < near) {
              near = d
              best = [i, j, k]
            }
          }
      if (!best) return
      ground.set(...best, FORT)
      ground.remeshAround(best[0], best[2], 1)
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0x9fe0ff }))
      spark.position.copy(ground.centerOf(...best))
      add(spark, 0.4, (k) => spark.scale.setScalar(1 + k * 2))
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
    const timers = { m: 0, f: 2 }
    let strafing = false
    const shooters = [
      {
        unit: marineA,
        reload: 2.2,
        height: 2.0,
        fire: () => tracer(tip(marineA), muzzle(beetle, 0.9).add(new THREE.Vector3(0, Math.random() * 0.4, Math.random() - 0.5)), undefined, Math.random() < 0.15),
      },
      {
        unit: marineB1,
        reload: 2.4,
        height: 2.0,
        // a target that's strafing is hard to hit; one standing still, easy
        fire: () => tracer(tip(marineB1), muzzle(marineA, 0.9), undefined, Math.random() < (strafing ? 0.75 : 0.15)),
      },
      {
        unit: marineB2,
        reload: 2.6,
        height: 2.0,
        fire: () => tracer(tip(marineB2), new THREE.Vector3(2.4, 0.6 + Math.random() * 0.4, 2 + Math.random())),
      },
      { unit: gun, reload: 3, height: 1.75, fire: () => tracer(tip(gun), muzzle(marineB1, 0.9), 0xa8e0ff, Math.random() < 0.2) },
      { unit: beetle, reload: 7, height: 2.3, fire: () => shell() },
    ].map((sh, i) => {
      const bar = meter()
      scene.add(bar)
      // start them out of step, so the bars don't all fill together
      return { ...sh, bar, left: sh.reload * (0.3 + ((i * 0.37) % 0.7)) }
    })
    let shake = 0
    let last = performance.now()
    let frame = 0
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

      // the blue marine strafes across the red marine's line of fire
      const across = new THREE.Vector3().subVectors(marineB1.position, STRAFE_FROM).normalize().applyAxisAngle(UP, Math.PI / 2)
      const sway = Math.sin(t * 0.7)
      marineA.position.copy(STRAFE_FROM).addScaledVector(across, sway * 1.4)
      marineA.userData.blob.position.set(marineA.position.x, 0.02, marineA.position.z)
      face(marineA, beetle)
      strafing = Math.abs(Math.cos(t * 0.7)) > 0.5
      for (const s of [engineer, marineA, techA, marineB1, marineB2, techB]) {
        s.userData.body.position.y = Math.sin(t * 2 + s.position.x) * 0.02
      }
      beetle.userData.rumble(t, dt)
      beetle.userData.turret.rotation.y = Math.sin(t * 0.2) * 0.25
      const aim = Math.atan2(marineB1.position.x - gun.position.x, marineB1.position.z - gun.position.z)
      gun.userData.head.rotation.y = aim + Math.sin(t * 0.6) * 0.2

      // each shooter's bar fills through its reload, and it fires when the bar is full
      for (const sh of shooters) {
        sh.left -= dt
        if (sh.left <= 0) {
          sh.fire()
          sh.left = sh.reload
        }
        const k = 1 - sh.left / sh.reload
        const bar = sh.bar.userData.fill as THREE.Mesh
        bar.scale.x = Math.max(k, 0.001)
        ;(bar.material as THREE.MeshBasicMaterial).color.set(k > 0.85 ? 0xff5a3a : 0xf2f2e8)
        sh.bar.position.set(sh.unit.position.x, sh.height, sh.unit.position.z)
        sh.bar.quaternion.copy(camera.quaternion)
      }
      if ((timers.f -= dt) < 0) {
        fortify()
        timers.f = 1.2
      }
      if ((timers.m -= dt) < 0) {
        shout(techA, 0x9fe0ff)
        setTimeout(() => shout(techB, 0xffb0a0), 2000)
        timers.m = 4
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
      ground.dispose()
      target.dispose()
      crt.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={host} className="war-games-scene" />
}
