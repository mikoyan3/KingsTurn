import type { ReactElement } from 'react'
import { type HarnessVersion, harnessExportUrl } from '../api.ts'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { formatDate } from '@/shared/lib/format.ts'
import { offeredToolsText } from '@/shared/lib/toolNames.ts'

/** Every Harness version, oldest first, with its change note and the version it was made from. */
export function HarnessVersionList({
  versions,
  onNewVersion,
}: Readonly<{
  versions: readonly HarnessVersion[]
  onNewVersion: (version: HarnessVersion) => void
}>): ReactElement {
  const names = new Map(versions.map((version) => [version.id, version.name]))
  return (
    <ul aria-label="Harness versions" className="flex flex-col gap-3">
      {versions.map((version) => (
        <li key={version.id} className="rounded-lg border p-4">
          <h2 className="font-heading text-lg font-medium">{version.name}</h2>
          <p className="text-sm text-muted-foreground">
            {version.based_on_id === null
              ? `First version, ${formatDate(version.created_at)}`
              : `Made from ${names.get(version.based_on_id) ?? 'an unknown version'} on ${formatDate(version.created_at)}`}
            {' · '}
            {version.tool_call_protocol} · {offeredToolsText(version)}
          </p>
          {version.change_note && <p className="mt-2 text-sm">{version.change_note}</p>}
          <div className="mt-3 flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onNewVersion(version)}>
              {/* The accessible name starts with the visible text (WCAG 2.5.3, Label in Name). */}
              New version from this <span className="sr-only">({version.name})</span>
            </Button>
            <a
              href={harnessExportUrl(version.id)}
              download
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Export JSON <span className="sr-only">({version.name})</span>
            </a>
          </div>
        </li>
      ))}
    </ul>
  )
}
