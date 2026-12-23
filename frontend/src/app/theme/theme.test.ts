import { afterEach, describe, expect, it } from 'vitest'
import indexHtml from '../../../index.html?raw'
import { setPrefersDark } from '@/test/matchMedia.ts'
import {
  applyTheme,
  resolvedTheme,
  saveThemeChoice,
  storedThemeChoice,
  THEME_STORAGE_KEY,
  type ThemeChoice,
} from './theme.ts'

afterEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
})

describe('the stored theme choice', () => {
  it('is dark on a first visit', () => {
    expect(storedThemeChoice(localStorage)).toBe('dark')
  })

  it.each<ThemeChoice>(['light', 'dark', 'system'])('remembers %s', (choice) => {
    saveThemeChoice(localStorage, choice)

    expect(storedThemeChoice(localStorage)).toBe(choice)
  })

  it('falls back to dark for a value it does not know', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')

    expect(storedThemeChoice(localStorage)).toBe('dark')
  })
})

describe('the theme shown', () => {
  it.each([
    ['light', false, 'light'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
    ['system', false, 'light'],
    ['system', true, 'dark'],
  ] as const)('is %s → (system dark: %s) %s', (choice, systemDark, shown) => {
    expect(resolvedTheme(choice, systemDark)).toBe(shown)
  })

  it('is applied as the dark class and the colour scheme of the page', () => {
    applyTheme(document.documentElement, 'dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')

    applyTheme(document.documentElement, 'light')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })
})

/** The script `index.html` runs before the first paint, run here as the browser would. */
function runBootScript() {
  const script = /<script id="theme-boot">([\s\S]*?)<\/script>/.exec(indexHtml)?.[1]
  if (!script) throw new Error('index.html has no theme-boot script')
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the page's own inline script
  const boot = new Function(script)
  Reflect.apply(boot, undefined, []) // a `Function` has no type to call it by
}

describe('the theme applied before the first paint', () => {
  it.each([
    [null, false],
    [null, true],
    ['light', true],
    ['dark', false],
    ['system', false],
    ['system', true],
    ['sepia', false],
  ] as const)('matches the app for stored %s and system dark %s', (stored, systemDark) => {
    if (stored !== null) localStorage.setItem(THEME_STORAGE_KEY, stored)
    setPrefersDark(systemDark)

    runBootScript()

    const expected = resolvedTheme(storedThemeChoice(localStorage), systemDark)
    expect(document.documentElement.classList.contains('dark')).toBe(expected === 'dark')
    expect(document.documentElement.style.colorScheme).toBe(expected)
  })

  it('still opens dark when storage cannot be read', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked')
      },
    })
    try {
      runBootScript()
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original)
    }

    expect(document.documentElement).toHaveClass('dark')
  })
})
