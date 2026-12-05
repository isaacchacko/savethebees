import type { Metadata } from "next"
import Missing from "./Missing"

export const metadata: Metadata = { title: "404 · Isaac Chacko" }

/** Any url with no page: the same window an unbuilt page opens, saying 404. */
export default function NotFound() {
  return (
    <main>
      <Missing />
    </main>
  )
}
