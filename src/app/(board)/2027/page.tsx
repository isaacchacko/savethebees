import { groups, pins, srcOf, themes as names } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

// the sheet, in px; exported as an image at this size times the device scale
const W = 1600
const H = 1000

const shape = (k: number) => {
  const cols = Math.ceil(Math.sqrt(k * 1.4))
  return { cols, rows: Math.ceil(k / cols) }
}

/**
 * Each theme is a pile of photos, the piles spaced evenly on an ellipse around the year. The
 * themes Isaac has put into words get full size, the rest three quarters, and no pile is wider
 * or taller than the gap to its neighbor.
 */
function layout() {
  const themes = groups.map((group) => ({ group, members: pins.filter((p) => p.group === group).reverse() })).filter((t) => t.members.length)
  const anchors = themes.map((_, i) => {
    const angle = ((i + 0.5) / themes.length) * 2 * Math.PI - Math.PI / 2
    return { x: W / 2 + W * 0.37 * Math.cos(angle), y: H / 2 + H * 0.35 * Math.sin(angle) }
  })
  const gap = Math.min(
    ...anchors.map((a, i) => {
      const b = anchors[(i + 1) % anchors.length]
      return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    }),
  )
  // photos overlap their neighbors by a fifth, like a pile
  const step = 0.8
  const widest = Math.max(...themes.map((t) => shape(t.members.length).cols))
  const tallest = Math.max(...themes.map((t) => shape(t.members.length).rows))
  const photo = Math.min((gap * 1.15) / (widest * step + 0.2), (gap * 0.95) / ((tallest * step + 0.2) * 1.25))
  return themes.map(({ group, members }, i) => {
    const at = anchors[i]
    const size = names[group].note ? photo : photo * 0.75
    const { cols, rows } = shape(members.length)
    return {
      group,
      ...names[group],
      x: at.x,
      top: at.y - ((rows * step + 0.2) * size * 1.25) / 2,
      photos: members.map((p, j) => {
        const [r, c] = [Math.floor(j / cols), j % cols]
        const inRow = r === rows - 1 ? members.length - r * cols : cols
        return {
          ...p,
          size,
          x: at.x + (c - (inRow - 1) / 2) * size * step + (unit(p.id, 1) - 0.5) * size * 0.1,
          y: at.y + (r - (rows - 1) / 2) * size * step * 1.25 + (unit(p.id, 2) - 0.5) * size * 0.1,
          tilt: (unit(p.id, 3) - 0.5) * 6,
        }
      }),
    }
  })
}

export default function Board() {
  const piles = layout()
  return (
    <main className="sheet" style={{ width: W, height: H }}>
      <h1>2027</h1>
      {piles.map((pile) => (
        <section key={pile.group}>
          <header style={{ left: pile.x, top: pile.top }}>
            <strong>{pile.label}</strong>
            {pile.note && <small>{pile.note}</small>}
          </header>
          {pile.photos.map((p) => (
            <img
              key={p.id}
              src={srcOf(p.img)}
              alt={p.alt}
              style={{ left: p.x, top: p.y, width: p.size, "--tilt": `${p.tilt}deg` } as React.CSSProperties}
            />
          ))}
        </section>
      ))}
    </main>
  )
}
