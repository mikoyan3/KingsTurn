import type { ReactElement } from 'react'
import { useModels } from './api.ts'
import { ModelCard } from './components/ModelCard.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'

/**
 * The Model lineup (product design §2, #29), one card per Model in three columns (research design
 * §33.18): what it is, how it asks for Tools, its model-access check result, its current Price table
 * entry and its deployment. The lineup comes from the API; nothing about it is written in the frontend.
 */
export function ModelsPage(): ReactElement {
  const models = useModels()

  return (
    <Page
      title="Models"
      subtitle="The models KingsTurn can play, what they cost, and whether they answered the last check."
    >
      {models.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the models…
        </p>
      )}
      {models.isError && <LoadError what="The model lineup" />}
      {models.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          The lineup has no models. Models are added to the lineup in the API&apos;s code; restart
          the API after adding one.
        </p>
      )}
      {models.data && models.data.length > 0 && (
        <ul aria-label="Models" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {models.data.map((model) => (
            <li key={model.deployment}>
              <ModelCard model={model} />
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
