import { useId, type ReactElement } from 'react'
import { MAX_LENGTH } from '../draft.ts'
import { Term } from '@/shared/components/Term.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { Textarea } from '@/shared/ui/textarea.tsx'

/** The required Change note, under the question `label`; `problem` says what is wrong with it. */
export function ChangeNoteField({
  label,
  note,
  problem,
  onChange,
}: Readonly<{
  label: string
  note: string
  problem: string | undefined
  onChange: (note: string) => void
}>): ReactElement {
  const id = useId()
  const hintId = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={3}
        required
        aria-invalid={problem !== undefined || undefined}
        aria-describedby={hintId}
        maxLength={MAX_LENGTH.change_note}
        value={note}
        onChange={(e) => {
          onChange(e.target.value)
        }}
      />
      <p
        id={hintId}
        className={
          problem !== undefined ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
        }
      >
        {problem ?? (
          <>
            Required. It is kept with the setup as its <Term exact="Change note">reason</Term>.
          </>
        )}
      </p>
    </div>
  )
}
