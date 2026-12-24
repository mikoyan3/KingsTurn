import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { THEME_CHOICES, type ThemeChoice } from './theme.ts'
import { useTheme } from './useTheme.ts'

const OPTIONS: Readonly<Record<ThemeChoice, { label: string; Icon: LucideIcon }>> = {
  light: { label: 'Light', Icon: Sun },
  dark: { label: 'Dark', Icon: Moon },
  system: { label: 'System', Icon: Monitor },
}

/**
 * Light / dark / system, as three toggle buttons in one glass pill (product design §11, kept by
 * research design §33.1 in Final mix's colours). The icons
 * carry the look; each button's name is its word, shown as a tooltip and read by screen readers.
 */
export function ThemeSwitch(): ReactElement {
  const [choice, setChoice] = useTheme()

  return (
    <div
      role="group"
      aria-label="Theme"
      className="glass flex items-center rounded-full border p-0.5"
    >
      {THEME_CHOICES.map((option) => {
        const { label, Icon } = OPTIONS[option]
        return (
          <button
            key={option}
            type="button"
            aria-pressed={choice === option}
            aria-label={label}
            title={label}
            onClick={() => {
              setChoice(option)
            }}
            className={cn(
              'grid size-8 place-items-center rounded-full border border-transparent text-muted-foreground transition-colors outline-none hover:text-foreground focus-outline',
              // The chosen theme is a selected choice: white, as in Final mix (research design §33.1).
              choice === option && 'glass-selected text-foreground',
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        )
      })}
    </div>
  )
}
