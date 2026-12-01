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

function Index({ pages }: { pages: Page[] }) {
  return (
    <ul>
      {pages.map((p) => (
        <li key={hrefOf(p)}>
          <a href={hrefOf(p)}>{p.title}</a>
          {p.children.length > 0 && <Index pages={p.children} />}
        </li>
      ))}
    </ul>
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
            <Index pages={page.children} />
          </section>
        )}
      </main>
    </>
  )
}
