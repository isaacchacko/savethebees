import fs from "fs"
import path from "path"

const CONTENT = path.join(process.cwd(), "content")

export interface Page {
  slug: string[]
  title: string
  body: string
  children: Page[]
}

function read(file: string, fallback: string): { title: string; body: string } {
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""
  const heading = text.match(/^#\s+(.+)\n?/)
  return heading ? { title: heading[1].trim(), body: text.slice(heading[0].length).trim() } : { title: fallback, body: text.trim() }
}

function load(dir: string, slug: string[]): Page {
  const children: Page[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      children.push(load(path.join(dir, entry.name), [...slug, entry.name]))
    } else if (entry.name.endsWith(".md") && entry.name !== "index.md") {
      const name = entry.name.slice(0, -3)
      children.push({ slug: [...slug, name], ...read(path.join(dir, entry.name), name), children: [] })
    }
  }
  children.sort((a, b) => a.title.localeCompare(b.title))
  return { slug, ...read(path.join(dir, "index.md"), slug.at(-1) ?? ""), children }
}

export const root = (): Page => load(CONTENT, [])

/** The pages from the root down to the one at `slug`, or undefined if there's none. */
export function trail(slug: string[]): Page[] | undefined {
  const pages = [root()]
  for (const segment of slug) {
    const next = pages.at(-1)!.children.find((c) => c.slug.at(-1) === segment)
    if (!next) return undefined
    pages.push(next)
  }
  return pages
}

export function all(page: Page = root()): Page[] {
  return [page, ...page.children.flatMap((c) => all(c))]
}

export const hrefOf = (page: Page) => "/" + page.slug.join("/")
