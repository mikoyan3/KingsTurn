import { useId, type ReactElement } from 'react'
import { Label } from '@/shared/ui/label.tsx'
import { Switch } from '@/shared/ui/switch.tsx'

/**
 * Whether a new Harness version asks for an Explanation with every Move (#222, research design §24,
 * §29). The sentence itself is fixed and versioned by the API; the preview shows it.
 */
export function ExplanationSwitch({
  isOn,
  onToggle,
}: Readonly<{ isOn: boolean; onToggle: (isOn: boolean) => void }>): ReactElement {
  const id = useId()
  const descriptionId = useId()
  return (
    <div className="flex items-start gap-3">
      <Switch
        id={id}
        checked={isOn}
        onCheckedChange={onToggle}
        aria-describedby={descriptionId}
        className="mt-0.5"
      />
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={id}>Ask for an Explanation with every Move</Label>
        <p id={descriptionId} className="text-xs text-muted-foreground">
          Adds one fixed sentence to the system prompt asking for one or two sentences on why the
          Model chose its Move. It uses the text Tool-call protocol, under which every Model tried
          wrote one. Asking can change how a Model plays, so compare it with a version that does not
          ask.
        </p>
      </div>
    </div>
  )
}
