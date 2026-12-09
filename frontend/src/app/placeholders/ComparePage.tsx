import type { ReactElement } from 'react'
import { Page } from '@/shared/components/Page.tsx'

/**
 * Comparison across Experiments. In the navigation from day one, built only when two Experiments
 * are worth comparing (product design §2).
 */
export function ComparePage(): ReactElement {
  return (
    <Page title="Compare">
      <p className="text-muted-foreground">To come...</p>
    </Page>
  )
}
