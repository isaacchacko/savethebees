import { entries } from "@/lib/search"

// built once with the site: what "/" searches
export const dynamic = "force-static"

export function GET() {
  return Response.json(entries())
}
