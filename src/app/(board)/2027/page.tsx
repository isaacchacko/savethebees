import { groups, pins, srcOf, themes as names, type Pin } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

// how tall a vh is in vw, on a 16:10 screen
const VH = 0.625

/**
 * Each theme is a pile of photos of its own, the piles spaced evenly on an ellipse around the
 * year, oldest theme at the top. Photos shrink so the biggest pile still fits its share.
 */
function layout() {
  const themes = groups.map((group) => ({ group, members: pins.filter((p) => p.group === group).reverse() })).filter((t) => t.members.length)
  const shape = (k: number) => ({ cols: Math.ceil(Math.sqrt(k * 1.4)), rows: Math.ceil(k / Math.ceil(Math.sqrt(k * 1.4))) })
  const widest = Math.max(...themes.map((t) => shape(t.members.length).cols))
  const tallest = Math.max(...themes.map((t) => shape(t.members.length).rows))
  // photos overlap their neighbors by a fifth, like a pile
  const step = 0.8
  const anchors = themes.map((_, i) => {
    // half a step off the top, so no pile's note runs off the page
    const angle = ((i + 0.5) / themes.length) * 2 * Math.PI - Math.PI / 2
    return { x: 50 + 36 * Math.cos(angle), y: 50 + 31 * Math.sin(angle) }
  })
  // in vw, how close the two nearest piles sit; no pile may be wider or taller than that
  const gap = Math.min(...anchors.map((a, i) => {
    const b = anchors[(i + 1) % anchors.length]
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * VH)
  }))
  const photo = Math.min(
    12,
    (gap * 0.9) / (widest * step + 0.2),
    (gap * 0.9) / ((tallest * step + 0.2) * 1.3),
    (30 * VH) / ((tallest * step + 0.2) * 1.3),
  )
  const placed = new Map<Pin, { x: number; y: number; size: number }>()
  const labels = themes.map(({ group, members }, i) => {
    const at = anchors[i]
    // the themes Isaac has put into words get full size; the rest wait smaller
    const size = names[group].note ? photo : photo * 0.75
    const { cols, rows } = shape(members.length)
    members.forEach((p, j) => {
      const [r, c] = [Math.floor(j / cols), j % cols]
      const inRow = r === rows - 1 ? members.length - r * cols : cols
      placed.set(p, {
        size,
        x: at.x + (c - (inRow - 1) / 2) * size * step,
        y: at.y + ((r - (rows - 1) / 2) * size * step * 1.3) / VH,
      })
    })
    return { group, x: at.x, y: at.y - ((rows * step + 0.3) * size * 1.3) / 2 / VH - 0.5 }
  })
  return { photo, placed, labels }
}

export default function Board() {
  const { placed, labels } = layout()
  return (
    <main>
      <h1>2027</h1>
      <ul className="pins">
        {/* grouped in the markup too, so the phone columns keep the themes together */}
        {[...pins].sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group)).map((p) => {
          const cell = placed.get(p)!
          const style = {
            "--x": `${cell.x + (unit(p.id, 1) - 0.5) * 1.5}%`,
            "--y": `${cell.y + (unit(p.id, 2) - 0.5) * 2}%`,
            "--tilt": `${(unit(p.id, 3) - 0.5) * 14}deg`,
            "--photo": `${cell.size}vw`,
          } as React.CSSProperties
          return (
            <li key={p.id} data-group={p.group} style={style}>
              <img src={srcOf(p.img)} alt={p.alt} />
            </li>
          )
        })}
      </ul>
      {labels.map((l) => (
        <span key={l.group} className="label" style={{ "--x": `${l.x}%`, "--y": `${l.y}%` } as React.CSSProperties}>
          <strong>{names[l.group].label}</strong>
          {names[l.group].note && <small>{names[l.group].note}</small>}
        </span>
      ))}
    </main>
  )
}
