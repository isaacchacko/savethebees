import type { Metadata } from "next"
import { Open_Sans } from "next/font/google"
import { all, hrefOf } from "@/lib/pages"
import Construction from "./Construction"
import Search from "./Search"
import Prefetch from "./Prefetch"
import StartPlaying from "./StartPlaying"
import Up from "./Up"
import "./globals.css"

const openSans = Open_Sans({ subsets: ["latin"], weight: ["400", "600"] })

export const metadata: Metadata = {
  title: "Isaac Chacko",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={openSans.className}>
      <body>
        {children}
        <Construction paths={all().filter((p) => p.status === "under construction").map(hrefOf)} />
        <Up />
        <Prefetch hrefs={all().map(hrefOf)} />
        <StartPlaying />
        <Search />
      </body>
    </html>
  )
}
