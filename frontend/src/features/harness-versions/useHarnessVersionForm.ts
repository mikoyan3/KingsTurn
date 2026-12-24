import { useState } from 'react'
import {
  type HarnessDraft,
  type HarnessVersion,
  type TurnBudget,
  useCreateHarnessVersion,
} from './api.ts'
import { type Change, changesFrom } from './changes.ts'
import { type BudgetText, budgetText, checkNewVersion, withExplanation } from './draft.ts'
import { ApiError } from '@/shared/api/client.ts'
import { typedWholeNumber } from '@/shared/lib/typedNumber.ts'

/** The fields `TechnicalDetails.tsx` shows: a problem with one of them opens "Technical details". */
const TECHNICAL_FIELDS: readonly string[] = [
  'turn_message_template',
  'no_tool_call_reminder',
  'tool_call_protocol',
  'reasoning_effort',
  'temperature',
  'turn_budget',
]

function isTechnical(path: string): boolean {
  return TECHNICAL_FIELDS.includes(path.split('.')[0] ?? '')
}

/**
 * Why "Save AI setup" is off, in words; `null` when it is on. A setup built from zero has no source
 * (`changeCount` is `null`): only its note is needed.
 */
function saveBlockedBy(changeCount: number | null, note: string): string | null {
  const isNoteMissing = note.trim() === ''
  if (changeCount === null) return isNoteMissing ? 'Write why first.' : null
  if (changeCount === 0 && isNoteMissing) return 'Change something and write why first.'
  if (changeCount === 0) return 'Change something first.'
  if (isNoteMissing) return 'Write why first.'
  return null
}

/** The AI setup form's state: what is typed, what it changes, what is wrong with it, and saving. */
export interface HarnessVersionFormState {
  readonly draft: HarnessDraft
  readonly budget: BudgetText
  readonly note: string
  /** What the draft changes from its source; `null` for a setup built from zero. */
  readonly changes: readonly Change[] | null
  /** Why saving is off, in words; `null` when it is on. */
  readonly blockedBy: string | null
  readonly isSaving: boolean
  /** Why the last save failed; `null` when it did not. */
  readonly saveError: Error | null
  readonly isTechnicalOpen: boolean
  readonly toggleTechnical: () => void
  /** What is wrong with the field at `path`: by the contract's schema, else as the API refused it. */
  readonly problem: (path: string) => string | undefined
  readonly set: <K extends keyof HarnessDraft>(key: K, value: HarnessDraft[K]) => void
  readonly setLimit: (key: keyof TurnBudget, text: string) => void
  readonly askForExplanation: (isAsked: boolean) => void
  readonly setNote: (note: string) => void
  readonly save: () => void
}

/**
 * The state of the form that makes a new Harness version from `source` (`null`: from zero),
 * filled from `start`. A save that the schema or the API refuses opens "Technical details" when the
 * refused field is there. Over 40 lines because it is the form's one state: its parts read and set
 * the same draft.
 */
export function useHarnessVersionForm(
  start: HarnessDraft,
  source: HarnessVersion | null,
  onSaved: (saved: HarnessVersion) => void,
): HarnessVersionFormState {
  // The draft holds the last valid number of each Turn budget limit (for the preview); `budget`
  // holds what is typed, so an emptied field stays empty instead of becoming 0.
  const [draft, setDraft] = useState<HarnessDraft>(start)
  const [budget, setBudget] = useState(() => budgetText(start.turn_budget))
  const [note, setNote] = useState('')
  const [isTechnicalOpen, setIsTechnicalOpen] = useState(false)
  // Problems show from the first save on, and update as the fields change.
  const [isSaveTried, setIsSaveTried] = useState(false)
  const create = useCreateHarnessVersion()
  const checked = checkNewVersion(draft, budget, source?.id ?? null, note)
  const changes = source === null ? null : changesFrom(source, draft, budget)
  const blockedBy = saveBlockedBy(changes?.length ?? null, note)

  function save() {
    if (blockedBy !== null) return
    setIsSaveTried(true)
    if (!checked.ok) {
      if ([...checked.problems.keys()].some(isTechnical)) setIsTechnicalOpen(true)
      return
    }
    create.mutate(checked.version, {
      onSuccess: onSaved,
      onError: (error) => {
        if (error instanceof ApiError && [...error.fields.keys()].some(isTechnical)) {
          setIsTechnicalOpen(true)
        }
      },
    })
  }

  return {
    draft,
    budget,
    note,
    changes,
    blockedBy,
    isSaving: create.isPending,
    saveError: create.error,
    isTechnicalOpen,
    toggleTechnical: () => {
      setIsTechnicalOpen((current) => !current)
    },
    problem: (path) =>
      (isSaveTried && !checked.ok ? checked.problems.get(path) : undefined) ??
      (create.error instanceof ApiError ? create.error.fieldMessage(path) : undefined),
    set: (key, value) => {
      setDraft((current) => ({ ...current, [key]: value }))
    },
    setLimit: (key, text) => {
      setBudget((current) => ({ ...current, [key]: text }))
      setDraft((current) => ({
        ...current,
        turn_budget: {
          ...current.turn_budget,
          [key]: typedWholeNumber(text) ?? current.turn_budget[key],
        },
      }))
    },
    askForExplanation: (isAsked) => {
      setDraft((current) => withExplanation(current, isAsked))
    },
    setNote,
    save,
  }
}
