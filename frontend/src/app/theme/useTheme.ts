import { useCallback, useEffect, useState } from 'react'
import {
  applyTheme,
  resolvedTheme,
  saveThemeChoice,
  storedThemeChoice,
  SYSTEM_DARK_QUERY,
  type ThemeChoice,
} from './theme.ts'

/** Storage can be refused (private windows, blocked cookies): the theme then lives for the visit. */
function readChoice(): ThemeChoice {
  try {
    return storedThemeChoice(localStorage)
  } catch {
    return 'dark'
  }
}

function writeChoice(choice: ThemeChoice): void {
  try {
    saveThemeChoice(localStorage, choice)
  } catch {
    // Not remembered, but still shown.
  }
}

/**
 * The reader's theme choice and a setter that shows and remembers it. On "system" the page follows
 * the operating system, also when it changes while the app is open.
 */
export function useTheme(): readonly [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoiceState] = useState<ThemeChoice>(readChoice)

  useEffect(() => {
    const media = window.matchMedia(SYSTEM_DARK_QUERY)
    const show = () => {
      applyTheme(document.documentElement, resolvedTheme(choice, media.matches))
    }
    show()
    if (choice !== 'system') return undefined
    media.addEventListener('change', show)
    return () => {
      media.removeEventListener('change', show)
    }
  }, [choice])

  const setChoice = useCallback((next: ThemeChoice) => {
    writeChoice(next)
    setChoiceState(next)
  }, [])

  return [choice, setChoice] as const
}
