/**
 * The app's theme (product design §11): it opens dark, and the reader may choose light, dark or
 * "system", which follows the operating system. The choice is kept in the browser's storage.
 *
 * `index.html` repeats `storedThemeChoice` + `resolvedTheme` + `applyTheme` in a small inline
 * script, so the stored theme is on the page before the first paint; `theme.test.ts` runs that
 * script against these functions, so the two cannot drift apart.
 */

/** The key the choice is stored under; `index.html` reads the same key. */
export const THEME_STORAGE_KEY = 'kingsturn-theme'

/** The choices of the theme switch, in the order it shows them. */
export const THEME_CHOICES = ['light', 'dark', 'system'] as const

/** What the reader chose in the theme switch. */
export type ThemeChoice = (typeof THEME_CHOICES)[number]

/** The theme on screen. */
export type Theme = 'light' | 'dark'

/** The media query that says the operating system is in dark mode. */
export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)'

function isThemeChoice(value: string | null): value is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice === value)
}

/** The stored choice; dark on a first visit, or when the stored value is not a choice. */
export function storedThemeChoice(storage: Storage): ThemeChoice {
  const value = storage.getItem(THEME_STORAGE_KEY)
  return isThemeChoice(value) ? value : 'dark'
}

export function saveThemeChoice(storage: Storage, choice: ThemeChoice): void {
  storage.setItem(THEME_STORAGE_KEY, choice)
}

/** The theme to show for a choice; `systemDark` is whether the operating system is dark. */
export function resolvedTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}

/**
 * Shows `theme` on the page: the `dark` class switches the colour tokens in `index.css` (and
 * Tailwind's `dark:` variant), and `color-scheme` the browser's own controls and scroll bars.
 */
export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}
