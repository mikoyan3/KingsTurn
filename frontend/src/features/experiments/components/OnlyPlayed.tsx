import type { ReactElement } from 'react'

/** Takes the place of the heatmap when no Agent had a Tool to choose (#219). */
export function OnlyPlayed(): ReactElement {
  return (
    <p className="text-sm text-muted-foreground">
      No other Tool was offered, so there is no tool use to compare.
    </p>
  )
}
