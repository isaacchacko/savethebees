import fs from "fs"
import path from "path"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import Albums from "./Albums"
import Choose from "./Choose"
import Steps from "./Steps"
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
 * <label>` makes the `## sections` after it, to the end, a dropdown, one shown
 * at a time. `::details <summary>` folds what follows, up to `::end`, under
 * its summary, closed. `::steps <name>` walks through content/steps/<name>.json.
 */
export default function Prose({ children }: { children: string }) {
  const found = DIRECTIVE.exec(children)
  if (!found) return <Text>{children}</Text>
  const [line, name, arg] = found
  const before = <Text>{children.slice(0, found.index)}</Text>
  const rest = children.slice(found.index + line.length)
  if (name === "choose") {
    return (
      <>
        {before}
        <Choose label={arg} options={sections(rest)} />
      </>
    )
  }
  if (name === "steps") {
    const steps = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content", "steps", `${arg}.json`), "utf8"))
    return (
      <>
        {before}
        <Steps steps={steps} />
        <Prose>{rest}</Prose>
      </>
    )
  }
  if (name === "details") {
    const end = rest.search(/^::end$/m)
    return (
      <>
        {before}
        <details className="details">
          <summary>{arg}</summary>
          <div>
            <Prose>{end === -1 ? rest : rest.slice(0, end)}</Prose>
          </div>
        </details>
        {end !== -1 && <Prose>{rest.slice(end + "::end".length)}</Prose>}
      </>
    )
  }
  return (
    <>
      {before}
      {BLOCKS[name]?.()}
      <Prose>{rest}</Prose>
    </>
  )
}

function sections(md: string) {
  const parts = md.split(/^## +(.+)$/m)
  const options = []
  for (let i = 1; i < parts.length; i += 2) options.push({ title: parts[i].trim(), content: <Prose>{parts[i + 1]}</Prose> })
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
