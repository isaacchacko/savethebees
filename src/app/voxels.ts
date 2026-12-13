import * as THREE from "three"
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js"

/** What fills a cell: nothing, earth, or an engineer's fortification. */
export const EMPTY = 0
export const EARTH = 1
export const FORT = 2

const EDGE = edgeTable as unknown as Int32Array
const TRI = triTable as unknown as Int32Array

/** A cube's corners, in the order the marching cubes tables number them. */
const CORNERS = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
]
/** The two corners each of a cube's twelve edges joins. */
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7],
]

const CHUNK = 16

/**
 * The ground as a grid of cells that are either solid or not. Its surface is
 * marched between the cells' centers, so every step in the grid becomes a slope.
 * Cratering clears cells; fortifying fills them; either remeshes the chunks it touched.
 */
export class Voxels {
  readonly cells: Uint8Array
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly group = new THREE.Group()
  private chunks = new Map<string, THREE.Mesh>()

  constructor(
    readonly origin: THREE.Vector3,
    readonly size: THREE.Vector3,
    readonly cell: number,
    private material: THREE.Material,
    private paint: (normal: THREE.Vector3, at: THREE.Vector3, fill: number) => THREE.Color,
  ) {
    this.nx = Math.round(size.x / cell)
    this.ny = Math.round(size.y / cell)
    this.nz = Math.round(size.z / cell)
    this.cells = new Uint8Array(this.nx * this.ny * this.nz)
  }

  private index(i: number, j: number, k: number) {
    return (k * this.ny + j) * this.nx + i
  }

  /** A cell's fill; past the sides it repeats the edge, below the bottom it's earth, above the top it's empty. */
  get(i: number, j: number, k: number) {
    if (j < 0) return EARTH
    if (j >= this.ny) return EMPTY
    i = Math.min(Math.max(i, 0), this.nx - 1)
    k = Math.min(Math.max(k, 0), this.nz - 1)
    return this.cells[this.index(i, j, k)]
  }

  set(i: number, j: number, k: number, fill: number) {
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return
    this.cells[this.index(i, j, k)] = fill
  }

  /** The cell a point in the world falls in. */
  cellOf(p: THREE.Vector3): [number, number, number] {
    return [
      Math.floor((p.x - this.origin.x) / this.cell),
      Math.floor((p.y - this.origin.y) / this.cell),
      Math.floor((p.z - this.origin.z) / this.cell),
    ]
  }

  centerOf(i: number, j: number, k: number) {
    return new THREE.Vector3(
      this.origin.x + (i + 0.5) * this.cell,
      this.origin.y + (j + 0.5) * this.cell,
      this.origin.z + (k + 0.5) * this.cell,
    )
  }

  solidAt(p: THREE.Vector3) {
    return this.get(...this.cellOf(p)) !== EMPTY
  }

  /** Fill every cell whose center passes the test. */
  fill(test: (center: THREE.Vector3) => number) {
    for (let k = 0; k < this.nz; k++)
      for (let j = 0; j < this.ny; j++)
        for (let i = 0; i < this.nx; i++) this.cells[this.index(i, j, k)] = test(this.centerOf(i, j, k))
  }

  /** Where a straight line from `from` toward `dir` first meets solid ground, within `reach`. */
  cast(from: THREE.Vector3, dir: THREE.Vector3, reach: number): THREE.Vector3 | undefined {
    const p = from.clone()
    const step = dir.clone().normalize().multiplyScalar(this.cell / 4)
    for (let d = 0; d < reach; d += this.cell / 4) {
      p.add(step)
      if (this.solidAt(p)) return p
    }
  }

  /** Clear every cell within `radius` of a point, and remesh what changed. */
  crater(at: THREE.Vector3, radius: number) {
    this.around(at, radius, (i, j, k) => this.set(i, j, k, EMPTY))
  }

  /** Every cell within `radius` of a point, then the chunks it touched remeshed. */
  around(at: THREE.Vector3, radius: number, each: (i: number, j: number, k: number) => void) {
    const [ci, cj, ck] = this.cellOf(at)
    const r = Math.ceil(radius / this.cell)
    for (let k = ck - r; k <= ck + r; k++)
      for (let j = cj - r; j <= cj + r; j++)
        for (let i = ci - r; i <= ci + r; i++) if (this.centerOf(i, j, k).distanceTo(at) <= radius) each(i, j, k)
    this.remeshAround(ci, ck, r + 1)
  }

  remeshAround(ci: number, ck: number, r: number) {
    const seen = new Set<string>()
    for (let k = ck - r; k <= ck + r; k += 1)
      for (let i = ci - r; i <= ci + r; i += 1) {
        const key = `${Math.floor(i / CHUNK)},${Math.floor(k / CHUNK)}`
        if (seen.has(key)) continue
        seen.add(key)
        this.mesh(Math.floor(i / CHUNK), Math.floor(k / CHUNK))
      }
  }

  meshAll() {
    for (let ck = 0; ck * CHUNK < this.nz; ck++) for (let ci = 0; ci * CHUNK < this.nx; ci++) this.mesh(ci, ck)
  }

  /** March one chunk's cubes into flat-shaded triangles, each colored by what it's made of and which way it faces. */
  private mesh(ci: number, ck: number) {
    if (ci < 0 || ck < 0 || ci * CHUNK >= this.nx || ck * CHUNK >= this.nz) return
    const pos: number[] = []
    const col: number[] = []
    const corner = new Array<number>(8)
    const verts = new Array<THREE.Vector3>(12)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const n = new THREE.Vector3()
    const grad = new THREE.Vector3()
    for (let k = ck * CHUNK; k < Math.min((ck + 1) * CHUNK, this.nz - 1); k++)
      for (let i = ci * CHUNK; i < Math.min((ci + 1) * CHUNK, this.nx - 1); i++)
        for (let j = -1; j < this.ny; j++) {
          let index = 0
          let fort = false
          grad.set(0, 0, 0)
          for (let c = 0; c < 8; c++) {
            const [dx, dy, dz] = CORNERS[c]
            corner[c] = this.get(i + dx, j + dy, k + dz)
            if (corner[c] !== EMPTY) {
              index |= 1 << c
              if (corner[c] === FORT) fort = true
            }
            // points from the solid corners toward the empty ones: the way the surface faces
            const sign = corner[c] === EMPTY ? 1 : -1
            grad.x += sign * (dx - 0.5)
            grad.y += sign * (dy - 0.5)
            grad.z += sign * (dz - 0.5)
          }
          if (index === 0 || index === 255) continue
          const edges = EDGE[index]
          const base = this.centerOf(i, j, k)
          for (let e = 0; e < 12; e++) {
            if (!(edges & (1 << e))) continue
            const [p, q] = EDGES[e]
            verts[e] = new THREE.Vector3(
              base.x + ((CORNERS[p][0] + CORNERS[q][0]) / 2) * this.cell,
              base.y + ((CORNERS[p][1] + CORNERS[q][1]) / 2) * this.cell,
              base.z + ((CORNERS[p][2] + CORNERS[q][2]) / 2) * this.cell,
            )
          }
          for (let t = index * 16; TRI[t] !== -1; t += 3) {
            let v0 = verts[TRI[t]]
            const v1 = verts[TRI[t + 1]]
            let v2 = verts[TRI[t + 2]]
            n.crossVectors(a.subVectors(v1, v0), b.subVectors(v2, v0)).normalize()
            if (n.dot(grad) < 0) {
              ;[v0, v2] = [v2, v0]
              n.negate()
            }
            const center = v0.clone().add(v1).add(v2).divideScalar(3)
            const c = this.paint(n, center, fort ? FORT : EARTH)
            for (const v of [v0, v1, v2]) {
              pos.push(v.x, v.y, v.z)
              col.push(c.r, c.g, c.b)
            }
          }
        }
    const key = `${ci},${ck}`
    const old = this.chunks.get(key)
    if (old) {
      this.group.remove(old)
      old.geometry.dispose()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, this.material)
    this.chunks.set(key, m)
    this.group.add(m)
  }

  dispose() {
    for (const m of this.chunks.values()) m.geometry.dispose()
  }
}
