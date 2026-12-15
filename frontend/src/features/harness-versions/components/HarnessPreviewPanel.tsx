import { useId, type ReactElement } from 'react'
import { type HarnessDraft, usePreviewHarness } from '../api.ts'
import { Button } from '@/shared/ui/button.tsx'

/**
 * Preview (product design §7): the exact system prompt and Turn message a Model would receive for
 * the sample position under the draft as it stands, rendered by the API the way a Game renders it.
 */
export function HarnessPreviewPanel({ draft }: Readonly<{ draft: HarnessDraft }>): ReactElement {
  const preview = usePreviewHarness()
  const headingId = useId()
  const systemId = useId()
  const turnId = useId()
  // A preview shows only the draft it was made from: any edit makes a new draft object.
  const shown = preview.variables === draft ? preview.data : undefined

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={preview.isPending}
          className="w-full"
          onClick={() => preview.mutate(draft)}
        >
          Preview what the model reads
        </Button>
      </div>
      {preview.isError && preview.variables === draft && (
        <p role="alert" className="text-sm text-destructive">
          {preview.error.message}
        </p>
      )}
      {shown && (
        <section
          aria-labelledby={headingId}
          className="flex flex-col gap-2 rounded-md bg-muted/50 p-3"
        >
          <h3 id={headingId} className="text-sm font-medium">
            Preview
          </h3>
          <p className="text-xs text-muted-foreground">
            Sample position after 1. e4 e5 2. Nf3, Black to move: {shown.fen}
          </p>
          <h4 id={systemId} className="text-xs font-medium">
            System prompt sent
          </h4>
          <pre aria-labelledby={systemId} className="text-xs whitespace-pre-wrap">
            {shown.system_prompt}
          </pre>
          <h4 id={turnId} className="text-xs font-medium">
            Turn message sent
          </h4>
          <pre aria-labelledby={turnId} className="text-xs whitespace-pre-wrap">
            {shown.turn_message}
          </pre>
          <p className="text-xs text-muted-foreground">
            {shown.function_names.length > 0
              ? `Function definitions sent: ${shown.function_names.join(', ')}.`
              : 'No function definitions are sent under text: the Tools are described in the system prompt.'}
          </p>
        </section>
      )}
    </div>
  )
}
