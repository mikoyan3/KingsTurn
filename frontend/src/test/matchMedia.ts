import { SYSTEM_DARK_QUERY } from '@/app/theme/theme.ts'

/**
 * A stand-in for `window.matchMedia`, which jsdom lacks. Only the system-dark query ever matches,
 * and only after {@link setPrefersDark}; its lists hear each change, as a browser's do when the
 * operating system's theme changes.
 */
let prefersDark = false
const darkQueryLists = new Set<FakeMediaQueryList>()

class FakeMediaQueryList extends EventTarget implements MediaQueryList {
  readonly media: string
  onchange: MediaQueryList['onchange'] = null

  constructor(media: string) {
    super()
    this.media = media
    if (media === SYSTEM_DARK_QUERY) darkQueryLists.add(this)
  }

  get matches(): boolean {
    return this.media === SYSTEM_DARK_QUERY && prefersDark
  }

  /** The deprecated listener API: not used by the app. */
  addListener(): void {}
  removeListener(): void {}
}

/** Installs the stand-in; the test setup calls it before every test, with a light system theme. */
export function installMatchMedia(): void {
  prefersDark = false
  darkQueryLists.clear()
  window.matchMedia = (query) => new FakeMediaQueryList(query)
}

/** Sets the operating system's theme and tells every list that watches it. */
export function setPrefersDark(dark: boolean): void {
  prefersDark = dark
  for (const list of darkQueryLists) list.dispatchEvent(new Event('change'))
}
