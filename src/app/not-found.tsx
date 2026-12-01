import type { Metadata } from "next"
import Missing from "./Missing"

export const metadata: Metadata = { title: "404 · Isaac Chacko" }

/** Any url with no page: the same window an unbuilt page opens, saying 404. */
export default function NotFound() {
  return (
    <>
      <nav className="crumbbar" aria-label="breadcrumbs">
        <ol>
          <li>
            <a href="/">Home</a>
          </li>
          <li>
            <a aria-current="page">404</a>
          </li>
        </ol>
      </nav>
      <main>
        <Missing />
      </main>
    </>
  )
}
