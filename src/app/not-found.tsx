import type { Metadata } from "next"
import Link from "next/link"
import Missing from "./Missing"

export const metadata: Metadata = { title: "404 · Isaac Chacko" }

/** Any url with no page: the same window an unbuilt page opens, saying 404. */
export default function NotFound() {
  return (
    <>
      <nav className="crumbbar" aria-label="breadcrumbs">
        <ol>
          <li>
            <Link href="/">Home</Link>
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
