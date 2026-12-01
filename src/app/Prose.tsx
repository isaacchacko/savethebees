import fs from "fs"
import path from "path"
import { Fragment } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import Albums from "./Albums"
import Choose from "./Choose"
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

const DIRECTIVE = /^::([\w-]+)(?: +(.+))?$/m

/**
 * A page's markdown, with its `::name` lines swapped for BLOCKS. `::choose
 * <label>` makes the `## sections` after it a dropdown, one shown at a time.
 */
export default function Prose({ children }: { children: string }) {
  const parts = children.split(DIRECTIVE)
  const out = [<Text key={0}>{parts[0]}</Text>]
  for (let i = 1; i < parts.length; i += 3) {
    const [name, arg, after] = [parts[i], parts[i + 1], parts[i + 2]]
    if (name === "choose") {
      out.push(<Choose key={i} label={arg} options={sections(after)} />)
      continue
    }
    out.push(<Fragment key={i}>{BLOCKS[name]?.()}</Fragment>, <Text key={i + 2}>{after}</Text>)
  }
  return out
}

function sections(md: string) {
  const parts = md.split(/^## +(.+)$/m)
  const options = []
  for (let i = 1; i < parts.length; i += 2) options.push({ title: parts[i].trim(), content: <Text>{parts[i + 1]}</Text> })
  return options
}

/**
 * Markdown. A link to a site with an icon in public/icons shows it first; a
 * local .svg image is drawn inline, so it takes the page's type and colour,
 * and an .mp4 one plays muted on a loop, with a sound toggle.
 */
function Text({ children }: { children: string }) {
  if (!children.trim()) return null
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
