// Drawn rather than typed, so they sit dead center in their buttons whatever the font.
const props = { viewBox: "0 0 16 16", width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 2, "aria-hidden": true } as const

export const ChevronLeft = () => (
  <svg {...props}>
    <path d="M10 3 5 8l5 5" />
  </svg>
)

export const ChevronRight = () => (
  <svg {...props}>
    <path d="m6 3 5 5-5 5" />
  </svg>
)

export const Cross = () => (
  <svg {...props}>
    <path d="m3 3 10 10M13 3 3 13" />
  </svg>
)
