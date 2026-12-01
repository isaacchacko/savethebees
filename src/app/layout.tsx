import type { Metadata } from "next"
import { Open_Sans } from "next/font/google"
import { all, hrefOf } from "@/lib/pages"
import Construction from "./Construction"
import Search from "./Search"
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
        <Search
          entries={all().map((p) => ({
            href: hrefOf(p),
            title: p.slug.length ? p.title : "Home",
            // the words a reader sees, without markdown's marks or the page's ::blocks
            text: p.body.replace(/^::.*$/gm, "").replace(/\[\^[^\]]+\]:?/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_`>|-]/g, " ").replace(/\s+/g, " ").trim(),
            unbuilt: p.status === "under construction",
          }))}
        />
      </body>
    </html>
  )
}
