import type { ReactElement } from 'react'
import { useModels } from './api.ts'
import { lineupColumns } from './components/lineupColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Page } from '@/shared/components/Page.tsx'

/**
 * The Model lineup (product design §2, #29): each Model's deployment, family, Tier, reasoning
 * mode, Tool-call protocols, model-access check result and current Price table entry. The lineup
 * comes from the API; nothing about it is written in the frontend.
 */
export function ModelsPage(): ReactElement {
  const models = useModels()

  return (
    <Page title="Models">
      {models.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Model lineup…
        </p>
      )}
      {models.isError && (
        <p role="alert" className="text-sm text-destructive">
          The Model lineup could not be loaded.
        </p>
      )}
      {models.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          The lineup has no Models.
        </p>
      )}
      {models.data && models.data.length > 0 && (
        <DataTable label="Model lineup" columns={lineupColumns} data={models.data} />
      )}
    </Page>
  )
}
