import { useId, type ReactElement } from 'react'
import { Term } from '@/shared/components/Term.tsx'
import { barShare, MEASURES, type Measure, type PlayedChoice, type Shown } from '../play.ts'
import { choiceColour, choiceLabel } from '../selection.ts'

/**
 * "How they played" (research design §33.12): Final mix's bar rows, one measure after another.
 * Each choice's row is its name, a bar in its colour and the value; the bar is only for the eye,
 * the value says the number, and a missing one says why instead of drawing a bar.
 */
export function PlayBars({ played }: Readonly<{ played: readonly PlayedChoice[] }>): ReactElement {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="glass-panel min-w-0 p-5.5">
      <h2 id={headingId} className="font-heading text-2xl font-bold">
        How they played
      </h2>
      {MEASURES.map((measure) => (
        <MeasureBars key={measure.label} measure={measure} played={played} />
      ))}
    </section>
  )
}

function MeasureBars({
  measure,
  played,
}: Readonly<{ measure: Measure; played: readonly PlayedChoice[] }>): ReactElement {
  const headingId = useId()
  const choices = played.map(({ choice }) => choice)
  const rows = played.map((entry) => ({ choice: entry.choice, value: measure.show(entry) }))
  const shown = rows.map(({ value }) => value)
  return (
    <>
      <h3 id={headingId} className="mt-4 mb-1.5 text-[15px] font-semibold">
        <MeasureName measure={measure} />
      </h3>
      <ul
        aria-labelledby={headingId}
        className="grid grid-cols-[130px_1fr_auto] items-center gap-x-3 gap-y-1.5 tabular-nums"
      >
        {rows.map(({ choice, value }) => {
          const share = barShare(measure, value, shown)
          return (
            <li key={choice.key} className="col-span-3 grid grid-cols-subgrid items-center">
              {/* Setup names are longer than Final mix's examples: they wrap, never cut off. */}
              <span className="min-w-0 text-sm leading-tight break-words text-muted-foreground">
                {choiceLabel(choice, choices)}
              </span>
              <span className="sr-only">: </span>
              <span aria-hidden="true" className="h-3">
                {share !== null && (
                  <span
                    className="block h-3 min-w-0.5 rounded-r-[4px]"
                    style={{
                      width: `${String(share * 100)}%`,
                      backgroundColor: choiceColour(choice, choices),
                    }}
                  />
                )}
              </span>
              <Value shown={value} />
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** A measure's name, its plain words in a `Term` when they replace a glossary term. */
function MeasureName({ measure }: Readonly<{ measure: Measure }>): ReactElement {
  const { label, term } = measure
  if (term === undefined || !label.startsWith(term.words)) return <>{label}</>
  return (
    <>
      <Term exact={term.exact}>{term.words}</Term>
      {label.slice(term.words.length)}
    </>
  )
}

/** A number, or a dash with the reason it is missing, so it never reads as zero. */
function Value({ shown }: Readonly<{ shown: Shown }>): ReactElement {
  if ('text' in shown) return <span className="text-right font-semibold">{shown.text}</span>
  return (
    <span className="text-right text-muted-foreground">
      — <span className="text-xs">{shown.missing}</span>
    </span>
  )
}
