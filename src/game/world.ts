/**
 * The ground: a 3D grid of cells that are empty, earth, or an engineer's
 * fortification. Its surface is marched between cell centers, so each step in
 * the grid is a slope; the engine builds colliders from that surface and the
 * screen draws it. Craters clear cells and fortifying fills them, and both
 * mark the chunks they touched for a rebuild.
 */
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js"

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

export const CHUNK = 16

export interface ChunkMesh {
  ci: number
  ck: number
  /** three numbers a vertex, three vertices a triangle, wound to face out of the ground */
  positions: Float32Array
  /** what each triangle is made of: EARTH or FORT */
  fills: Uint8Array
}

export class Terrain {
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly cell: number
  readonly origin: { x: number; y: number; z: number }
  readonly cells: Uint8Array
  /** bumped whenever a cell changes */
  version = 0
  /** chunks whose surface has to be marched again, as "ci,ck" */
  readonly dirty = new Set<string>()

  constructor(origin: { x: number; y: number; z: number }, size: { x: number; y: number; z: number }, cell: number) {
    this.origin = origin
    this.cell = cell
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

  /** Change a cell, and mark its chunk, and a neighbor's if it sits on the seam, for a rebuild. */
  set(i: number, j: number, k: number, fill: number) {
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return false
    const at = this.index(i, j, k)
    if (this.cells[at] === fill) return false
    this.cells[at] = fill
    this.version++
    for (const di of [-1, 0]) for (const dk of [-1, 0]) this.dirty.add(`${Math.floor((i + di) / CHUNK)},${Math.floor((k + dk) / CHUNK)}`)
    return true
  }

  cellOf(x: number, y: number, z: number): [number, number, number] {
    return [
      Math.floor((x - this.origin.x) / this.cell),
      Math.floor((y - this.origin.y) / this.cell),
      Math.floor((z - this.origin.z) / this.cell),
    ]
  }

  centerOf(i: number, j: number, k: number) {
    return {
      x: this.origin.x + (i + 0.5) * this.cell,
      y: this.origin.y + (j + 0.5) * this.cell,
      z: this.origin.z + (k + 0.5) * this.cell,
    }
  }

  solidAt(x: number, y: number, z: number) {
    return this.get(...this.cellOf(x, y, z)) !== EMPTY
  }

  /** Fill every cell from what its center should hold. */
  fill(test: (x: number, y: number, z: number) => number) {
    for (let k = 0; k < this.nz; k++)
      for (let j = 0; j < this.ny; j++)
        for (let i = 0; i < this.nx; i++) {
          const c = this.centerOf(i, j, k)
          this.cells[this.index(i, j, k)] = test(c.x, c.y, c.z)
        }
    this.version++
    for (let ck = 0; ck * CHUNK < this.nz; ck++) for (let ci = 0; ci * CHUNK < this.nx; ci++) this.dirty.add(`${ci},${ck}`)
  }

  /** The index of the top solid cell in a column, or -1 if it's empty all the way down. */
  top(i: number, k: number) {
    for (let j = this.ny - 1; j >= 0; j--) if (this.get(i, j, k) !== EMPTY) return j
    return -1
  }

  /** The index of the top earth cell in a column, ignoring any wall built on it, or -1 if there's none. */
  ground(i: number, k: number) {
    for (let j = this.ny - 1; j >= 0; j--) if (this.get(i, j, k) === EARTH) return j
    return -1
  }

  /** The height of the ground's surface over a point. */
  surface(x: number, z: number) {
    const [i, , k] = this.cellOf(x, 0, z)
    return this.origin.y + (this.top(i, k) + 1) * this.cell
  }

  /** Every cell whose center lies within `r` of a point; returns how many changed. */
  sphere(x: number, y: number, z: number, r: number, fill: (old: number, j: number) => number) {
    const [ci, cj, ck] = this.cellOf(x, y, z)
    const n = Math.ceil(r / this.cell)
    let changed = 0
    for (let k = ck - n; k <= ck + n; k++)
      for (let j = cj - n; j <= cj + n; j++)
        for (let i = ci - n; i <= ci + n; i++) {
          if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) continue
          const c = this.centerOf(i, j, k)
          if (Math.hypot(c.x - x, c.y - y, c.z - z) > r) continue
          if (this.set(i, j, k, fill(this.cells[this.index(i, j, k)], j))) changed++
        }
    return changed
  }

  /** March one chunk's cubes into triangles. */
  mesh(ci: number, ck: number): ChunkMesh {
    const pos: number[] = []
    const fills: number[] = []
    const corner = new Array<number>(8)
    const verts = new Array<number[]>(12)
    for (let k = ck * CHUNK; k < Math.min((ck + 1) * CHUNK, this.nz - 1); k++) {
      for (let i = ci * CHUNK; i < Math.min((ci + 1) * CHUNK, this.nx - 1); i++)
        for (let j = -1; j < this.ny; j++) {
          let index = 0
          let fort = false
          let gx = 0
          let gy = 0
          let gz = 0
          for (let c = 0; c < 8; c++) {
            const [dx, dy, dz] = CORNERS[c]
            corner[c] = this.get(i + dx, j + dy, k + dz)
            if (corner[c] !== EMPTY) {
              index |= 1 << c
              if (corner[c] === FORT) fort = true
            }
            // from the solid corners toward the empty ones: the way the surface faces
            const sign = corner[c] === EMPTY ? 1 : -1
            gx += sign * (dx - 0.5)
            gy += sign * (dy - 0.5)
            gz += sign * (dz - 0.5)
          }
          if (index === 0 || index === 255) continue
          const base = this.centerOf(i, j, k)
          const edges = EDGE[index]
          for (let e = 0; e < 12; e++) {
            if (!(edges & (1 << e))) continue
            const [p, q] = EDGES[e]
            verts[e] = [
              base.x + ((CORNERS[p][0] + CORNERS[q][0]) / 2) * this.cell,
              base.y + ((CORNERS[p][1] + CORNERS[q][1]) / 2) * this.cell,
              base.z + ((CORNERS[p][2] + CORNERS[q][2]) / 2) * this.cell,
            ]
          }
          for (let t = index * 16; TRI[t] !== -1; t += 3) {
            let a = verts[TRI[t]]
            const b = verts[TRI[t + 1]]
            let c = verts[TRI[t + 2]]
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
            const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
            // wind every triangle to face out of the ground
            if (nx * gx + ny * gy + nz * gz < 0) [a, c] = [c, a]
            pos.push(...a, ...b, ...c)
            fills.push(fort ? FORT : EARTH)
          }
        }
    }
    return { ci, ck, positions: new Float32Array(pos), fills: new Uint8Array(fills) }
  }

  /** The chunks marked for a rebuild, marched, and the marks cleared. */
  takeDirty(): ChunkMesh[] {
    const out: ChunkMesh[] = []
    for (const key of this.dirty) {
      const [ci, ck] = key.split(",").map(Number)
      if (ci < 0 || ck < 0 || ci * CHUNK >= this.nx || ck * CHUNK >= this.nz) continue
      out.push(this.mesh(ci, ck))
    }
    this.dirty.clear()
    return out
  }
}
