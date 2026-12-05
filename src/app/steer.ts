// Where the site is headed. Only one move runs at a time; keys pressed while
// it runs (Esc, a search's Enter) change the destination, and when the move
// lands it carries on there. So fast presses add up instead of racing.

let push: ((path: string) => void) | undefined
let at = "/"
let target: string | undefined

/** Called as each page lands, with the router to move on with. */
export function landed(path: string, to: (path: string) => void) {
  push = to
  at = path
  if (target === undefined || target === path) target = undefined
  else push(target)
}

/** Go to a page, or, mid-move, make it the destination. */
export function go(path: string) {
  if (path === (target ?? at)) return
  const moving = target !== undefined
  target = path
  if (!moving) push?.(path)
}

/** A link is taking us there itself. */
export function leaving(path: string) {
  if (path === (target ?? at)) return
  target = path
}

/** Where we are, or are about to be. */
export const heading = () => target ?? at
