import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  async redirects() {
    // the rants were once one page with a dropdown, kept in ?i-care-about=
    return [
      {
        source: "/about",
        has: [{ type: "query", key: "i-care-about", value: "(?<rant>software|intentions|trains)" }],
        destination: "/about/:rant",
        permanent: true,
      },
    ]
  },
}

export default nextConfig
