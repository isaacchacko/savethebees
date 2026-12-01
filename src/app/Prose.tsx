import fs from "fs"
import path from "path"
import { Fragment } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import Albums from "./Albums"
import Clip from "./Clip"
import NowPlaying from "./NowPlaying"

const PUBLIC = path.join(process.cwd(), "public")

/** What a line of its own like `::albums` puts in a page. */
const BLOCKS: Record<string, () => React.ReactNode> = {
  "now-playing": () => <NowPlaying />,
  albums: () => <Albums albums={JSON.parse(fs.readFileSync(path.join(process.cwd(), "content", "music.json"), "utf8")).albums} />,
}

/** public/icons/<host>.svg or .png for a link's host, or its parent domain's (nas.ugreen.com → ugreen.com). */
function iconOf(href?: string): string | undefined {
  if (!href?.startsWith("http")) return undefined
  const host = new URL(href).hostname.replace(/^www\./, "")
  for (const name of [host, host.split(".").slice(-2).join(".")]) {
    for (const ext of ["svg", "png"]) {
      if (fs.existsSync(path.join(PUBLIC, "icons", `${name}.${ext}`))) return `/icons/${name}.${ext}`
    }
  }
}

/**
 * A page's markdown, with its `::name` lines swapped for BLOCKS.
 */
export default function Prose({ children }: { children: string }) {
  return children.split(/^::([\w-]+)$/m).map((part, i) =>
    i % 2 ? <Fragment key={i}>{BLOCKS[part]?.()}</Fragment> : part.trim() && <Text key={i}>{part}</Text>,
  )
}

/**
 * Markdown. A link to a site with an icon in public/icons shows it first; a
 * local .svg image is drawn inline, so it takes the page's type and colour,
 * and an .mp4 one plays muted on a loop, with a sound toggle.
 */
function Text({ children }: { children: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ node, href, children, ...rest }) => {
          const icon = iconOf(href)
          return (
            <a {...rest} href={href} className={icon ? "with-icon" : rest.className}>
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
          if (typeof src === "string" && src.endsWith(".mp4")) {
            return <Clip src={src} label={alt} />
          }
          return <img src={typeof src === "string" ? src : undefined} alt={alt} />
        },
      }}
    >
      {children}
    </Markdown>
  )
}
