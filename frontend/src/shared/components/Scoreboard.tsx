import type { ReactElement, ReactNode } from 'react'
import type { ModelFill } from '@/shared/lib/modelColours.ts'

/**
 * A two-sided scoreboard in Final mix's slabs (#254, research design §33.5): edge to edge of the
 * window right under the top bar, each Agent on a solid fill of its Model with its name large, and
 * `children` (the score) on white between them. The side that is not thinking dims. Shared by the
 * Game viewer and the Experiment screen (#215).
 */
export function Scoreboard({
  left,
  right,
  children,
}: Readonly<{ left: ScoreboardSide; right: ScoreboardSide; children: ReactNode }>): ReactElement {
  return (
    <section
      aria-label="Scoreboard"
      data-full-bleed
      className="mx-[calc(50%-50vw)] grid h-26 shrink-0 grid-cols-[minmax(0,1fr)_190px_minmax(0,1fr)] max-lg:h-auto max-lg:min-h-18 max-lg:grid-cols-[minmax(0,1fr)_110px_minmax(0,1fr)] [@media(max-height:800px)]:h-18"
    >
      <Side side={left} edge="left" />
      {/* Muted text on white takes a dark grey: the page's muted colour is for dark glass. */}
      <div className="flex min-w-0 flex-col items-center justify-center gap-0.5 bg-scoreboard-middle px-2 text-center leading-tight text-scoreboard-middle-text [&_.text-muted-foreground]:text-scoreboard-middle-muted">
        {children}
      </div>
      <Side side={right} edge="right" />
    </section>
  )
}

/** The score's type in the middle: Final mix's 54px, 38px in a short window, 32px in a narrow one. */
export const SCOREBOARD_SCORE_CLASS =
  'font-scoreboard text-[54px] leading-none whitespace-nowrap tabular-nums max-lg:text-[32px] [@media(max-height:800px)]:text-[38px]'

export interface ScoreboardSide {
  /** Names the side for assistive technology. */
  readonly agentName: string
  readonly model: string
  /** The Agent's solid fill and the text colour on it. */
  readonly fill: ModelFill
  /** The line under the Model: the colour it plays and its setup, or how it did. */
  readonly details: ReactNode
  /** The other side is thinking: this one steps back. */
  readonly dimmed?: boolean
}

function Side({
  side: { agentName, model, fill, details, dimmed = false },
  edge,
}: Readonly<{ side: ScoreboardSide; edge: 'left' | 'right' }>): ReactElement {
  return (
    <div
      role="group"
      aria-label={agentName}
      // The names line up with the page's content: Final mix's `max(28px, 50vw - 760px)`.
      className={`flex min-w-0 flex-col justify-center px-[max(28px,calc(50vw-760px))] py-1 transition-[filter] duration-500 max-lg:px-3.5 motion-reduce:transition-none ${
        edge === 'right' ? 'text-right' : ''
      }`}
      style={{
        backgroundColor: fill.fill,
        color: fill.text,
        filter: dimmed ? 'saturate(0.7) brightness(0.84)' : undefined,
      }}
    >
      <p className="truncate font-scoreboard text-[clamp(30px,4vw,56px)] leading-none max-lg:text-2xl [@media(max-height:800px)]:text-4xl">
        {model}
      </p>
      <p className="truncate text-sm">{details}</p>
    </div>
  )
}
