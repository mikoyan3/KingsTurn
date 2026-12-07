import { useState } from 'react'
import { type HarnessVersion, useHarnessVersions } from '@/api/harnessVersions.ts'
import { HarnessComparison } from '@/components/harness/HarnessComparison.tsx'
import { HarnessPreviewPanel } from '@/components/harness/HarnessPreviewPanel.tsx'
import { HarnessVersionForm } from '@/components/harness/HarnessVersionForm.tsx'
import { HarnessVersionList } from '@/components/harness/HarnessVersionList.tsx'
import { Page } from '@/components/layout/Page.tsx'

/**
 * Harness versions (product design §7, #28): the list with change notes, "New version from this",
 * preview, a side-by-side comparison of two versions, and JSON export. Versions never change.
 */
export function HarnessesPage() {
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
      {versions.data && (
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
