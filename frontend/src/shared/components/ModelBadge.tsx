import type { ReactElement } from 'react'
import { agentFill } from '@/shared/lib/modelColours.ts'
import { modelShortName, type ModelNaming } from '@/shared/lib/modelNames.ts'
import { cn } from '@/shared/lib/utils.ts'

/**
 * Final mix's badge for a Model (research design §33.5, §33.18): the first letter of its short name on
 * the Model's solid fill. Only for the eye: the Model's name always stands beside it in text.
 */
export function ModelBadge({
  model,
  className,
}: Readonly<{ model: ModelNaming; className?: string }>): ReactElement {
  const fill = agentFill({ id: model.model, model: model.model }, [])
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9.5 shrink-0 place-items-center rounded-[12px] font-heading text-base font-bold',
        className,
      )}
      style={{ backgroundColor: fill.fill, color: fill.text }}
    >
      {modelShortName(model).charAt(0).toUpperCase()}
    </span>
  )
}
