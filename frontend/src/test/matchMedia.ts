/**
 * A stand-in for `window.matchMedia`, which jsdom lacks. Only `(prefers-color-scheme: dark)` ever
 * matches, and only after {@link setPrefersDark}; listeners hear each change, as a browser's do
 * when the operating system's theme changes.
 */
const DARK_QUERY = '(prefers-color-scheme: dark)'

let prefersDark = false
const listeners = new Set<(event: MediaQueryListEvent) => void>()

function mediaQueryList(query: string): MediaQueryList {
  const list = {
    media: query,
    get matches() {
      return query === DARK_QUERY && prefersDark
    },
    onchange: null,
    addEventListener(_type: string, listener: (event: MediaQueryListEvent) => void) {
      if (query === DARK_QUERY) listeners.add(listener)
    },
    removeEventListener(_type: string, listener: (event: MediaQueryListEvent) => void) {
      listeners.delete(listener)
    },
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }
  return list as unknown as MediaQueryList
}

/** Installs the stand-in; the test setup calls it before every test, with a light system theme. */
export function installMatchMedia(): void {
  prefersDark = false
  listeners.clear()
  window.matchMedia = mediaQueryList
}

/** Sets the operating system's theme and tells every listener. */
export function setPrefersDark(dark: boolean): void {
  prefersDark = dark
  for (const listener of [...listeners]) {
    listener({ matches: dark, media: DARK_QUERY } as MediaQueryListEvent)
  }
}
