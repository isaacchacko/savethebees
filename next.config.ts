import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // the site and /2027 are two root layouts, so a 404 needs its own
  experimental: { globalNotFound: true },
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
