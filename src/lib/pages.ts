import fs from "fs"
import path from "path"

const CONTENT = path.join(process.cwd(), "content")

export interface Page {
  slug: string[]
  title: string
  body: string
  /** frontmatter `date:`, for listing newest first */
  date?: string
  /** frontmatter `description:`, a line on what the page is */
  description?: string
  /** frontmatter `order:`, the names of the pages under it that come first */
  order: string[]
  /** frontmatter `status:`, e.g. "under construction" */
  status?: string
  children: Page[]
}

type Read = Omit<Page, "slug" | "children">

/** A page's file: optional `key: value` frontmatter, then a `# title`, then its content. */
function read(file: string, fallback: string): Read {
  let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trimStart() : ""
  const meta: Record<string, string> = {}
  const front = text.match(/^---\n([\s\S]*?)\n---\n?/)
  if (front) {
    for (const line of front[1].split("\n")) {
      const [key, ...value] = line.split(":")
      if (value.length) meta[key.trim()] = value.join(":").trim()
    }
    text = text.slice(front[0].length).trimStart()
  }
  const heading = text.match(/^#\s+(.+)\n?/)
  return {
    title: heading ? heading[1].trim() : fallback,
    body: (heading ? text.slice(heading[0].length) : text).trim(),
    date: meta.date,
    description: meta.description,
    status: meta.status,
    order: meta.order ? meta.order.split(",").map((s) => s.trim()) : [],
  }
}

/** The names `order` lists first, then the dated newest first, then by title. */
function arrange(children: Page[], order: string[]): Page[] {
  const rank = (p: Page) => {
    const i = order.indexOf(p.slug.at(-1)!)
    return i === -1 ? order.length : i
  }
  return children.sort((a, b) => rank(a) - rank(b) || (b.date ?? "").localeCompare(a.date ?? "") || a.title.localeCompare(b.title))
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
  const own = read(path.join(dir, "index.md"), slug.at(-1) ?? "")
  return { slug, ...own, children: arrange(children, own.order) }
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
