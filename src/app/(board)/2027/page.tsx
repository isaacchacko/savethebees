import Garden, { type Cubby } from "./Garden"
import { groups, pins, srcOf, themes as names } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

// the wall, in px before it is scaled to the screen
const W = 1600
const H = 1000

const shape = (k: number) => {
  const cols = Math.ceil(Math.sqrt(k * 1.4))
  return { cols, rows: Math.ceil(k / cols) }
}

/**
 * One cubby per theme, cut into the wall on an ellipse around the year. The themes Isaac has
 * put into words get full size, the rest three quarters; no cubby is wider than the gap to the
 * next one. Each cubby's photos are piled on its back face under its name.
 */
function cubbies(): Cubby[] {
  const themes = groups.map((group) => ({ group, members: pins.filter((p) => p.group === group).reverse() })).filter((t) => t.members.length)
  const anchors = themes.map((_, i) => {
    const angle = ((i + 0.5) / themes.length) * 2 * Math.PI - Math.PI / 2
    return { x: W / 2 + W * 0.36 * Math.cos(angle), y: H / 2 + H * 0.32 * Math.sin(angle) }
  })
  const gap = Math.min(
    ...anchors.map((a, i) => {
      const b = anchors[(i + 1) % anchors.length]
      return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) / 0.8)
    }),
  )
  const full = Math.min(gap * 0.82, 360)
  return themes.map(({ group, members }, i) => {
    const w = names[group].note ? full : full * 0.75
    const h = w * 0.8
    const pad = w * 0.06
    const header = h * 0.26
    const { cols, rows } = shape(members.length)
    const step = 0.8
    const size = Math.min((w - pad * 2) / (cols * step + 0.2), (h - header - pad * 2) / ((rows * step + 0.2) * 1.3))
    return {
      group,
      label: names[group].label,
      note: names[group].note,
      x: anchors[i].x - w / 2,
      y: anchors[i].y - h / 2,
      w,
      h,
      depth: h * 0.6,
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
  })
}

export default function Board() {
  return <Garden width={W} height={H} cubbies={cubbies()} />
}
