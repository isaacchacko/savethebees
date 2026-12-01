import fs from "fs"
import path from "path"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import Albums from "./Albums"
import Carousel from "./Carousel"
import Steps from "./Steps"
import Clip from "./Clip"
import NowPlaying from "./NowPlaying"

const PUBLIC = path.join(process.cwd(), "public")

/** What a line of its own like `::albums` puts in a page. */
const BLOCKS: Record<string, () => React.ReactNode> = {
  "now-playing": () => <NowPlaying />,
  albums: () => <Albums albums={JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "music.json"), "utf8")).albums} />,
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
const NOTE = /^\[\^([^\]]+)\]:[ \t]*(.+)$/gm

type Notes = Map<string, string>

/**
 * A page's markdown, with its `::name` lines swapped for BLOCKS. `::details
 * <summary>` folds what follows, up to `::end`, under its summary, closed.
 * `::carousel` shows the `### slides` after it, up to `::end`, one at a time.
 * `::steps <name>` walks through data/steps/<name>.json.
 *
 * Footnotes are listed at the foot of the page, under its index. A reference
 * to one on another page is `[^/path#label]`.
 */
export default function Prose({ children, index }: { children: string; index?: React.ReactNode }) {
  const notes: Notes = new Map()
  for (const m of children.matchAll(NOTE)) notes.set(m[1], m[2])
  const cited = new Set([...children.matchAll(/\[\^([^\]/]+)\](?!:)/g)].map((m) => m[1]))
  return (
    <>
      {children.trim() && (
        <article>
          <Body notes={notes} cited={cited}>{children.replace(NOTE, "")}</Body>
        </article>
      )}
      {index}
      {notes.size > 0 && (
        <article>
          <Footnotes notes={notes} cited={cited} />
        </article>
      )}
    </>
  )
}

function Body({ children, notes, cited }: { children: string; notes: Notes; cited: Set<string> }) {
  const found = DIRECTIVE.exec(children)
  if (!found) return <Text notes={notes}>{children}</Text>
  const [line, name, arg] = found
  const before = <Text notes={notes}>{children.slice(0, found.index)}</Text>
  const rest = children.slice(found.index + line.length)
  if (name === "steps") {
    const steps = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "steps", `${arg}.json`), "utf8"))
    return (
      <>
        {before}
        <Steps steps={steps} />
        <Body notes={notes} cited={cited}>{rest}</Body>
      </>
    )
  }
  if (name === "carousel") {
    const end = rest.search(/^::end$/m)
    const parts = (end === -1 ? rest : rest.slice(0, end)).split(/^### +(.+)$/m)
    const slides = []
    for (let i = 1; i < parts.length; i += 2) slides.push({ title: parts[i].trim(), content: <Body notes={notes} cited={cited}>{parts[i + 1]}</Body> })
    return (
      <>
        {before}
        <Carousel slides={slides} />
        {end !== -1 && <Body notes={notes} cited={cited}>{rest.slice(end + "::end".length)}</Body>}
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
            <Body notes={notes} cited={cited}>{end === -1 ? rest : rest.slice(0, end)}</Body>
          </div>
        </details>
        {end !== -1 && <Body notes={notes} cited={cited}>{rest.slice(end + "::end".length)}</Body>}
      </>
    )
  }
  return (
    <>
      {before}
      {BLOCKS[name]?.()}
      <Body notes={notes} cited={cited}>{rest}</Body>
    </>
  )
}

/** The page's footnotes, linked back to their references on it. */
function Footnotes({ notes, cited }: { notes: Notes; cited: Set<string> }) {
  return (
    <section className="footnotes">
      <ol>
        {[...notes].map(([label, text]) => (
          <li key={label} id={`user-content-fn-${label}`}>
            <Text notes={new Map()}>{text}</Text>
            {cited.has(label) && (
              <>
                {" "}
                <a href={`#user-content-fnref-${label}`} aria-label="back to the text">
                  ↩
                </a>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

/**
 * Markdown. A link to a site with an icon in public/icons shows it first; a
 * local .svg image is drawn inline, so it takes the page's type and colour,
 * and an .mp4 one plays muted on a loop, with a sound toggle. An image with a
 * title shows it as a caption, and two in one paragraph sit side by side.
 */
function Text({ children, notes }: { children: string; notes: Notes }) {
  if (!children.trim()) return null
  // the notes it refers to ride along so the references resolve; their list is Footnotes'
  const cited = [...children.matchAll(/\[\^([^\]]+)\](?!:)/g)].map((m) => m[1]).filter((l) => notes.has(l))
  let n = 0
  const md =
    children.replace(/\[\^(\/[^\]#]+)#([^\]]+)\]/g, (_, page, label) => `[${++n}](${page}#user-content-fn-${label} "footnote")`) +
    cited.map((l) => `\n\n[^${l}]: ${notes.get(l)}`).join("")
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        section: ({ node, ...props }) => (props.className?.includes("footnotes") ? null : <section {...props} />),
        a: ({ node, href, children, ...rest }) => {
          if (rest.title === "footnote") {
            return (
              <sup>
                <a href={href}>{children}</a>
              </sup>
            )
          }
          const icon = iconOf(href)
          return (
            <a {...rest} href={href} className={icon ? "with-icon" : rest.className}>
              {icon && <img className="favicon" src={icon} alt="" width={16} height={16} />}
              {children}
            </a>
          )
        },
        img: ({ src, alt, title }) => {
          const file = typeof src === "string" && src.startsWith("/") && src.endsWith(".svg") ? path.join(PUBLIC, src) : undefined
          if (file && fs.existsSync(file)) {
            return <span className="diagram" role="img" aria-label={alt} dangerouslySetInnerHTML={{ __html: fs.readFileSync(file, "utf8") }} />
          }
          if (typeof src === "string" && src.endsWith(".mp4")) {
            return <Clip src={src} label={alt} />
          }
          const image = <img src={typeof src === "string" ? src : undefined} alt={alt} loading="lazy" />
          return title ? (
            <span className="shot">
              {image}
              <span className="shot-caption">{title}</span>
            </span>
          ) : (
            image
          )
        },
      }}
    >
      {md}
    </Markdown>
  )
}
