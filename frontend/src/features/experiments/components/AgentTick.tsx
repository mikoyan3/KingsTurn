import type { ReactElement } from 'react'

const NAME_ABOVE_MIDDLE_PX = 10

/** An Agent's name above its row of a graph, at the left edge (#218). */
export function AgentTick({
  y,
  rowHeight,
  name,
}: Readonly<{
  /** The middle of the row. */
  y: number | string
  rowHeight: number
  name: string | undefined
}>): ReactElement {
  return (
    <text
      x={4}
      // The name is just above the marks, which are as high as the row allows.
      y={Number(y) - Math.max(rowHeight / 2 - NAME_ABOVE_MIDDLE_PX, 0)}
      fill="var(--foreground)"
      fontSize={12}
      dominantBaseline="central"
    >
      {name}
    </text>
  )
}
