import type { AgentRow } from './agentRows.ts'
import type { LeaderboardRow } from './api.ts'
import type { OfferedTools } from './offeredTools.ts'
import { inToolOrder } from '@/shared/lib/toolNames.ts'

/** An Agent's calls of `tool` per Turn; `null` without a Turn, as there is nothing to divide by. */
export function callRate(row: LeaderboardRow, tool: string): number | null {
  return row.turns ? (row.tool_calls_per_turn_by_tool[tool] ?? 0) : null
}

/** Every Tool the Agents were offered or called, in the Tool server's order. */
export function toolsOf(rows: readonly AgentRow[], offered: OfferedTools): string[] {
  return inToolOrder(
    rows.flatMap(({ row }) => [
      ...(offered.get(row.agent.id) ?? []),
      ...Object.keys(row.tool_calls_per_turn_by_tool),
    ]),
  )
}

/** The `count` of `tools` that some Agent calls most often per Turn, in the Tool server's order. */
export function mostUsed(
  tools: readonly string[],
  rows: readonly AgentRow[],
  count: number,
): string[] {
  const highest = (tool: string) => Math.max(...rows.map(({ row }) => callRate(row, tool) ?? 0))
  return inToolOrder(tools.toSorted((a, b) => highest(b) - highest(a)).slice(0, count))
}

/** The Tools that some Agent called without being offered them. */
export function calledWithoutOffer(rows: readonly AgentRow[], offered: OfferedTools): string[] {
  return inToolOrder(
    rows.flatMap(({ row }) => {
      const tools = offered.get(row.agent.id)
      return tools
        ? Object.keys(row.tool_calls_per_turn_by_tool).filter((tool) => !tools.includes(tool))
        : []
    }),
  )
}
