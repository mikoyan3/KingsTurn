import type { Experiment } from './api.ts'
import { SUBMIT_MOVE } from '@/shared/lib/toolNames.ts'

/** The Tools each Agent's Harness version offers, by Agent id (#220). */
export type OfferedTools = ReadonlyMap<string, readonly string[]>

export function offeredTools({ agents }: Experiment): OfferedTools {
  return new Map(agents.map(({ id, harness_version }) => [id, harness_version.tools]))
}

/** Whether playing a move was the only Tool of every Agent. */
export function couldOnlyPlay({ agents }: Experiment): boolean {
  return agents.every(
    ({ harness_version: { tools } }) => tools.length === 1 && tools[0] === SUBMIT_MOVE,
  )
}
