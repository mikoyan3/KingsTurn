import type { ReactElement } from 'react'
import { MAX_CAP_USD, MAX_ESTIMATED_PAIRS, MAX_SUITE_LENGTH } from '../experimentDraft.ts'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'

/**
 * The New experiment form's Opening suite and Spending cap, and the number of Game pairs that the
 * pre-start estimate is for. The number fields keep their text, so an empty one is an error.
 */
export function ExperimentSettingsFields({
  openingSuite,
  onOpeningSuiteChange,
  cap,
  isCapValid,
  onCapChange,
  pairs,
  isPairsValid,
  onPairsChange,
}: Readonly<{
  openingSuite: string
  onOpeningSuiteChange: (text: string) => void
  cap: string
  isCapValid: boolean
  onCapChange: (text: string) => void
  pairs: string
  isPairsValid: boolean
  onPairsChange: (text: string) => void
}>): ReactElement {
  return (
    <div className="flex flex-wrap gap-5">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="experiment-suite">Opening suite</Label>
        <Input
          id="experiment-suite"
          className="w-28"
          value={openingSuite}
          maxLength={MAX_SUITE_LENGTH}
          onChange={(e) => {
            onOpeningSuiteChange(e.target.value)
          }}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="experiment-cap">Spending cap (USD)</Label>
        <Input
          id="experiment-cap"
          className="w-28 tabular-nums"
          inputMode="decimal"
          value={cap}
          aria-invalid={!isCapValid}
          aria-describedby={
            isCapValid ? 'experiment-cap-hint' : 'experiment-cap-hint experiment-cap-error'
          }
          onChange={(e) => {
            onCapChange(e.target.value)
          }}
        />
        <span id="experiment-cap-hint" className="text-xs text-muted-foreground">
          {`More than $0, at most $${MAX_CAP_USD}.`}
        </span>
        {!isCapValid && (
          <span id="experiment-cap-error" className="text-xs font-medium text-destructive">
            {`Enter an amount above $0 and at most $${MAX_CAP_USD}.`}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="experiment-pairs">Game pairs per pairing (estimate)</Label>
        <Input
          id="experiment-pairs"
          className="w-28 tabular-nums"
          inputMode="numeric"
          value={pairs}
          aria-invalid={!isPairsValid}
          aria-describedby={isPairsValid ? undefined : 'experiment-pairs-error'}
          onChange={(e) => {
            onPairsChange(e.target.value)
          }}
        />
        {/* Pairs only feed the estimate, never the Experiment: a wrong number holds back the
            estimate, not Create, and the words say so. */}
        {!isPairsValid && (
          <span id="experiment-pairs-error" className="text-xs font-medium text-destructive">
            {`No estimate until this is a whole number from 1 to ${MAX_ESTIMATED_PAIRS}.`}
          </span>
        )}
      </div>
    </div>
  )
}
