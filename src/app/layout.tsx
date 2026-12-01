import type { Metadata } from "next"
import { Open_Sans } from "next/font/google"
import { all, hrefOf } from "@/lib/pages"
import { iconOf } from "@/lib/icons"
import Construction from "./Construction"
import Search, { type Entry } from "./Search"
import Up from "./Up"
import "./globals.css"

const openSans = Open_Sans({ subsets: ["latin"], weight: ["400", "600"] })

export const metadata: Metadata = {
  title: "Isaac Chacko",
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
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^\s*(#+|-|\d+\.|>)\s+/, "")
        .replace(/[*_`]/g, "")
        .trim(),
    )
    .filter(Boolean)
    .join(" · ")
}

/** Everything search can find: every page, and every link off it (outside sites, mail, files) on one. */
function entries(): Entry[] {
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={openSans.className}>
      <body>
        {children}
        <Construction paths={all().filter((p) => p.status === "under construction").map(hrefOf)} />
        <Up />
        <Search entries={entries()} />
      </body>
    </html>
  )
}
