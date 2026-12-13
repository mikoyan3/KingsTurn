import { useId, type ReactElement } from 'react'
import { MEASURES, type PlayedChoice, type Shown } from '../play.ts'
import { ChoiceHeader } from './SetupTable.tsx'

/** How the chosen Agents played: one row per measure, one column per choice. */
export function PlayTable({ played }: Readonly<{ played: readonly PlayedChoice[] }>): ReactElement {
  const headingId = useId()
  const choices = played.map(({ choice }) => choice)
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-lg font-semibold">
        How they played
      </h2>
      <div className="overflow-x-auto">
        <table aria-labelledby={headingId} className="w-full table-fixed text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className="w-48 px-3 py-2 text-left font-normal">
                <span className="sr-only">Measure</span>
              </th>
              {choices.map((choice) => (
                <ChoiceHeader key={choice.key} choice={choice} choices={choices} />
              ))}
            </tr>
          </thead>
          <tbody>
            {MEASURES.map((measure) => (
              <tr key={measure.label} className="border-t">
                <th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">
                  {measure.label}
                </th>
                {played.map((entry) => (
                  <td key={entry.choice.key} className="px-3 py-2">
                    <Value shown={measure.show(entry)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** A number, or a dash with the reason it is missing, so it never reads as zero. */
function Value({ shown }: Readonly<{ shown: Shown }>): ReactElement {
  if ('text' in shown) return <>{shown.text}</>
  return (
    <span className="text-muted-foreground">
      — <span className="text-xs">{shown.missing}</span>
    </span>
  )
}
