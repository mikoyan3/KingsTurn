import { useId, type ReactElement, type ReactNode } from 'react'
import { type HarnessDraft, useTools } from '../api.ts'
import { onCount } from '../draft.ts'
import { FIELD_LABELS, RANDOMNESS_LABEL } from '../fieldLabels.ts'

/**
 * Final mix's "This setup" pane for a setup built from zero (research design §33.20): what the
 * setup is, in four lines (its Tools, protocol, randomness and Explanation), instead of a list of
 * changes. There is nothing to compare with, so there is no change count and no warning. `children`
 * (the note, the preview and the buttons) follow.
 */
export function SetupSummaryPanel({
  draft,
  children,
}: Readonly<{ draft: HarnessDraft; children?: ReactNode }>): ReactElement {
  const headingId = useId()
  const tools = useTools()
  const rows: readonly (readonly [string, string])[] = [
    [
      'Tools',
      tools.data
        ? `${String(onCount(draft.tools, tools.data))} of ${String(tools.data.length)}`
        : `${String(draft.tools.length)} chosen`,
    ],
    [FIELD_LABELS.tool_call_protocol, draft.tool_call_protocol],
    [
      RANDOMNESS_LABEL,
      draft.temperature === null ? "Provider's default" : String(draft.temperature),
    ],
    [
      FIELD_LABELS.explanation_sentence_version,
      draft.explanation_sentence_version == null ? 'Not asked for' : 'Asked for',
    ],
  ]
  return (
    <section aria-labelledby={headingId} className="glass-panel flex flex-col gap-4 p-5.5 text-sm">
      <h2 id={headingId} className="font-heading text-2xl font-semibold">
        This setup
      </h2>
      <dl className="flex flex-col">
        {rows.map(([term, value]) => (
          <div key={term} className="flex items-baseline gap-3 border-t py-2">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="ml-auto text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  )
}
