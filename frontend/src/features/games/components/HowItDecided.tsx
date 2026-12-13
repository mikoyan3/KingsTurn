import { CircleAlert } from 'lucide-react'
import { useId, type ReactElement } from 'react'
import type { ToolCall } from '../api/game.ts'
import { stepText, type Words } from '../steps.ts'

/**
 * How an Agent decided (product design §11, #210): what the Model said first, each part under its
 * label ("Reasoning", "Explanation" or "Message"), then its steps in plain words. A part with
 * nothing in it is not shown at all, so a Turn without words shows only its steps and there is
 * never an empty box.
 */
export function HowItDecided({
  words,
  toolCalls,
}: Readonly<{ words: readonly Words[]; toolCalls: readonly ToolCall[] }>): ReactElement {
  const stepsId = useId()
  return (
    <div className="flex flex-col gap-3">
      {words.map(({ label, text }) => (
        <div key={label}>
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </h3>
          <p className="max-h-48 overflow-auto text-sm whitespace-pre-wrap text-foreground">
            {text}
          </p>
        </div>
      ))}
      {toolCalls.length > 0 && (
        <div>
          <h3
            id={stepsId}
            className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            Steps
          </h3>
          {/* Not announced step by step (every 112 ms at 4×): the status says who is thinking. */}
          <ol aria-labelledby={stepsId} aria-live="off" className="flex flex-col gap-1 text-sm">
            {toolCalls.map((call) => (
              <li key={call.sequence} className="flex items-start gap-2 text-foreground">
                {call.validity === 'valid' ? (
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-current opacity-60"
                  />
                ) : (
                  // The words say what went wrong; the icon only marks it.
                  <CircleAlert
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                  />
                )}
                <span>{stepText(call)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
