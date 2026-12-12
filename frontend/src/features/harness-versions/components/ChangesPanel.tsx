import { TriangleAlert } from 'lucide-react'
import { useId, type ReactElement } from 'react'
import type { Change } from '../changes.ts'

/**
 * What a new Harness version changes from the one it is made from (#221, ADR-0036). With more than one
 * change it warns that a difference in play will have no single cause; it never blocks saving. Screen
 * readers hear the list when it changes, after what they are reading.
 */
export function ChangesPanel({
  sourceName,
  changes,
}: Readonly<{ sourceName: string; changes: readonly Change[] }>): ReactElement {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="glass-panel flex flex-col gap-3 p-4 text-sm">
      <div>
        <h3 id={headingId} className="font-heading font-medium">
          What you changed
        </h3>
        <p className="text-xs break-words text-muted-foreground">Compared with {sourceName}</p>
      </div>
      <div role="status" className="flex flex-col gap-3">
        {changes.length === 0 ? (
          <p>Nothing changed yet.</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {changes.map(({ key, text }) => (
              <li key={key} className="py-1.5 break-words">
                {text}
              </li>
            ))}
          </ul>
        )}
        {changes.length > 1 && (
          <p className="flex gap-2 rounded-md border border-ring p-3">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {`You changed ${String(changes.length)} things, so you won't know which one caused a difference.`}
          </p>
        )}
      </div>
    </section>
  )
}
