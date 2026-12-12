import type { ReactElement, ReactNode } from 'react'

/**
 * A two-sided scoreboard (product design §11): one Agent on each side, its Model large and its
 * colour as a thick edge that fades towards the middle, and `children` (the score) between them.
 * Shared by the Game viewer and the Experiment screen (#215).
 */
export function Scoreboard({
  left,
  right,
  children,
}: Readonly<{ left: ScoreboardSide; right: ScoreboardSide; children: ReactNode }>): ReactElement {
  return (
    <section
      aria-label="Scoreboard"
      className="glass-panel grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] overflow-hidden"
    >
      <Side side={left} edge="left" />
      <div className="flex flex-col items-center justify-center px-3 py-2 text-center max-lg:max-w-40">
        {children}
      </div>
      <Side side={right} edge="right" />
    </section>
  )
}

export interface ScoreboardSide {
  /** Names the side for assistive technology. */
  readonly agentName: string
  readonly model: string
  readonly colour: string
  /** The line under the Model: its setup, the colour it plays, how it did. */
  readonly details: ReactNode
}

function Side({
  side: { agentName, model, colour, details },
  edge,
}: Readonly<{ side: ScoreboardSide; edge: 'left' | 'right' }>): ReactElement {
  const left = edge === 'left'
  return (
    <div
      role="group"
      aria-label={agentName}
      className={`flex min-w-0 flex-col justify-center gap-1 px-3 py-2 lg:px-6 ${
        left ? 'border-l-8' : 'border-r-8 text-right'
      }`}
      style={{
        borderColor: colour,
        // Fades towards the score, so the text stands on mostly plain glass.
        backgroundImage: `linear-gradient(to ${left ? 'right' : 'left'}, color-mix(in oklab, ${colour} 30%, transparent), transparent)`,
      }}
    >
      <p className="font-scoreboard text-xl wrap-anywhere lg:text-3xl">{model}</p>
      <p className="text-sm wrap-anywhere">{details}</p>
    </div>
  )
}
