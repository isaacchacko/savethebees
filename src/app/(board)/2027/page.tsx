import Garden, { type Cubby, type Wall } from "./Garden"
import { groups, pins, srcOf, themes as names, type Group, type Pin } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

// each wall of the corner, in px before it is scaled to the screen
const W = 1100
const H = 1000

const shape = (k: number) => {
  const cols = Math.ceil(Math.sqrt(k * 1.4))
  return { cols, rows: Math.ceil(k / cols) }
}

/**
 * One cubby per theme, the first half on the left wall and the rest on the right, in up to two
 * rows above the year. The themes Isaac has put into words get full size, the rest three
 * quarters. Each cubby's photos are piled on its back face under its name.
 */
function walls(): Wall[] {
  const themes = groups.map((group) => ({ group, members: pins.filter((p) => p.group === group).reverse() })).filter((t) => t.members.length)
  const half = Math.ceil(themes.length / 2)
  return (["left", "right"] as const).map((side) => {
    const mine = side === "left" ? themes.slice(0, half) : themes.slice(half)
    const rows = mine.length > 2 ? 2 : 1
    const cols = Math.ceil(mine.length / rows)
    // keep clear of the seam and the outer edge, and of the year standing at the foot of the corner
    const area = { x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.62 }
    const cell = { w: area.w / cols, h: area.h / rows }
    const full = Math.min(cell.w * 0.84, (cell.h * 0.84) / 0.8)
    // the left wall's first theme sits by the seam, so the order reads round the corner
    const order = side === "left" ? [...mine].reverse() : mine
    const cubbies = order.map(({ group, members }, i) => {
      const [r, c] = [Math.floor(i / cols), i % cols]
      const inRow = r === rows - 1 ? order.length - r * cols : cols
      const w = names[group].note ? full : full * 0.75
      const h = w * 0.8
      const cx = area.x + area.w / 2 + (c - (inRow - 1) / 2) * cell.w
      const cy = area.y + (r + 0.5) * cell.h
      return { ...cubby(group, members, w, h), x: cx - w / 2, y: cy - h / 2 }
    })
    return { side, width: W, height: H, cubbies }
  })
}

function cubby(group: Group, members: Pin[], w: number, h: number): Omit<Cubby, "x" | "y"> {
  const pad = w * 0.06
  const header = h * 0.26
  const { cols, rows } = shape(members.length)
  const step = 0.8
  const size = Math.min((w - pad * 2) / (cols * step + 0.2), (h - header - pad * 2) / ((rows * step + 0.2) * 1.3))
  return {
    group,
    label: names[group].label,
    note: names[group].note,
    w,
    h,
    depth: h * 0.45,
    photos: members.map((p, j) => {
      const [r, c] = [Math.floor(j / cols), j % cols]
      const inRow = r === rows - 1 ? members.length - r * cols : cols
      return {
        id: p.id,
        src: srcOf(p.img),
        alt: p.alt,
        size,
        x: w / 2 + (c - (inRow - 1) / 2) * size * step + (unit(p.id, 1) - 0.5) * size * 0.1,
        y: header + (h - header) / 2 + (r - (rows - 1) / 2) * size * step * 1.3 + (unit(p.id, 2) - 0.5) * size * 0.1,
        tilt: (unit(p.id, 3) - 0.5) * 14,
      }
    }),
  }
}

export default function Board() {
  return <Garden walls={walls()} />
}
