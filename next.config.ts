import { randomUUID } from "crypto"
import type { NextConfig } from "next"

// set in the env, not a const, so the build's worker processes inherit the same one
process.env.BOARD_ID ??= randomUUID()
console.log(`vision board: /${process.env.BOARD_ID}`)

const nextConfig: NextConfig = {
  env: { BOARD_ID: process.env.BOARD_ID },
  async redirects() {
    // the rants were once one page with a dropdown, kept in ?i-care-about=
    return [
      {
        source: "/about",
        has: [{ type: "query", key: "i-care-about", value: "(?<rant>software|intentions|trains)" }],
        destination: "/about/:rant",
        permanent: true,
      },
      // pages of the old site that live somewhere else now
      { source: "/graph", destination: "https://graph.isaacchacko.com", permanent: false },
      { source: "/graph/:path*", destination: "https://graph.isaacchacko.com/:path*", permanent: false },
      { source: "/arch", destination: "/selfhosting/arch", permanent: true },
      { source: "/collections/music", destination: "/music", permanent: true },
      { source: "/tracking", destination: "/running", permanent: true },
      { source: "/:old(learnings|dumps)", destination: "/blog", permanent: true },
      { source: "/:old(learnings|dumps)/:post", destination: "/blog/:post", permanent: true },
    ]
  },
}

export default nextConfig
