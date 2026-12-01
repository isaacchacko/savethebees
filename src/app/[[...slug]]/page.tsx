import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { all, hrefOf, trail, type Page } from "@/lib/pages"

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

/** What's under a page, drawn like `tree`: the page, then a branch per page under it, by its name in the url. */
function Tree({ page }: { page: Page }) {
  const branches = (pages: Page[]) => (
    <ul>
      {pages.map((p) => (
        <li key={hrefOf(p)}>
          <a href={hrefOf(p)} data-construction={p.status === "under construction" ? "" : undefined}>
            {p.slug.at(-1)}
          </a>
          {p.children.length > 0 && branches(p.children)}
        </li>
      ))}
    </ul>
  )
  return (
    <div className="tree">
      <a href={hrefOf(page)}>{page.slug.at(-1) ?? "isaacchacko.com"}</a>
      {branches(page.children)}
    </div>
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
