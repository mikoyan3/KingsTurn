import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { type HarnessVersion, harnessExportUrl } from '../api.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { formatDate } from '@/shared/lib/format.ts'
import { offeredToolsText } from '@/shared/lib/toolNames.ts'

/**
 * Every Harness version, oldest first, with its change note, the version it was made from, and a
 * link to the form that makes a new version from it.
 */
export function HarnessVersionList({
  versions,
}: Readonly<{ versions: readonly HarnessVersion[] }>): ReactElement {
  const names = new Map(versions.map((version) => [version.id, version.name]))
  return (
    <ul aria-label="AI setups" className="flex flex-col gap-3">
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
            <Link
              to={`/harnesses/new?from=${version.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {/* The accessible name starts with the visible text (WCAG 2.5.3, Label in Name). */}
              New version from this <span className="sr-only">({version.name})</span>
            </Link>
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
