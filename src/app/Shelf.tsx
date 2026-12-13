import Link from "next/link"
import { Fragment } from "react"
import { hrefOf, isThing, type Page } from "@/lib/pages"
import { iconOf } from "@/lib/icons"

/** What one thing of each kind is called: /shelf/games holds a game. */
const ONE: Record<string, string> = {
  games: "game",
  music: "album",
  books: "book",
  movies: "movie",
  shows: "show",
  code: "project",
  things: "thing",
}

export const kindOf = (thing: Page) => ONE[thing.slug[1]] ?? thing.slug[1]

/** `by · year`, whichever it has. */
const credit = (thing: Page) => [thing.meta.by, thing.meta.year].filter(Boolean).join(" · ")

/** Its `cover:` image, or, without one, its title set on a tile. */
export function Cover({ thing, className }: { thing: Page; className?: string }) {
  return thing.meta.cover ? (
    <img className={`cover ${className ?? ""}`} src={thing.meta.cover} alt="" loading="lazy" />
  ) : (
    <span className={`cover cover-tile ${className ?? ""}`} aria-hidden>
      <span>{thing.title}</span>
    </span>
  )
}

/** A `[[ref]]` in a page: the thing's name after its cover, and, on hover or focus, a card with what it is. */
export function Ref({ to, children }: { to: Page; children: React.ReactNode }) {
  if (!isThing(to)) {
    return <Link href={hrefOf(to)}>{children}</Link>
  }
  return (
    <Link href={hrefOf(to)} className="ref">
      <Cover thing={to} className="ref-cover" />
      {children}
      <span className="ref-card" role="tooltip">
        <Cover thing={to} />
        <span>
          <strong>{to.title}</strong>
          <span>{[kindOf(to), credit(to)].filter(Boolean).join(" · ")}</span>
          {to.description && <span className="ref-note">{to.description}</span>}
        </span>
      </span>
    </Link>
  )
}

/** Things as covers, each with its name and who made it under it. */
export function Things({ things }: { things: Page[] }) {
  return (
    <ul className="things">
      {things.map((t) => (
        <li key={hrefOf(t)}>
          <Link href={hrefOf(t)}>
            <Cover thing={t} />
            <strong>{t.title}</strong>
            {credit(t) && <span>{credit(t)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The whole shelf: each kind's things under its name. */
export function Shelf({ kinds }: { kinds: Page[] }) {
  return (
    <section className="index">
      {kinds.map((k) => (
        <Fragment key={hrefOf(k)}>
          <h3>
            <Link href={hrefOf(k)} data-construction={k.status === "under construction" ? "" : undefined}>
              {k.title}
            </Link>
          </h3>
          {k.children.length > 0 && <Things things={k.children} />}
        </Fragment>
      ))}
    </section>
  )
}

/** The top of a thing's page: its cover, who made it and when, and where to find it. */
export function Thing({ thing }: { thing: Page }) {
  const link = thing.meta.link
  const icon = iconOf(link)
  return (
    <header className="thing">
      <Cover thing={thing} />
      <span className="thing-meta">
        <span className="thing-kind">{kindOf(thing)}</span>
        {credit(thing) && <span>{credit(thing)}</span>}
        {link && (
          <a href={link} className={icon ? "with-icon" : undefined}>
            {icon && <img className="favicon" src={icon} alt="" width={16} height={16} />}
            {new URL(link).hostname.replace(/^www\./, "")}
          </a>
        )}
      </span>
    </header>
  )
}

/** The pages that cite this one with a `[[ref]]`. */
export function Mentions({ pages }: { pages: Page[] }) {
  if (!pages.length) return null
  return (
    <section className="index mentions" aria-label="mentioned in">
      <h3>Mentioned in</h3>
      <ul>
        {pages.map((p) => (
          <li key={hrefOf(p)}>
            <Link href={hrefOf(p)}>{p.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
