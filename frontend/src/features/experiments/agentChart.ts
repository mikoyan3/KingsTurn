/**
 * The shape the graphs of play quality share (#218): one row per Agent with its name above its
 * marks, at the same height in each, so that they read across when they are side by side.
 */

/** The rows of up to seven Agents share this height; with more the graph grows. */
const ROWS_PX = 240
const MIN_ROW_PX = 32
const AXIS_PX = 56
/** How far the marks are below the middle of a row, which leaves room for the name above them. */
export const MARK_OFFSET_PX = 8

export const CHART_MARGIN = { top: 4, right: 12, bottom: 20, left: 4 }
/** Recharts' own grey for an axis title is too pale on the dark panels. */
export const AXIS_TITLE = {
  position: 'insideBottom',
  offset: -12,
  fill: 'var(--muted-foreground)',
} as const
/** The height of a graph of up to seven Agents, and of the graph without a row per Agent. */
export const CHART_HEIGHT_PX = ROWS_PX + AXIS_PX

export function rowHeight(agents: number): number {
  return Math.max(MIN_ROW_PX, ROWS_PX / Math.max(1, agents))
}

export function rowsChartHeight(agents: number): number {
  return AXIS_PX + Math.max(1, agents) * rowHeight(agents)
}
