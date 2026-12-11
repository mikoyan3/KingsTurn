import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { ThemeChoice } from './theme.ts'
import { useTheme } from './useTheme.ts'

const OPTIONS: readonly { choice: ThemeChoice; label: string; Icon: LucideIcon }[] = [
  { choice: 'light', label: 'Light', Icon: Sun },
  { choice: 'dark', label: 'Dark', Icon: Moon },
  { choice: 'system', label: 'System', Icon: Monitor },
]

/**
 * Light / dark / system, as three toggle buttons in one glass pill (product design §11). The icons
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
      {OPTIONS.map(({ choice: option, label, Icon }) => (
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
            'grid size-8 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
            choice === option && 'glass-primary text-foreground',
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
        </button>
      ))}
    </div>
  )
}
