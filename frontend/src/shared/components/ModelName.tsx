import type { ReactElement } from 'react'
import { Term } from './Term.tsx'
import { modelName, type ModelNaming } from '@/shared/lib/modelNames.ts'

/**
 * A Model by its display name, its deployment name one focus away in a `Term` tooltip (research
 * design §33.6). A Model outside the Lineup has no display name: its deployment name is shown.
 * Not for inside a button or a link, which cannot hold the tooltip's own button.
 */
export function ModelName({ model }: Readonly<{ model: ModelNaming }>): ReactElement {
  if (model.model_display_name === null) return <span className="font-mono">{model.model}</span>
  return (
    <Term exact={model.model} lead="Deployment name">
      {modelName(model)}
    </Term>
  )
}
