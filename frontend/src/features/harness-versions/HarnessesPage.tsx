import { useState, type ReactElement } from 'react'
import { type HarnessVersion, useHarnessVersions } from './api.ts'
import { HarnessComparison } from './components/HarnessComparison.tsx'
import { HarnessPreviewPanel } from './components/HarnessPreviewPanel.tsx'
import { HarnessVersionForm } from './components/HarnessVersionForm.tsx'
import { HarnessVersionList } from './components/HarnessVersionList.tsx'
import { Page } from '@/shared/components/Page.tsx'

/**
 * Harness versions (product design §7, #28): the list with change notes, "New version from this",
 * preview, a side-by-side comparison of two versions, and JSON export. Versions never change.
 */
export function HarnessesPage(): ReactElement {
  const versions = useHarnessVersions()
  const [source, setSource] = useState<HarnessVersion | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  return (
    <Page title="Harnesses">
      {versions.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading Harness versions…
        </p>
      )}
      {versions.isError && (
        <p role="alert" className="text-sm text-destructive">
          Harness versions could not be loaded.
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          Saved {saved}.
        </p>
      )}
      {source && (
        <HarnessVersionForm
          key={source.id}
          source={source}
          onCancel={() => setSource(null)}
          onSaved={(version) => {
            setSource(null)
            setSaved(version.name)
          }}
        >
          {(draft) => <HarnessPreviewPanel draft={draft} />}
        </HarnessVersionForm>
      )}
      {versions.data && versions.data.length > 1 && <HarnessComparison versions={versions.data} />}
      {versions.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          There are no Harness versions yet. A new version is made from an existing one, and the
          API&apos;s database migrations add the first ones.
        </p>
      )}
      {versions.data && versions.data.length > 0 && (
        <HarnessVersionList
          versions={versions.data}
          onNewVersion={(version) => {
            setSaved(null)
            setSource(version)
          }}
        />
      )}
    </Page>
  )
}
