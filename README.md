# isaacchacko.com

A page is a folder in `content/` with an `index.md` (or a plain `name.md` with nothing under it). Its first `# heading` is its title; the rest is its content. Every page shows its content, then a `tree` of the pages under it, under a bar of breadcrumbs.

A page can open with frontmatter: `order: running, blog` puts those pages under it first, and `date: 2026-11-30` lists it newest first among its siblings.

```sh
npm run dev
```
