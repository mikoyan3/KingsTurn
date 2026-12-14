import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { ToolCall } from '../api/game.ts'
import { describeStep, isPlayedMove, type Words } from '../steps.ts'

/**
 * How an Agent decided (product design §11, #210), in Final mix's look (#254): what the Model said
 * first, each part under a small label ("Reasoning", "Explanation" or "Message"), then its steps as
 * a timeline: a dot in the Model's colour per step, with what the Tool answered under it, an illegal
 * try a pink diamond, and the Move last in bold. A part with nothing in it is not shown at all, so
 * there is never an empty box.
 */
export function HowItDecided({
  words,
  toolCalls,
  colour,
  ending,
}: Readonly<{
  words: readonly Words[]
  toolCalls: readonly ToolCall[]
  /** The Agent's colour: its dots and the ring of its Move. */
  colour: string
  /** The Turn's last step, in bold: "Played e4". None while the Turn is still being decided. */
  ending?: string
}>): ReactElement {
  // The Move is its own last step, so the call that played it is not a step before it.
  const steps = toolCalls.filter((call) => !isPlayedMove(call))
  return (
    <div className="flex flex-col gap-4">
      {words.map(({ label, text }) => (
        <div key={label}>
          <h3 className="text-sm text-muted-foreground">{label}</h3>
          <p className="max-h-48 overflow-auto font-heading text-lg leading-[1.35] font-medium whitespace-pre-wrap text-foreground">
            {text}
          </p>
        </div>
      ))}
      {(steps.length > 0 || ending !== undefined) && (
        // Not announced step by step (every 112 ms at 4×): the status says who is thinking.
        <ol
          aria-label="Steps"
          aria-live="off"
          className="flex flex-col text-sm"
          style={{ '--c': colour } as CSSProperties}
        >
          {steps.map((call) => {
            const { text, answer } = describeStep(call)
            return (
              <Step key={call.sequence} bad={call.validity !== 'valid'}>
                {text}
                {answer !== null && <span className="block text-muted-foreground">{answer}</span>}
              </Step>
            )
          })}
          {ending !== undefined && (
            <Step move>
              <strong className="font-bold">{ending}</strong>
            </Step>
          )}
        </ol>
      )}
    </div>
  )
}

/** One point of the timeline: its dot, and the line down to the next point unless it is the last. */
function Step({
  bad = false,
  move = false,
  children,
}: Readonly<{ bad?: boolean; move?: boolean; children: ReactNode }>) {
  return (
    <li className="relative pb-3 pl-6 leading-[1.35] text-foreground after:absolute after:top-[19px] after:-bottom-0.75 after:left-2 after:w-px after:bg-foreground/25 last:pb-0 last:after:hidden">
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-1.5 left-1 size-[9px] rounded-full bg-(--c)',
          bad && 'rotate-45 rounded-[2px] bg-[#ff8a80]',
          move && 'bg-white shadow-[0_0_0_4px_var(--c)]',
        )}
      />
      {children}
    </li>
  )
}
