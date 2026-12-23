import type { Metadata } from "next"
import "./board.css"

export const metadata: Metadata = { title: "2027 · Isaac Chacko" }

export default function BoardLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
