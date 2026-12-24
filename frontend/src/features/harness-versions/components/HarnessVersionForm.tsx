import type { ReactElement, ReactNode } from 'react'
import type { HarnessDraft, HarnessVersion } from '../api.ts'
import type { Change } from '../changes.ts'
import { useHarnessVersionForm } from '../useHarnessVersionForm.ts'
import { ChangeNoteField } from './ChangeNoteField.tsx'
import { ChangesPanel } from './ChangesPanel.tsx'
import { HarnessPreviewPanel } from './HarnessPreviewPanel.tsx'
import { SaveButtons } from './SaveButtons.tsx'
import { SetupFields } from './SetupFields.tsx'
import { SetupSummaryPanel } from './SetupSummaryPanel.tsx'
import { ToolSwitches } from './ToolSwitches.tsx'

/**
 * Final mix's AI setup form in three panes (product design §7, research design §33.10, §33.19,
 * §33.20): the form, the Tools, and a side pane with the required Change note, the preview and the
 * buttons. Made from `source` (which never changes), the side pane is "What you changed" and Save is
 * off until something changed; built from zero (`source` is `null`, the form starts from `start`)
 * it is "This setup", a summary, and the note is "Why this setup?". Saving checks the fields with
 * the API contract's schema and shows what is wrong at each field (opening "Technical details" when
 * the field is there); then it stores a new version. Save says under it why it is off.
 */
export function HarnessVersionForm({
  start,
  source,
  onSaved,
  onCancel,
}: Readonly<{
  start: HarnessDraft
  source: HarnessVersion | null
  onSaved: (saved: HarnessVersion) => void
  onCancel: () => void
}>): ReactElement {
  const form = useHarnessVersionForm(start, source, onSaved)
  const { draft, saveError } = form

  return (
    <form
      aria-label={source === null ? 'New AI setup' : `New version from ${source.name}`}
      onSubmit={(event) => {
        event.preventDefault()
        form.save()
      }}
      noValidate
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_310px]"
    >
      <SetupFields form={form} />
      <ToolSwitches
        chosen={draft.tools}
        source={source}
        onChange={(tools) => form.set('tools', tools)}
      />
      <div className="min-w-0 lg:sticky lg:top-24">
        <SidePane source={source} changes={form.changes} draft={draft}>
          <ChangeNoteField
            label={source === null ? 'Why this setup?' : 'Why this change?'}
            note={form.note}
            problem={form.problem('change_note')}
            onChange={form.setNote}
          />
          <HarnessPreviewPanel draft={draft} />
          {saveError && (
            <p role="alert" className="text-destructive">
              {saveError.message}
            </p>
          )}
          <SaveButtons blockedBy={form.blockedBy} isSaving={form.isSaving} onCancel={onCancel} />
        </SidePane>
      </div>
    </form>
  )
}

/** "What you changed" for a version made from `source`, else "This setup" (§33.20). */
function SidePane({
  source,
  changes,
  draft,
  children,
}: Readonly<{
  source: HarnessVersion | null
  changes: readonly Change[] | null
  draft: HarnessDraft
  children: ReactNode
}>) {
  return source === null || changes === null ? (
    <SetupSummaryPanel draft={draft}>{children}</SetupSummaryPanel>
  ) : (
    <ChangesPanel sourceName={source.name} changes={changes}>
      {children}
    </ChangesPanel>
  )
}
