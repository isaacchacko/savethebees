import fs from "fs"
import path from "path"

const ICONS = path.join(process.cwd(), "public", "icons")

/** public/icons/<host>.svg or .png for a link's host, or its parent domain's (nas.ugreen.com → ugreen.com). */
export function iconOf(href?: string): string | undefined {
  if (!href?.startsWith("http")) return undefined
  const host = new URL(href).hostname.replace(/^www\./, "")
  for (const name of [host, host.split(".").slice(-2).join(".")]) {
    for (const ext of ["svg", "png"]) {
      if (fs.existsSync(path.join(ICONS, `${name}.${ext}`))) return `/icons/${name}.${ext}`
    }
  }
}
