import fs from "fs"
import path from "path"

const DIR = path.join(process.cwd(), "game", "meta")

export const dynamicParams = false

/** The archetype platoons, served as text for the War Games screen to play. */
export function generateStaticParams() {
  return fs.readdirSync(DIR).filter((f) => f.endsWith(".war")).map((name) => ({ name }))
}

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  return new Response(fs.readFileSync(path.join(DIR, name), "utf8"), { headers: { "content-type": "text/plain; charset=utf-8" } })
}
