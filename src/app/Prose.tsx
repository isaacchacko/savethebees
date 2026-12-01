import fs from "fs"
import path from "path"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import Albums from "./Albums"
import Carousel from "./Carousel"
import Choose from "./Choose"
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

/** A footnote's text, and the `## section` it was written under ("" above any). */
type Notes = Map<string, { text: string; home: string }>

/**
 * A page's markdown, with its `::name` lines swapped for BLOCKS. `::choose
 * <label>` makes the `## sections` after it, to the end, a dropdown, one shown
 * at a time. `::details <summary>` folds what follows, up to `::end`, under
 * its summary, closed. `::carousel` shows the `### slides` after it, up to
 * `::end`, one at a time. `::steps <name>` walks through data/steps/<name>.json.
 *
 * A footnote is listed at the foot of the section it's written under, so it
 * comes and goes with that section; a reference to it can be anywhere.
 */
export default function Prose({ children }: { children: string }) {
  const notes: Notes = new Map()
  const choose = children.search(/^::choose\b/m)
  for (const m of children.matchAll(NOTE)) {
    const above = choose === -1 || m.index < choose ? "" : [...children.slice(choose, m.index).matchAll(/^## +(.+)$/gm)].at(-1)?.[1].trim() ?? ""
    notes.set(m[1], { text: m[2], home: above })
  }
  return (
    <>
      <Body notes={notes}>{children.replace(NOTE, "")}</Body>
      <Footnotes notes={notes} home="" />
    </>
  )
}

function Body({ children, notes }: { children: string; notes: Notes }) {
  const found = DIRECTIVE.exec(children)
  if (!found) return <Text notes={notes}>{children}</Text>
  const [line, name, arg] = found
  const before = <Text notes={notes}>{children.slice(0, found.index)}</Text>
  const rest = children.slice(found.index + line.length)
  if (name === "choose") {
    return (
      <>
        {before}
        <Choose label={arg} options={sections(rest, notes)} />
      </>
    )
  }
  if (name === "steps") {
    const steps = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "steps", `${arg}.json`), "utf8"))
    return (
      <>
        {before}
        <Steps steps={steps} />
        <Body notes={notes}>{rest}</Body>
      </>
    )
  }
  if (name === "carousel") {
    const end = rest.search(/^::end$/m)
    const parts = (end === -1 ? rest : rest.slice(0, end)).split(/^### +(.+)$/m)
    const slides = []
    for (let i = 1; i < parts.length; i += 2) slides.push({ title: parts[i].trim(), content: <Body notes={notes}>{parts[i + 1]}</Body> })
    return (
      <>
        {before}
        <Carousel slides={slides} />
        {end !== -1 && <Body notes={notes}>{rest.slice(end + "::end".length)}</Body>}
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
            <Body notes={notes}>{end === -1 ? rest : rest.slice(0, end)}</Body>
          </div>
        </details>
        {end !== -1 && <Body notes={notes}>{rest.slice(end + "::end".length)}</Body>}
      </>
    )
  }
  return (
    <>
      {before}
      {BLOCKS[name]?.()}
      <Body notes={notes}>{rest}</Body>
    </>
  )
}

function sections(md: string, notes: Notes) {
  const parts = md.split(/^## +(.+)$/m)
  const options = []
  for (let i = 1; i < parts.length; i += 2) {
    const title = parts[i].trim()
    options.push({
      title,
      content: (
        <>
          <Body notes={notes}>{parts[i + 1]}</Body>
          <Footnotes notes={notes} home={title} />
        </>
      ),
    })
  }
  return options
}

/** The footnotes written under one section, linked to and from their references. */
function Footnotes({ notes, home }: { notes: Notes; home: string }) {
  const here = [...notes].filter(([, n]) => n.home === home)
  if (!here.length) return null
  return (
    <section className="footnotes">
      <ol>
        {here.map(([label, n]) => (
          <li key={label} id={`user-content-fn-${label}`}>
            <Text notes={new Map()}>{n.text}</Text>{" "}
            <a href={`#user-content-fnref-${label}`} aria-label="back to the text">
              ↩
            </a>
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
  const md = children + cited.map((l) => `\n\n[^${l}]: ${notes.get(l)!.text}`).join("")
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        section: ({ node, ...props }) => (props.className?.includes("footnotes") ? null : <section {...props} />),
        a: ({ node, href, children, ...rest }) => {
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
