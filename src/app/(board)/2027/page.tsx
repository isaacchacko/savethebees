import { pins, srcOf } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

// in vw on a 16:10 screen; the year's box, and how tall a vh is
const VH = 0.625
const YEAR = { w: 30, h: 12 }

/**
 * The coarsest grid that holds n photos with the year's cells left empty, and its cells
 * nearest the year first, so the board grows out from the middle and gets finer as it fills.
 */
function layout(n: number) {
  for (let rows = 3; ; rows++) {
    const cols = Math.round(rows * 1.6)
    const cell = { w: 100 / cols, h: (100 / rows) * VH }
    const photo = Math.min(cell.w * 0.82, (cell.h * 0.82) / 1.3)
    const cells = []
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const dx = (c + 0.5) * cell.w - 50
        const dy = ((r + 0.5) / rows) * 100 * VH - 50 * VH
        const clear = Math.abs(dx) > YEAR.w / 2 + photo / 2 || Math.abs(dy) > YEAR.h / 2 + (photo * 1.3) / 2
        if (clear) cells.push({ x: ((c + 0.5) / cols) * 100, y: ((r + 0.5) / rows) * 100, d: Math.hypot(dx, dy) })
      }
    if (cells.length >= n) return { photo, cells: cells.sort((a, b) => a.d - b.d) }
  }
}

export default function Board() {
  const { photo, cells } = layout(pins.length)
  return (
    <main>
      <h1>2027</h1>
      <ul className="pins" style={{ "--photo": `${photo}vw` } as React.CSSProperties}>
        {pins.map((p, i) => {
          // oldest pin nearest the year, with a little jitter
          const cell = cells[pins.length - 1 - i]
          const style = {
            "--x": `${cell.x + (unit(p.id, 1) - 0.5) * 2}%`,
            "--y": `${cell.y + (unit(p.id, 2) - 0.5) * 3}%`,
            "--tilt": `${(unit(p.id, 3) - 0.5) * 14}deg`,
          } as React.CSSProperties
          return (
            <li key={p.id} style={style}>
              <img src={srcOf(p.img)} alt={p.alt} />
            </li>
          )
        })}
      </ul>
    </main>
  )
}
