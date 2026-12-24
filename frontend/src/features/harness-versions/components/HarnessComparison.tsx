import { useId, useState, type ReactElement } from 'react'
import { type DiffRow, type HarnessDiff, type HarnessVersion, useHarnessDiff } from '../api.ts'
import { explanationText, fieldLabel } from '../fieldLabels.ts'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { toolName } from '@/shared/lib/toolNames.ts'
import { cn } from '@/shared/lib/utils.ts'

/** A removed line is marked "−" and an added one "+", so the diff never depends on colour alone. */
function markedLine(text: string | null, mark: '−' | '+', isChanged: boolean) {
  if (text === null) return ''
  return isChanged ? `${mark} ${text}` : text
}

/**
 * A key per row from its content, not its position: the same line keeps its key when lines are
 * added above it. A line repeated in one diff (two blank lines, say) is told apart by how often its
 * content came before.
 */
function keyed(rows: readonly DiffRow[]): { key: string; row: DiffRow }[] {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const content = JSON.stringify([row.kind, row.left, row.right])
    const count = seen.get(content) ?? 0
    seen.set(content, count + 1)
    return { key: `${content}#${String(count)}`, row }
  })
}

function TextDiffTable({ field, rows }: Readonly<{ field: string; rows: readonly DiffRow[] }>) {
  return (
    <table aria-label={fieldLabel(field)} className="w-full table-fixed font-mono text-xs">
      <caption className="mb-1 text-left font-sans text-sm font-medium">
        {fieldLabel(field)}
      </caption>
      <thead className="sr-only">
        <tr>
          <th>Left</th>
          <th>Right</th>
        </tr>
      </thead>
      <tbody>
        {keyed(rows).map(({ key, row }) => {
          const isChanged = row.kind !== 'same'
          return (
            <tr key={key} className="align-top">
              <td
                className={cn(
                  'px-2 whitespace-pre-wrap',
                  isChanged && row.left !== null && 'bg-destructive/10',
                )}
              >
                {markedLine(row.left, '−', isChanged)}
              </td>
              <td
                className={cn(
                  'px-2 whitespace-pre-wrap',
                  isChanged && row.right !== null && 'bg-primary/10',
                )}
              >
                {markedLine(row.right, '+', isChanged)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Every Tool either version offers, and which of the two does (#220). */
function ToolDiffTable({ left, right, tools }: Readonly<HarnessDiff>) {
  return (
    <table aria-label="Tools" className="w-full text-sm">
      <caption className="mb-1 text-left font-medium">Tools</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th scope="col">Tool</th>
          <th scope="col">{left.name}</th>
          <th scope="col">{right.name}</th>
        </tr>
      </thead>
      <tbody>
        {tools.map((tool) => (
          <tr key={tool.name} className={cn(tool.changed && 'font-medium')}>
            <th scope="row" className="text-left font-normal" title={tool.name}>
              {toolName(tool.name)}
              {tool.changed && <span className="sr-only"> (changed)</span>}
            </th>
            <td>{tool.left ? 'offered' : 'not offered'}</td>
            <td>{tool.right ? 'offered' : 'not offered'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A setting's value as the table shows it: the Explanation in words (#222), others as served. */
function settingText(field: string, value: string | number | null): string {
  if (field === 'explanation_sentence_version' && typeof value !== 'string') {
    return explanationText(value)
  }
  return value === null ? '—' : String(value)
}

function SettingDiffTable({ left, right, settings }: Readonly<HarnessDiff>) {
  return (
    <table aria-label="Settings" className="w-full text-sm">
      <caption className="mb-1 text-left font-medium">Settings</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th scope="col">Setting</th>
          <th scope="col">{left.name}</th>
          <th scope="col">{right.name}</th>
        </tr>
      </thead>
      <tbody>
        {settings.map((setting) => (
          <tr key={setting.field} className={cn(setting.changed && 'font-medium')}>
            <th scope="row" className="text-left font-normal">
              {fieldLabel(setting.field)}
              {setting.changed && <span className="sr-only"> (changed)</span>}
            </th>
            <td className="tabular-nums">{settingText(setting.field, setting.left)}</td>
            <td className="tabular-nums">{settingText(setting.field, setting.right)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** One of the two choices of what to compare. */
function VersionPicker({
  label,
  versions,
  value,
  onChange,
}: Readonly<{
  label: string
  versions: readonly HarnessVersion[]
  value: string | null
  onChange: (versionId: string | null) => void
}>) {
  const id = useId()
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <NativeSelectOption value="">Choose an AI setup</NativeSelectOption>
        {versions.map((version) => (
          <NativeSelectOption key={version.id} value={version.id}>
            {version.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

/**
 * Compare (product design §7): a side-by-side text diff of two versions and a table of settings. On
 * screen a Harness version is an "AI setup" (product design §11).
 */
export function HarnessComparison({
  versions,
}: Readonly<{ versions: readonly HarnessVersion[] }>): ReactElement {
  const [leftId, setLeftId] = useState<string | null>(null)
  const [rightId, setRightId] = useState<string | null>(null)
  const diff = useHarnessDiff(leftId, rightId)
  const headingId = useId()
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-lg border p-4">
      <h2 id={titleId} className="font-heading text-lg font-medium">
        Compare two AI setups
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <VersionPicker label="Compare" versions={versions} value={leftId} onChange={setLeftId} />
        <VersionPicker label="with" versions={versions} value={rightId} onChange={setRightId} />
      </div>
      {(leftId === null || rightId === null) && (
        <p className="text-sm text-muted-foreground">
          Choose two AI setups to see what differs: their prompts, tools and settings.
        </p>
      )}
      {diff.isLoading && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the comparison…
        </p>
      )}
      {diff.isError && <LoadError what="The comparison" reason={diff.error.message} />}
      {diff.data && (
        <section aria-labelledby={headingId} className="flex flex-col gap-4">
          <h3 id={headingId} className="font-heading text-base font-medium">
            {diff.data.left.name} → {diff.data.right.name}
          </h3>
          {diff.data.texts.map((text) =>
            text.changed ? (
              <TextDiffTable key={text.field} field={text.field} rows={text.rows} />
            ) : (
              <p key={text.field} className="text-sm text-muted-foreground">
                {fieldLabel(text.field)}: unchanged
              </p>
            ),
          )}
          <ToolDiffTable {...diff.data} />
          <SettingDiffTable {...diff.data} />
        </section>
      )}
    </section>
  )
}
