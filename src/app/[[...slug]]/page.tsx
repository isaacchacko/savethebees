import type { Metadata } from "next"
import Link from "next/link"
import { Fragment } from "react"
import { notFound } from "next/navigation"
import { all, hrefOf, isThing, mentions, trail, type Page } from "@/lib/pages"
import Prose from "../Prose"
import { Mentions, Thing, Things } from "../Shelf"

interface Props {
  params: Promise<{ slug?: string[] }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return all().map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pages = trail((await params).slug ?? [])
  return {
    title: pages && pages.length > 1 ? `${pages.at(-1)!.title} · Isaac Chacko` : "Isaac Chacko",
    description: pages?.at(-1)!.description,
  }
}

/** A frontmatter date, `2026-10-25`, as `Oct 25, 2026`. */
const day = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

/** Dated pages under month headers; the last month of each year carries the year. */
function Months({ pages }: { pages: Page[] }) {
  const months: { key: string; pages: Page[] }[] = []
  for (const p of [...pages].sort((a, b) => b.date!.localeCompare(a.date!))) {
    const key = p.date!.slice(0, 7)
    if (months.at(-1)?.key !== key) months.push({ key, pages: [] })
    months.at(-1)!.pages.push(p)
  }
  return months.map((m, i) => {
    const month = new Date(`${m.key}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })
    const year = m.key.slice(0, 4)
    const ticks = months[i + 1]?.key.slice(0, 4) !== year
    return (
      <Fragment key={m.key}>
        <h3>{ticks ? `${month} ${year}` : month}</h3>
        <Pages pages={m.pages} />
      </Fragment>
    )
  })
}

/** What's under a page, as a bulleted list nested the way the pages are. */
function Pages({ pages }: { pages: Page[] }) {
  return (
    <ul>
      {pages.map((p) => (
        <li key={hrefOf(p)}>
          <Link href={hrefOf(p)} data-construction={p.status === "under construction" ? "" : undefined}>
            {p.title}
          </Link>
          {p.date && <time dateTime={p.date}>{day(p.date)}</time>}
          {p.children.length > 0 && <Pages pages={p.children} />}
        </li>
      ))}
    </ul>
  )
}

export default async function PageView({ params }: Props) {
  const pages = trail((await params).slug ?? [])
  if (!pages) notFound()
  const page = pages.at(-1)!
  const home = pages.length === 1
  return (
    <main>
      <h1>{page.title}</h1>
      {isThing(page) && <Thing thing={page} />}
      {page.date && (
        <time className="posted" dateTime={page.date}>
          {day(page.date)}
        </time>
      )}
      <Prose
        index={
          !home && page.children.length > 0 && !page.body.includes("::shelf") && (
            <section className="index" aria-label="index">
              {page.children.every(isThing) ? (
                <Things things={page.children} />
              ) : page.children.every((p) => p.date) ? (
                <Months pages={page.children} />
              ) : (
                <Pages pages={page.children} />
              )}
            </section>
          )
        }
      >
        {page.body}
      </Prose>
      <Mentions pages={mentions(page)} />
    </main>
  )
}
