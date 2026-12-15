import { useId, type ReactElement, type ReactNode } from 'react'
import { Warning } from '@/shared/components/Warning.tsx'
import type { Change } from '../changes.ts'

/**
 * Final mix's "What you changed" pane (#221, ADR-0036, research design §33.10): what a new Harness
 * version changes from the one it is made from. With more than one change it warns that a difference
 * in play will have no single cause; it never blocks saving. Screen readers hear the list when it
 * changes, after what they are reading. `children` (the note, the preview and the buttons) follow.
 */
export function ChangesPanel({
  sourceName,
  changes,
  children,
}: Readonly<{
  sourceName: string
  changes: readonly Change[]
  children?: ReactNode
}>): ReactElement {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="glass-panel flex flex-col gap-4 p-5.5 text-sm">
      <div>
        <h2 id={headingId} className="font-heading text-2xl font-semibold">
          What you changed
        </h2>
        <p className="break-words text-muted-foreground">Compared with &apos;{sourceName}&apos;</p>
      </div>
      <div role="status" className="flex flex-col gap-3">
        {changes.length === 0 ? (
          <p>Nothing changed yet.</p>
        ) : (
          <ul className="flex flex-col">
            {changes.map(({ key, text }) => (
              <li key={key} className="border-t py-2 break-words">
                {text}
              </li>
            ))}
          </ul>
        )}
        {changes.length > 1 && (
          <Warning>
            {`You changed ${String(changes.length)} things, so you won't know which one caused a difference.`}
          </Warning>
        )}
      </div>
      {children}
    </section>
  )
}
