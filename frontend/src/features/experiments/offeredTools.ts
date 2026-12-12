import type { Experiment } from './api.ts'
import { SUBMIT_MOVE } from './toolNames.ts'
import { useToolSets } from '@/features/harness-versions'

/** The Tools each Agent's Harness offers, by Agent id. An Agent whose Tools are not known is left out. */
export type OfferedTools = ReadonlyMap<string, readonly string[]>

/** The Tools of the Experiment's Agents; `undefined` while the Tool sets load. */
export function useOfferedTools({ agents }: Experiment): OfferedTools | undefined {
  const toolSets = useToolSets()
  if (toolSets.isPending) return undefined
  return new Map(
    agents.flatMap(({ id, harness_version }) => {
      const toolSet = toolSets.data?.find(({ name }) => name === harness_version.tool_set)
      return toolSet ? [[id, toolSet.tools.map(({ name }) => name)] as const] : []
    }),
  )
}

/** Whether playing a move was the only Tool of every Agent. */
export function couldOnlyPlay({ agents }: Experiment, offered: OfferedTools): boolean {
  return agents.every(({ id }) => {
    const tools = offered.get(id)
    return tools?.length === 1 && tools[0] === SUBMIT_MOVE
  })
}
