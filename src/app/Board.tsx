/** Half a tile's width and height on screen; a tile is a 2:1 diamond. */
const W = 32
const H = 16

type Fill = "white" | "black" | "dither" | "hatch"
type Team = "black" | "hatch"

/** A point on the board, x and y in tiles and z in cube heights, on screen. */
const at = (x: number, y: number, z: number) => [(x - y) * W, (x + y) * H - z * 2 * H]

const poly = (...pts: number[][]) => pts.map((p) => p.join(",")).join(" ")

const paint = (f: Fill) => (f === "white" || f === "black" ? f : `url(#${f})`)

interface Box {
  x: number
  y: number
  z: number
  a: number
  b: number
  c: number
  top: Fill
}

/** A box's three faces we can see: the top, the side facing down-left, and the side facing down-right. */
function Cube({ x, y, z, a, b, c, top }: Box) {
  return (
    <g>
      <polygon points={poly(at(x, y + b, z), at(x + a, y + b, z), at(x + a, y + b, z + c), at(x, y + b, z + c))} fill="white" />
      <polygon points={poly(at(x + a, y, z), at(x + a, y + b, z), at(x + a, y + b, z + c), at(x + a, y, z + c))} fill={paint("dither")} />
      <polygon points={poly(at(x, y, z + c), at(x + a, y, z + c), at(x + a, y + b, z + c), at(x, y + b, z + c))} fill={paint(top)} />
    </g>
  )
}

/** The boxes that make each piece, on a tile at its origin. */
type Part = Omit<Box, "x" | "y"> & { dx?: number; dy?: number }

/** The boxes that make each piece, from its corner; a barrel points toward +x, down-right. */
const SHAPES: Record<string, (t: Fill) => Part[]> = {
  marine: (t) => [
    { z: 0, a: 0.5, b: 0.5, c: 0.5, top: t },
    { dx: 0.5, dy: 0.2, z: 0.28, a: 0.35, b: 0.1, c: 0.1, top: "black" },
  ],
  engineer: (t) => [
    { z: 0, a: 0.5, b: 0.5, c: 0.5, top: t },
    { z: 0.5, a: 0.08, b: 0.08, c: 0.5, top: "black" },
    { z: 1.0, a: 0.6, b: 0.08, c: 0.06, top: "black" },
    { dx: 0.52, z: 0.72, a: 0.05, b: 0.05, c: 0.28, top: "black" },
  ],
  scarab: (t) => [
    { z: 0, a: 0.8, b: 0.8, c: 0.28, top: t },
    { dx: 0.2, dy: 0.2, z: 0.28, a: 0.4, b: 0.4, c: 0.22, top: t },
    { dx: 0.6, dy: 0.34, z: 0.36, a: 0.6, b: 0.12, c: 0.12, top: "black" },
  ],
  medic: (t) => [
    { z: 0, a: 0.5, b: 0.5, c: 0.5, top: t },
    { dx: 0.2, dy: 0.06, z: 0.5, a: 0.1, b: 0.38, c: 0.03, top: "white" },
    { dx: 0.06, dy: 0.2, z: 0.5, a: 0.38, b: 0.1, c: 0.03, top: "white" },
    { dx: 0.42, dy: 0.02, z: 0.5, a: 0.05, b: 0.05, c: 0.6, top: "black" },
  ],
  wall: () => [{ z: 0, a: 1, b: 1, c: 0.7, top: "white" }],
  turret: (t) => [
    { dx: 0.12, dy: 0.12, z: 0, a: 0.16, b: 0.16, c: 0.4, top: "black" },
    { z: 0.4, a: 0.4, b: 0.4, c: 0.3, top: t },
    { dx: 0.4, dy: 0.16, z: 0.5, a: 0.3, b: 0.08, c: 0.08, top: "black" },
  ],
}

/** How far each piece's boxes sit in from its tile's corner, to center it. */
const INSET: Record<string, number> = { marine: 0.25, engineer: 0.25, scarab: 0.1, medic: 0.25, wall: 0, turret: 0.3 }

interface Piece {
  kind: keyof typeof SHAPES
  x: number
  y: number
  team: Team
}

const PIECES: Piece[] = [
  { kind: "wall", x: 4, y: 1, team: "black" },
  { kind: "wall", x: 4, y: 2, team: "black" },
  { kind: "wall", x: 4, y: 3, team: "black" },
  { kind: "turret", x: 3, y: 2, team: "black" },
  { kind: "engineer", x: 3, y: 4, team: "black" },
  { kind: "marine", x: 1, y: 2, team: "black" },
  { kind: "medic", x: 0, y: 5, team: "black" },
  { kind: "scarab", x: 6, y: 3, team: "hatch" },
  { kind: "marine", x: 6, y: 0, team: "hatch" },
  { kind: "marine", x: 5, y: 6, team: "hatch" },
  { kind: "medic", x: 7, y: 6, team: "hatch" },
]

const SIZE = 8

/** The board in one-bit isometric, two sides facing off across an engineer's wall. */
export default function Board() {
  const left = at(0, SIZE, 0)[0] - 4
  const right = at(SIZE, 0, 0)[0] + 4
  const top = at(0, 0, 1.4)[1]
  const bottom = at(SIZE, SIZE, 0)[1] + 4
  const ordered = [...PIECES].sort((p, q) => p.x + p.y - (q.x + q.y) || p.x - q.x)
  return (
    <svg className="board" viewBox={`${left} ${top} ${right - left} ${bottom - top}`} role="img" aria-label="Two sides on the board">
      <defs>
        <pattern id="dither" width="2" height="2" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill="white" />
          <rect width="1" height="1" fill="black" />
          <rect x="1" y="1" width="1" height="1" fill="black" />
        </pattern>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" fill="white" />
          <path d="M0 4L4 0" stroke="black" strokeWidth="1.2" />
        </pattern>
      </defs>
      <g className="board-tiles">
        {Array.from({ length: SIZE * SIZE }, (_, i) => {
          const x = i % SIZE
          const y = Math.floor(i / SIZE)
          return <polygon key={i} points={poly(at(x, y, 0), at(x + 1, y, 0), at(x + 1, y + 1, 0), at(x, y + 1, 0))} />
        })}
      </g>
      {ordered.map((p, i) => {
        const [cx, cy] = at(p.x + 0.5, p.y + 0.5, 0)
        return (
          <g key={i} className={`piece piece-${p.kind}`} style={{ animationDelay: `${(i % 5) * -0.37}s` }}>
            {p.kind === "medic" && (
              <g className="shout">
                <ellipse cx={cx} cy={cy} rx={W * 2.2} ry={H * 2.2} />
                <ellipse cx={cx} cy={cy} rx={W * 2.2} ry={H * 2.2} />
              </g>
            )}
            {SHAPES[p.kind](p.team).map(({ dx = 0, dy = 0, ...b }, j) => (
              <Cube key={j} x={p.x + INSET[p.kind] + dx} y={p.y + INSET[p.kind] + dy} {...b} />
            ))}
          </g>
        )
      })}
    </svg>
  )
}
