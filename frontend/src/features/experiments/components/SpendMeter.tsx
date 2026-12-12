import type { ReactElement } from 'react'

/** The part of the Spending cap that is spent, as a bar. Always beside the same numbers in text. */
export function SpendMeter({ spend, cap }: Readonly<{ spend: number; cap: number }>): ReactElement {
  const percent = cap === 0 ? 0 : Math.min(100, (100 * spend) / cap)
  return (
    <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${String(percent)}%` }} />
    </div>
  )
}
