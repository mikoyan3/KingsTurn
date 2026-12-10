import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { z } from 'zod'
import { getJson, sendJson } from '@/shared/api/client.ts'
import {
  zHarnessDiffResponse,
  zHarnessPreviewResponse,
  zHarnessVersionEntryResponse,
  zToolSetResponse,
  type DiffRowResponse,
  type HarnessDiffResponse,
  type HarnessDraftRequest,
  type HarnessPreviewResponse,
  type HarnessVersionEntryResponse,
  type NewHarnessVersionRequest,
  type ToolSetResponse,
  type TurnBudgetResponse,
} from '@/shared/api/contract.ts'

// The Harness version API, typed by the generated API contract (ADR-0030).

/** The limits a Harness version puts on one Turn. */
export type TurnBudget = TurnBudgetResponse
/** A Harness version's whole configuration, as the form edits it (`HarnessDraftRequest`). */
export type HarnessDraft = HarnessDraftRequest
/**
 * A stored Harness version with its lineage (`GET /api/harness-versions`, #28): `based_on_id` is
 * the version it was made from (`null` for a first version), `change_note` what changed and why.
 */
export type HarnessVersion = HarnessVersionEntryResponse
/** A new version made from an existing one (`POST /api/harness-versions`). */
export type NewHarnessVersion = NewHarnessVersionRequest
/**
 * What a Model would receive in the sample position (`POST /api/harness-versions/preview`);
 * `function_names` is empty under the `text` protocol.
 */
export type HarnessPreview = HarnessPreviewResponse
export type DiffRow = DiffRowResponse
/** Two versions compared (`GET /api/harness-versions/{left}/diff/{right}`). */
export type HarnessDiff = HarnessDiffResponse
/** A Tool set a Harness version can name, with its Tools as a Model is offered them. */
export type ToolSet = ToolSetResponse

const VERSIONS_KEY = ['harness-versions'] as const

const zHarnessVersions = z.array(zHarnessVersionEntryResponse).readonly()

/** Every Harness version, oldest first. */
export function useHarnessVersions(): UseQueryResult<readonly HarnessVersion[]> {
  return useQuery({
    queryKey: VERSIONS_KEY,
    queryFn: ({ signal }) => getJson('/api/harness-versions', zHarnessVersions, signal),
  })
}

const zToolSets = z.array(zToolSetResponse).readonly()

/** Every Tool set the API's Tool server serves (`GET /api/tool-sets`, #143), in ladder order. */
export function useToolSets(): UseQueryResult<readonly ToolSet[]> {
  return useQuery({
    queryKey: ['tool-sets'],
    queryFn: ({ signal }) => getJson('/api/tool-sets', zToolSets, signal),
  })
}

/** The URL that downloads a version as a JSON file. */
export function harnessExportUrl(versionId: string): string {
  return `/api/harness-versions/${versionId}/export`
}

/** Render a draft's exact prompts for the sample position. */
export function usePreviewHarness(): UseMutationResult<HarnessPreview, Error, HarnessDraft> {
  return useMutation({
    mutationFn: (draft: HarnessDraft) =>
      sendJson('POST', '/api/harness-versions/preview', draft, zHarnessPreviewResponse),
  })
}

/** Store a new version made from an existing one, then re-read the list. */
export function useCreateHarnessVersion(): UseMutationResult<
  HarnessVersion,
  Error,
  NewHarnessVersion
> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (version: NewHarnessVersion) =>
      sendJson('POST', '/api/harness-versions', version, zHarnessVersionEntryResponse),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERSIONS_KEY }),
  })
}

/** How `rightId` differs from `leftId`; idle until both are chosen. */
export function useHarnessDiff(
  leftId: string | null,
  rightId: string | null,
): UseQueryResult<HarnessDiff> {
  return useQuery({
    queryKey: ['harness-diff', leftId, rightId],
    queryFn:
      leftId !== null && rightId !== null
        ? ({ signal }) =>
            getJson(`/api/harness-versions/${leftId}/diff/${rightId}`, zHarnessDiffResponse, signal)
        : skipToken,
  })
}
