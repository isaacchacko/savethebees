import { Fragment } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { all, hrefOf, trail, type Page } from "@/lib/pages"
import UnderConstruction from "../UnderConstruction"

interface Props {
  params: Promise<{ slug?: string[] }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return all().map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pages = trail((await params).slug ?? [])
  return { title: pages && pages.length > 1 ? `${pages.at(-1)!.title} · Isaac Chacko` : "Isaac Chacko" }
}

/** What's under a page, drawn like `tree`: one line per page, by its name in the url. */
function Tree({ page }: { page: Page }) {
  const lines: React.ReactNode[] = [<a href={hrefOf(page)}>{page.slug.at(-1) ?? "isaacchacko.com"}</a>]
  const walk = (pages: Page[], prefix: string) =>
    pages.forEach((p, i) => {
      const last = i === pages.length - 1
      lines.push(
        <>
          {prefix + (last ? "└── " : "├── ")}
          <a href={hrefOf(p)}>{p.slug.at(-1)}</a>
        </>,
      )
      walk(p.children, prefix + (last ? "    " : "│   "))
    })
  walk(page.children, "")
  return (
    <pre>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line}
          {"\n"}
        </Fragment>
      ))}
    </pre>
  )
}

export default async function PageView({ params }: Props) {
  const pages = trail((await params).slug ?? [])
  if (!pages) notFound()
  const page = pages.at(-1)!
  return (
    <>
      <nav className="crumbbar" aria-label="breadcrumbs">
        <ol>
          {pages.map((p, i) => (
            <li key={hrefOf(p)}>
              <a href={hrefOf(p)} aria-current={i === pages.length - 1 ? "page" : undefined}>
                {i === 0 ? "Home" : p.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <main>
        <h1>{page.title}</h1>
        {page.status === "under construction" && <UnderConstruction back={hrefOf(pages.at(-2) ?? page)} />}
        {page.body && (
          <article>
            <Markdown remarkPlugins={[remarkGfm]}>{page.body}</Markdown>
          </article>
        )}
        {page.children.length > 0 && (
          <section className="index" aria-label="index">
            <Tree page={page} />
          </section>
        )}
      </main>
    </>
  )
}
