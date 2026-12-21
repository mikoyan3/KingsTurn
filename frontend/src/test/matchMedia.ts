import { SYSTEM_DARK_QUERY } from '@/app/theme/theme.ts'
import { REDUCED_MOTION_QUERY } from '@/shared/lib/useReducedMotion.ts'

/**
 * A stand-in for `window.matchMedia`, which jsdom lacks. The system-dark and reduced-motion queries
 * match as {@link setPrefersDark} and {@link setPrefersReducedMotion} set them; a query on the
 * window's width and height matches only once {@link setWindowSize} has given the window a size.
 * Their lists hear each change, as a browser's do when the operating system's setting changes or
 * the window is resized.
 */
const matching = new Set<string>()
const lists = new Set<FakeMediaQueryList>()
/** The window's size, or `null` before a test sets one: then no size query matches. */
let windowSize: { width: number; height: number } | null = null
/** jsdom's own window size, given back before each test. */
const JSDOM_SIZE =
  typeof window === 'undefined'
    ? { width: 0, height: 0 }
    : { width: window.innerWidth, height: window.innerHeight }

class FakeMediaQueryList extends EventTarget implements MediaQueryList {
  readonly media: string
  onchange: MediaQueryList['onchange'] = null

  constructor(media: string) {
    super()
    this.media = media
    lists.add(this)
  }

  get matches(): boolean {
    return matching.has(this.media) || matchesSize(this.media)
  }

  /** The deprecated listener API: not used by the app. */
  addListener(): void {}
  removeListener(): void {}
}

/**
 * Whether a query made only of size conditions holds for the window: `(width >= 64rem)`,
 * `(min-height: 640px)` and the like, joined by `and`. Anything else does not match.
 */
function matchesSize(media: string): boolean {
  if (windowSize === null) return false
  const size = windowSize
  const conditions = media.split(/\s+and\s+/)
  return conditions.every((condition) => {
    const match =
      /^\(\s*(width|height)\s*>=\s*([\d.]+)(px|rem)\s*\)$/.exec(condition.trim()) ??
      /^\(\s*min-(width|height)\s*:\s*([\d.]+)(px|rem)\s*\)$/.exec(condition.trim())
    if (match === null) return false
    const [, feature, amount, unit] = match
    const pixels = Number(amount) * (unit === 'rem' ? 16 : 1)
    return (feature === 'width' ? size.width : size.height) >= pixels
  })
}

/**
 * Installs the stand-in; the test setup calls it before every test, with a light system theme,
 * reduced motion and no window size: a test reads what a screen shows once it has settled, and
 * counting numbers run on `requestAnimationFrame`, which jsdom drives from the timers that polling
 * tests fake. A test of the motion itself turns it on with {@link setPrefersReducedMotion}.
 */
export function installMatchMedia(): void {
  matching.clear()
  matching.add(REDUCED_MOTION_QUERY)
  lists.clear()
  windowSize = null
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: JSDOM_SIZE.width })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: JSDOM_SIZE.height })
  window.matchMedia = (query) => new FakeMediaQueryList(query)
}

function setMatch(query: string, matches: boolean): void {
  if (matches) matching.add(query)
  else matching.delete(query)
  for (const list of lists) {
    if (list.media === query) list.dispatchEvent(new Event('change'))
  }
}

/** Sets the operating system's theme and tells every list that watches it. */
export function setPrefersDark(dark: boolean): void {
  setMatch(SYSTEM_DARK_QUERY, dark)
}

/** Sets whether the operating system asks for reduced motion, and tells every list that watches it. */
export function setPrefersReducedMotion(reduce: boolean): void {
  setMatch(REDUCED_MOTION_QUERY, reduce)
}

/**
 * Gives the window a size, as a resize would: `innerWidth` and `innerHeight` follow, every list
 * whose answer changed hears it, and the window hears `resize`.
 */
export function setWindowSize(width: number, height: number): void {
  const before = new Map([...lists].map((list) => [list, list.matches]))
  windowSize = { width, height }
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height })
  for (const [list, matched] of before) {
    if (list.matches !== matched) list.dispatchEvent(new Event('change'))
  }
  window.dispatchEvent(new Event('resize'))
}
