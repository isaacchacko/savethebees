"use client"

import { useEffect, useRef } from "react"

const CELL = 12
/** ms per generation */
const TICK = 110

/** A glider headed up and to the right, as rows of live cells. */
const GLIDER = ["###", "..#", ".#."]

/**
 * Conway's Game of Life behind the page, on a board that wraps at its edges.
 * It starts with one glider at the bottom middle, flying off to the top right.
 */
export default function Life() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = canvas.current!
    const ctx = cv.getContext("2d")!
    let cols = 0
    let rows = 0
    let cells = new Uint8Array(0)

    const size = () => {
      const [oldCols, oldRows, old] = [cols, rows, cells]
      cols = Math.ceil(innerWidth / CELL)
      rows = Math.ceil(innerHeight / CELL)
      cells = new Uint8Array(cols * rows)
      for (let y = 0; y < Math.min(rows, oldRows); y++)
        for (let x = 0; x < Math.min(cols, oldCols); x++) cells[y * cols + x] = old[y * oldCols + x]
      const dpr = devicePixelRatio || 1
      cv.width = innerWidth * dpr
      cv.height = innerHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const step = () => {
      const next = new Uint8Array(cols * rows)
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let n = 0
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++)
              if (dx || dy) n += cells[((y + dy + rows) % rows) * cols + ((x + dx + cols) % cols)]
          const i = y * cols + x
          next[i] = n === 3 || (n === 2 && cells[i]) ? 1 : 0
        }
      }
      cells = next
    }

    const draw = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      ctx.fillStyle = "#ffffff40"
      for (let i = 0; i < cells.length; i++)
        if (cells[i]) ctx.fillRect((i % cols) * CELL, Math.floor(i / cols) * CELL, CELL - 1, CELL - 1)
    }

    size()
    const [left, top] = [Math.floor(cols / 2) - 1, rows - GLIDER.length - 2]
    GLIDER.forEach((row, y) => [...row].forEach((c, x) => (cells[(top + y) * cols + left + x] = c === "#" ? 1 : 0)))
    draw()

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    let frame = 0
    let last = performance.now()
    const loop = (now: number) => {
      if (now - last >= TICK) {
        last = now
        step()
        draw()
      }
      frame = requestAnimationFrame(loop)
    }
    if (!still) frame = requestAnimationFrame(loop)
    const resize = () => {
      size()
      draw()
    }
    addEventListener("resize", resize)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener("resize", resize)
    }
  }, [])

  return <canvas ref={canvas} className="life" aria-hidden />
}
