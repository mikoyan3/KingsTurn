import { useId, type ReactElement } from 'react'
import { topChances, type MatchGame } from '../miniMatches.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'

/** The drawing's units: the middle is even, its top edge +1 and its bottom edge −1. */
const HALF = 20
/** Winning chances closer to 0 than this are even: below it a lost chance is no Inaccuracy. */
const EVEN = 0.1

/**
 * Who was ahead in a judged Game (#217): the Winning chances after each Move as steps, filled in the
 * colour of the Agent that is ahead, from the view of the Agent on top. So the same Agent is on top in
 * both Games of a pair, whichever colour it plays. Drawn without the chart library: it is a glance,
 * and the Game viewer has the graph with its values. Nothing for a Game without a judged Move. It
 * draws itself from left to right when shown (#263), unless the reader asks for reduced motion.
 */
export function AdvantageLine({
  matchGame,
  className,
}: Readonly<{ matchGame: MatchGame; className?: string }>): ReactElement | null {
  const clip = useId()
  const drawIn = useMotionClass('draw-in')
  const chances = topChances(matchGame)
  const last = chances?.at(-1)
  if (!chances || last === undefined) return null

  const { top, bottom } = matchGame
  const steps = chances
    .map((value, index) => `V${String(HALF - value * HALF)}H${String(index + 1)}`)
    .join('')
  const ahead = chances.filter((value) => value > 0).length
  const end = Math.abs(last) < EVEN ? 'about even' : last > 0 ? top.name : bottom.name
  const width = chances.length
  return (
    <svg
      role="img"
      aria-label={`Who was ahead, ${top.name} on top: ${top.name} after ${formatNumber(ahead)} of ${formatNumber(width)} moves, ${end} at the end`}
      viewBox={`0 0 ${String(width)} ${String(2 * HALF)}`}
      preserveAspectRatio="none"
      className={cn('block h-10 w-full rounded-sm bg-muted/50', drawIn, className)}
    >
      <clipPath id={`${clip}-top`}>
        <rect width={width} height={HALF} />
      </clipPath>
      <clipPath id={`${clip}-bottom`}>
        <rect y={HALF} width={width} height={HALF} />
      </clipPath>
      {[
        { half: 'top', colour: top.colour },
        { half: 'bottom', colour: bottom.colour },
      ].map(({ half, colour }) => (
        <path
          key={half}
          d={`M0 ${String(HALF)}${steps}V${String(HALF)}Z`}
          clipPath={`url(#${clip}-${half})`}
          style={{ fill: colour }}
        />
      ))}
      <line
        x2={width}
        y1={HALF}
        y2={HALF}
        vectorEffect="non-scaling-stroke"
        className="stroke-foreground/60"
      />
    </svg>
  )
}
