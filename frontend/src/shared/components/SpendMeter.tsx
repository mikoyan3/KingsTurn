import type { ReactElement } from 'react'

/**
 * The part of the Spending cap that is spent, as a bar. Always beside the same numbers in text.
 * Final mix's meter (Final mix comparison E10): the text colour on a faint track of it, white in
 * the dark theme.
 */
export function SpendMeter({
  spend,
  cap,
  size = 'tile',
}: Readonly<{ spend: number; cap: number; size?: 'tile' | 'full' }>): ReactElement {
  const percent = cap === 0 ? 0 : Math.min(100, (100 * spend) / cap)
  return (
    <div
      aria-hidden="true"
      // Final mix: 10px in the tile, 16px when it is opened (Final mix comparison E10, E11).
      className={`${size === 'full' ? 'h-4' : 'h-2.5'} overflow-hidden rounded-full bg-foreground/12`}
    >
      <div
        className="h-full origin-left animate-grow-x rounded-full bg-foreground transition-[width] duration-700 motion-reduce:animate-none motion-reduce:transition-none"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  )
}
