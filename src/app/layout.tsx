import type { Metadata } from "next"
import { all, hrefOf } from "@/lib/pages"
import Construction from "./Construction"
import Computer from "./Computer"
import Search from "./Search"
import Prefetch from "./Prefetch"
import StartPlaying from "./StartPlaying"
import Up from "./Up"
import "./globals.css"

export const metadata: Metadata = {
  title: "Isaac Chacko",
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Construction paths={all().filter((p) => p.status === "under construction").map(hrefOf)} />
        <Up />
        <Prefetch hrefs={all().map(hrefOf)} />
        <StartPlaying />
        <Search />
        <Computer />
      </body>
    </html>
  )
}
