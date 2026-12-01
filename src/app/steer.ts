// Where the site is headed. Only one move runs at a time; keys pressed while
// it runs (Esc, a search's Enter) change the destination, and when the move
// lands it carries on there. So fast presses add up instead of racing.

let push: ((path: string) => void) | undefined
let at = "/"
let target: string | undefined
let started: number | undefined
/** How long the last page took to show, in ms. */
export let lastLoad: number | undefined

/** Called as each page lands, with the router to move on with. */
export function landed(path: string, to: (path: string) => void) {
  push = to
  at = path
  if (target === undefined || target === path) {
    target = undefined
    if (started !== undefined) {
      const from = started
      started = undefined
      // timed to the frame it's drawn in
      requestAnimationFrame(() => {
        lastLoad = performance.now() - from
        document.dispatchEvent(new CustomEvent("loaded"))
      })
    }
  } else push(target)
}

/** Go to a page, or, mid-move, make it the destination. */
export function go(path: string) {
  if (path === (target ?? at)) return
  const moving = target !== undefined
  target = path
  started ??= performance.now()
  if (!moving) push?.(path)
}

/** A link is taking us there itself. */
export function leaving(path: string) {
  if (path === (target ?? at)) return
  target = path
  started ??= performance.now()
}

/** Where we are, or are about to be. */
export const heading = () => target ?? at

/** The back and forward buttons move us too; time them from here. */
export function moving() {
  started ??= performance.now()
}

/** The first page's own load, from the browser's timing of it. */
export function firstLoad(): number | undefined {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
  return nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : undefined
}
