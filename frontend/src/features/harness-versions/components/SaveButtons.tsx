import { useId, type ReactElement } from 'react'
import { Button } from '@/shared/ui/button.tsx'

/** "Save AI setup", with why it is off under it, and Cancel. */
export function SaveButtons({
  blockedBy,
  isSaving,
  onCancel,
}: Readonly<{
  blockedBy: string | null
  isSaving: boolean
  onCancel: () => void
}>): ReactElement {
  const reasonId = useId()
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="submit"
        className="w-full"
        disabled={blockedBy !== null || isSaving}
        aria-describedby={blockedBy === null ? undefined : reasonId}
      >
        Save AI setup
      </Button>
      {blockedBy !== null && (
        <p id={reasonId} className="text-xs text-muted-foreground">
          {blockedBy}
        </p>
      )}
      <Button type="button" variant="outline" className="w-full" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  )
}
