import { hrefOf, trail } from "@/lib/pages"

const SITE = "https://www.isaacchacko.com"

export const dynamic = "force-static"

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** The blog as RSS, newest post first. */
export function GET() {
  const blog = trail(["blog"])!.at(-1)!
  const items = blog.children
    .filter((p) => p.date)
    .map(
      (p) => `    <item>
      <title>${escape(p.title)}</title>
      <link>${SITE}${hrefOf(p)}</link>
      <guid>${SITE}${hrefOf(p)}</guid>
      <pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate>${p.description ? `\n      <description>${escape(p.description)}</description>` : ""}
    </item>`,
    )
    .join("\n")
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Isaac Chacko</title>
    <link>${SITE}/blog</link>
    <description>Isaac Chacko's blog</description>
${items}
  </channel>
</rss>
`
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } })
}
