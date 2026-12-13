import { SYSTEM_DARK_QUERY } from '@/app/theme/theme.ts'
import { REDUCED_MOTION_QUERY } from '@/shared/lib/useReducedMotion.ts'

/**
 * A stand-in for `window.matchMedia`, which jsdom lacks. Only the system-dark and reduced-motion
 * queries ever match, as {@link setPrefersDark} and {@link setPrefersReducedMotion} set them; their
 * lists hear each change, as a browser's do when the operating system's setting changes.
 */
const matching = new Set<string>()
const lists = new Set<FakeMediaQueryList>()

class FakeMediaQueryList extends EventTarget implements MediaQueryList {
  readonly media: string
  onchange: MediaQueryList['onchange'] = null

  constructor(media: string) {
    super()
    this.media = media
    lists.add(this)
  }

  get matches(): boolean {
    return matching.has(this.media)
  }

  /** The deprecated listener API: not used by the app. */
  addListener(): void {}
  removeListener(): void {}
}

/**
 * Installs the stand-in; the test setup calls it before every test, with a light system theme and
 * reduced motion: a test reads what a screen shows once it has settled, and counting numbers run on
 * `requestAnimationFrame`, which jsdom drives from the timers that polling tests fake. A test of the
 * motion itself turns it on with {@link setPrefersReducedMotion}.
 */
export function installMatchMedia(): void {
  matching.clear()
  matching.add(REDUCED_MOTION_QUERY)
  lists.clear()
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
