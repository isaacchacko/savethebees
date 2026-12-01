"use client"

import { Cross } from "./glyphs"
import { usePathname } from "next/navigation"

export default function Missing() {
  return (
    <div className="construction missing" role="alert">
      <div className="construction-bar">
        <span>{usePathname()}</span>
        <a href="/" aria-label="home">
          <Cross />
        </a>
      </div>
      <p className="construction-status">
        <span className="construction-code">404</span>
        <span>Not Found</span>
      </p>
    </div>
  )
}
