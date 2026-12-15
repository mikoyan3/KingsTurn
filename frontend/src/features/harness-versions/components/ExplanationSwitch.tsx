import { useId, type ReactElement } from 'react'
import { Label } from '@/shared/ui/label.tsx'
import { Switch } from '@/shared/ui/switch.tsx'

/**
 * Whether a new Harness version asks for an Explanation with every Move (#222, research design §24,
 * §29), as Final mix's switch row (§33.10): the label and a line under it, the switch at the right.
 * The sentence itself is fixed and versioned by the API; the preview shows it.
 */
export function ExplanationSwitch({
  isOn,
  onToggle,
}: Readonly<{ isOn: boolean; onToggle: (isOn: boolean) => void }>): ReactElement {
  const id = useId()
  const descriptionId = useId()
  return (
    <div className="flex items-start gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Label htmlFor={id}>Ask for an explanation</Label>
        <p id={descriptionId} className="text-sm text-muted-foreground">
          One or two sentences with every move. It uses the text protocol, under which every model
          tried wrote one. Asking can change how a model plays, so compare it with a setup that does
          not ask.
        </p>
      </div>
      <Switch
        id={id}
        checked={isOn}
        onCheckedChange={onToggle}
        aria-describedby={descriptionId}
        className="mt-0.5 ml-auto shrink-0"
      />
    </div>
  )
}
