import type { ReactElement } from 'react'
import { useHealth } from './health.ts'
import { cn } from '@/shared/lib/utils.ts'

/** Small API health readout in the app shell. A dot plus text, so it never relies on colour alone. */
export function ApiStatus(): ReactElement {
  const health = useHealth()

  let text = 'Checking API…'
  let dot = 'bg-muted-foreground'
  if (health.isSuccess) {
    text = `API online — v${health.data.version} (${health.data.environment})`
    dot = 'bg-primary'
  } else if (health.isError) {
    text = `API unreachable: ${health.error.message}`
    dot = 'bg-destructive'
  }

  return (
    <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span aria-hidden="true" className={cn('size-2 rounded-full', dot)} />
      <span>{text}</span>
    </p>
  )
}
