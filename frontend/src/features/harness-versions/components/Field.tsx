import { useId, type ReactElement, type ReactNode } from 'react'
import { Label } from '@/shared/ui/label.tsx'

/** What a control needs to announce what is wrong with its field. */
interface FieldErrorProps {
  'aria-invalid'?: true
  'aria-describedby'?: string
}

/** A labelled control; `error` (what is wrong with this field) is shown under it. */
export function Field({
  label,
  error,
  children,
}: Readonly<{
  label: string
  error?: string | undefined
  children: (id: string, errorProps: FieldErrorProps) => ReactNode
}>): ReactElement {
  const id = useId()
  const errorId = useId()
  const errorProps: FieldErrorProps =
    error === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': errorId }
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id, errorProps)}
      {error !== undefined && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
