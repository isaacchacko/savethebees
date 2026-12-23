import { pins, srcOf } from "./pins"

/** A stable number in [0, 1) from a pin id, so each photo keeps its tilt between builds. */
const unit = (id: string, salt: number) => {
  let h = salt
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

export default function Board() {
  return (
    <main>
      <h1>2027</h1>
      <ul className="pins">
        {pins.map((p, i) => {
          // around the year in an ellipse, oldest pin at the top, with a little jitter
          const angle = ((pins.length - 1 - i) / pins.length) * 2 * Math.PI - Math.PI / 2
          const style = {
            "--x": `${50 + 38 * Math.cos(angle) + (unit(p.id, 1) - 0.5) * 6}%`,
            "--y": `${50 + 32 * Math.sin(angle) + (unit(p.id, 2) - 0.5) * 6}%`,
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
