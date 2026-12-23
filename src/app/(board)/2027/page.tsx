import { pins, srcOf } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

/** n points spaced evenly by distance along an ellipse, in percent of the page, the first at the top. */
function ring(n: number, rx = 41, ry = 32) {
  const steps = 720
  const at = (k: number) => {
    const a = (k / steps) * 2 * Math.PI - Math.PI / 2
    return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a) }
  }
  const lengths = [0]
  for (let k = 1; k <= steps; k++) {
    const [p, q] = [at(k - 1), at(k)]
    // percent of width counts more than percent of height on a 16:10 screen
    lengths.push(lengths[k - 1] + Math.hypot((q.x - p.x) * 1.6, q.y - p.y))
  }
  return Array.from({ length: n }, (_, i) => {
    const target = (i / n) * lengths[steps]
    return at(lengths.findIndex((l) => l >= target))
  })
}

export default function Board() {
  const spots = ring(pins.length)
  return (
    <main>
      <h1>2027</h1>
      <ul className="pins" style={{ "--scale": Math.min(1, Math.sqrt(6 / pins.length)) } as React.CSSProperties}>
        {pins.map((p, i) => {
          // oldest pin at the top, with a little jitter
          const spot = spots[pins.length - 1 - i]
          const style = {
            "--x": `${spot.x + (unit(p.id, 1) - 0.5) * 4}%`,
            "--y": `${spot.y + (unit(p.id, 2) - 0.5) * 4}%`,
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
