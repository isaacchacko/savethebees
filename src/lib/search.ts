import { iconOf } from "./icons"
import { all, hrefOf } from "./pages"

export interface Entry {
  href: string
  title: string
  text: string
  unbuilt: boolean
  /** a link off the site: the page it's on, and its app's icon */
  external?: { on: string; icon?: string }
}

/** The words a reader sees on a page, one line or item after another, without markdown's marks or ::blocks. */
function plain(md: string): string {
  return md
    .replace(/^\[\^[^\]]+\]:.*$/gm, "")
    .split("\n")
    .map((line) =>
      line
        .replace(/^::.*$/, "")
        .replace(/\[\^[^\]]+\]/g, "")
        .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, name, label) => label ?? name)
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^\s*(#+|-|\d+\.|>)\s+/, "")
        .replace(/[*_`]/g, "")
        .trim(),
    )
    .filter(Boolean)
    .join(" · ")
}

/** Everything search can find: every page, and every link off it (outside sites, mail, files) on one. */
export function entries(): Entry[] {
  const pages = all()
  const found: Entry[] = pages.map((p) => ({
    href: hrefOf(p),
    title: p.slug.length ? p.title : "Home",
    text: plain(p.body),
    unbuilt: p.status === "under construction",
  }))
  const seen = new Set<string>()
  for (const p of pages) {
    for (const [, text, href] of p.body.matchAll(/(?<!!)\[([^\]]+)\]\(((?:https?:|mailto:)[^)\s]+|\/[^)\s]+\.\w+)\)/g)) {
      if (seen.has(href)) continue
      seen.add(href)
      found.push({ href, title: text, text: "", unbuilt: false, external: { on: p.slug.length ? p.title : "Home", icon: iconOf(href) } })
    }
  }
  return found
}
