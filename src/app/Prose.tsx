import fs from "fs"
import path from "path"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"

const PUBLIC = path.join(process.cwd(), "public")

/** public/icons/<host>.png for a link's host, or its parent domain's (nas.ugreen.com → ugreen.com). */
function iconOf(href?: string): string | undefined {
  if (!href?.startsWith("http")) return undefined
  const host = new URL(href).hostname.replace(/^www\./, "")
  for (const name of [host, host.split(".").slice(-2).join(".")]) {
    if (fs.existsSync(path.join(PUBLIC, "icons", `${name}.png`))) return `/icons/${name}.png`
  }
}

/**
 * A page's markdown. A link to a site with an icon in public/icons shows it
 * first; a local .svg image is drawn inline, so it takes the page's type and colour.
 */
export default function Prose({ children }: { children: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => {
          const icon = iconOf(href)
          return (
            <a href={href} className={icon ? "with-icon" : undefined}>
              {icon && <img className="favicon" src={icon} alt="" width={16} height={16} />}
              {children}
            </a>
          )
        },
        img: ({ src, alt }) => {
          const file = typeof src === "string" && src.startsWith("/") && src.endsWith(".svg") ? path.join(PUBLIC, src) : undefined
          if (file && fs.existsSync(file)) {
            return <span className="diagram" role="img" aria-label={alt} dangerouslySetInnerHTML={{ __html: fs.readFileSync(file, "utf8") }} />
          }
          return <img src={typeof src === "string" ? src : undefined} alt={alt} />
        },
      }}
    >
      {children}
    </Markdown>
  )
}
