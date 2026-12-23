import fs from "fs"
import path from "path"
import Prose from "./Prose"

/** The 2027 vision board, kept out of content/ so search and the feed never list it. */
export default function Board() {
  const text = fs.readFileSync(path.join(process.cwd(), "vision", "2027.md"), "utf8")
  const [, title = "2027", body = ""] = text.match(/^#\s+(.+)\n([\s\S]*)$/) ?? []
  return (
    <main>
      <h1>{title}</h1>
      <Prose>{body.trim()}</Prose>
    </main>
  )
}
