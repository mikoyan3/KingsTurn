import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { ToolCall } from '../api/game.ts'
import { describeStep, stepKind, stepsBeforeMove, type StepKind, type Words } from '../steps.ts'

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
  const steps = stepsBeforeMove(toolCalls)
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
        <ol aria-label="Steps" aria-live="off" className="flex flex-col text-sm">
          {steps.map((call) => {
            const { text, answer } = describeStep(call)
            return (
              <TimelinePoint key={call.sequence} kind={stepKind(call)} colour={colour}>
                {text}
                {answer !== null && <span className="block text-muted-foreground">{answer}</span>}
              </TimelinePoint>
            )
          })}
          {ending !== undefined && (
            <TimelinePoint kind="move" colour={colour}>
              <strong className="font-bold">{ending}</strong>
            </TimelinePoint>
          )}
        </ol>
      )}
    </div>
  )
}

const DOT_CLASS: Readonly<Record<StepKind, string | undefined>> = {
  step: undefined,
  illegal: 'rotate-45 rounded-[2px] bg-illegal-try',
  move: 'bg-move-dot',
}

/** The part of a dot's look that takes the Agent's colour: none for an illegal try. */
function dotStyle(kind: StepKind, colour: string): CSSProperties | undefined {
  switch (kind) {
    case 'step':
      return { backgroundColor: colour }
    case 'illegal':
      return undefined
    case 'move':
      return { boxShadow: `0 0 0 4px ${colour}` }
  }
}

/** One point of the timeline: its dot, and the line down to the next point unless it is the last. */
function TimelinePoint({
  kind,
  colour,
  children,
}: Readonly<{ kind: StepKind; colour: string; children: ReactNode }>) {
  return (
    <li className="relative pb-3 pl-6 leading-[1.35] text-foreground after:absolute after:top-[19px] after:-bottom-0.75 after:left-2 after:w-px after:bg-foreground/25 last:pb-0 last:after:hidden">
      <span
        aria-hidden="true"
        className={cn('absolute top-1.5 left-1 size-[9px] rounded-full', DOT_CLASS[kind])}
        style={dotStyle(kind, colour)}
      />
      {children}
    </li>
  )
}
