import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getJson, sendJson } from '@/shared/api/client.ts'

/** The limits a Harness version puts on one Turn. */
export interface TurnBudget {
  max_model_calls: number
  max_output_tokens: number
  max_illegal_move_attempts: number
  max_malformed_tool_calls: number
  max_note_chars: number
}

/** A Harness version's whole configuration, as the form edits it (backend `HarnessDraftRequest`). */
export interface HarnessDraft {
  name: string
  system_prompt: string
  turn_message_template: string
  no_tool_call_reminder: string
  tool_set: string
  tool_call_protocol: 'native' | 'text'
  temperature: number | null
  reasoning_effort: 'low' | 'medium' | 'high' | null
  turn_budget: TurnBudget
}

/** A stored Harness version with its lineage (`GET /api/harness-versions`, #28). Never changes. */
export interface HarnessVersion extends HarnessDraft {
  id: string
  /** The version this one was made from; `null` for a first version. */
  based_on_id: string | null
  /** What changed and why. */
  change_note: string | null
  created_at: string
}

/** A new version made from an existing one (`POST /api/harness-versions`). */
export interface NewHarnessVersion extends HarnessDraft {
  based_on_id: string
  change_note: string
}

/** What a Model would receive in the sample position (`POST /api/harness-versions/preview`). */
export interface HarnessPreview {
  fen: string
  system_prompt: string
  turn_message: string
  /** Tools sent as native function definitions; empty under `text`. */
  function_names: string[]
}

export interface DiffRow {
  kind: 'same' | 'changed' | 'removed' | 'added'
  left: string | null
  right: string | null
}

/** Two versions compared (`GET /api/harness-versions/{left}/diff/{right}`). */
export interface HarnessDiff {
  left: HarnessVersion
  right: HarnessVersion
  texts: { field: string; changed: boolean; rows: DiffRow[] }[]
  settings: {
    field: string
    left: string | number | null
    right: string | number | null
    changed: boolean
  }[]
}

const VERSIONS_KEY = ['harness-versions'] as const

/** Every Harness version, oldest first. */
export function useHarnessVersions() {
  return useQuery({
    queryKey: VERSIONS_KEY,
    queryFn: ({ signal }) => getJson<HarnessVersion[]>('/api/harness-versions', signal),
  })
}

/** The URL that downloads a version as a JSON file. */
export function harnessExportUrl(versionId: string): string {
  return `/api/harness-versions/${versionId}/export`
}

/** Render a draft's exact prompts for the sample position. */
export function usePreviewHarness() {
  return useMutation({
    mutationFn: (draft: HarnessDraft) =>
      sendJson<HarnessPreview>('POST', '/api/harness-versions/preview', draft),
  })
}

/** Store a new version made from an existing one, then re-read the list. */
export function useCreateHarnessVersion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (version: NewHarnessVersion) =>
      sendJson<HarnessVersion>('POST', '/api/harness-versions', version),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERSIONS_KEY }),
  })
}

/** How `rightId` differs from `leftId`; idle until both are chosen. */
export function useHarnessDiff(leftId: string | null, rightId: string | null) {
  return useQuery({
    queryKey: ['harness-diff', leftId, rightId],
    queryFn:
      leftId !== null && rightId !== null
        ? ({ signal }) =>
            getJson<HarnessDiff>(`/api/harness-versions/${leftId}/diff/${rightId}`, signal)
        : skipToken,
  })
}
