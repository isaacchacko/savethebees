/**
 * Paths across the ground's surface. A column of the terrain is somewhere to
 * stand at its top; a unit can step to a neighbor up or down one cell, and no
 * more, so a wall two cells tall or a pit two cells deep stops it. A wide unit
 * needs every column within its clearance to be standable at about the same
 * height, so a gap that lets a soldier through can still stop a tank.
 */
import { Terrain } from "./world.ts"

/** A small binary heap of cell indices, ordered by a score. */
class Heap {
  private items: number[] = []
  private scores: number[] = []
  get size() {
    return this.items.length
  }
  push(item: number, score: number) {
    this.items.push(item)
    this.scores.push(score)
    let i = this.items.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (this.scores[up] <= this.scores[i]) break
      this.swap(i, up)
      i = up
    }
  }
  pop() {
    const top = this.items[0]
    const lastItem = this.items.pop()!
    const lastScore = this.scores.pop()!
    if (this.items.length) {
      this.items[0] = lastItem
      this.scores[0] = lastScore
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < this.items.length && this.scores[l] < this.scores[m]) m = l
        if (r < this.items.length && this.scores[r] < this.scores[m]) m = r
        if (m === i) break
        this.swap(i, m)
        i = m
      }
    }
    return top
  }
  private swap(a: number, b: number) {
    ;[this.items[a], this.items[b]] = [this.items[b], this.items[a]]
    ;[this.scores[a], this.scores[b]] = [this.scores[b], this.scores[a]]
  }
}

export class Nav {
  private terrain: Terrain
  /** the top solid cell of each column, refreshed when the terrain changes */
  private tops: Int16Array
  private version = -1
  /** per clearance, whether each column can be stood on; filled in as asked for */
  private standable = new Map<number, Uint8Array>()

  constructor(terrain: Terrain) {
    this.terrain = terrain
    this.tops = new Int16Array(terrain.nx * terrain.nz)
  }

  private refresh() {
    if (this.version === this.terrain.version) return
    const t = this.terrain
    for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) this.tops[k * t.nx + i] = t.top(i, k)
    this.standable.clear()
    this.version = t.version
  }

  top(i: number, k: number) {
    this.refresh()
    return this.tops[k * this.terrain.nx + i]
  }

  /** Whether a unit with this clearance, in cells, can stand on column (i, k). */
  canStand(i: number, k: number, clearance: number) {
    this.refresh()
    const t = this.terrain
    let map = this.standable.get(clearance)
    if (!map) {
      map = new Uint8Array(t.nx * t.nz).fill(2)
      this.standable.set(clearance, map)
    }
    const at = k * t.nx + i
    if (map[at] === 2) {
      let ok = true
      const h = this.tops[at]
      for (let dk = -clearance; dk <= clearance && ok; dk++)
        for (let di = -clearance; di <= clearance && ok; di++) {
          const ii = i + di
          const kk = k + dk
          if (ii < 0 || kk < 0 || ii >= t.nx || kk >= t.nz) ok = false
          else if (Math.abs(this.tops[kk * t.nx + ii] - h) > 1) ok = false
        }
      map[at] = ok ? 1 : 0
    }
    return map[at] === 1
  }

  /** Columns from a start point to a goal, as world points on the surface, by A*. Ends at the nearest reachable column if the goal can't be reached. */
  path(from: { x: number; z: number }, to: { x: number; z: number }, clearance: number, budget = 8000): { x: number; y: number; z: number }[] {
    this.refresh()
    const t = this.terrain
    const [si, , sk] = t.cellOf(from.x, 0, from.z)
    const [gi, , gk] = t.cellOf(to.x, 0, to.z)
    const inside = (i: number, k: number) => i >= 0 && k >= 0 && i < t.nx && k < t.nz
    if (!inside(si, sk)) return []
    const goalI = Math.min(Math.max(gi, 0), t.nx - 1)
    const goalK = Math.min(Math.max(gk, 0), t.nz - 1)
    const start = sk * t.nx + si
    const goal = goalK * t.nx + goalI
    const guess = (c: number) => {
      const dx = Math.abs((c % t.nx) - goalI)
      const dz = Math.abs(Math.floor(c / t.nx) - goalK)
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
    }
    const cost = new Map<number, number>([[start, 0]])
    const came = new Map<number, number>()
    const open = new Heap()
    open.push(start, guess(start))
    let best = start
    let bestGuess = guess(start)
    for (let n = 0; open.size && n < budget; n++) {
      const c = open.pop()
      if (c === goal) {
        best = c
        break
      }
      const g = guess(c)
      if (g < bestGuess) {
        bestGuess = g
        best = c
      }
      const i0 = c % t.nx
      const k0 = Math.floor(c / t.nx)
      const h0 = this.tops[c]
      for (let dk = -1; dk <= 1; dk++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dk) continue
          const i = i0 + di
          const k = k0 + dk
          if (!inside(i, k)) continue
          const nb = k * t.nx + i
          if (Math.abs(this.tops[nb] - h0) > 1 || !this.canStand(i, k, clearance)) continue
          // no cutting a corner past something it couldn't stand on
          if (di && dk) {
            const side = (si: number, sk: number) => this.canStand(si, sk, clearance) && Math.abs(this.tops[sk * t.nx + si] - h0) <= 1
            if (!side(i, k0) || !side(i0, k)) continue
          }
          const climb = this.tops[nb] !== h0 ? 0.5 : 0
          const next = cost.get(c)! + (di && dk ? 1.414 : 1) + climb
          if (next < (cost.get(nb) ?? Infinity)) {
            cost.set(nb, next)
            came.set(nb, c)
            open.push(nb, next + guess(nb))
          }
        }
    }
    const cells: number[] = []
    for (let c = best; c !== start; c = came.get(c)!) {
      cells.unshift(c)
      if (!came.has(c)) break
    }
    return cells.map((c) => {
      const i = c % t.nx
      const k = Math.floor(c / t.nx)
      const p = t.centerOf(i, this.tops[c], k)
      return { x: p.x, y: p.y + t.cell / 2, z: p.z }
    })
  }
}
