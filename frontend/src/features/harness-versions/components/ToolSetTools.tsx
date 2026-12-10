import type { ReactElement } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ToolSet } from '../api.ts'

/**
 * What stands under the form's Tool set select: the Tools of the `chosen` set as a Model is offered
 * them, or that the served list is loading or failed.
 */
export function ToolSetTools({
  toolSets,
  chosen,
}: Readonly<{
  toolSets: UseQueryResult<readonly ToolSet[]>
  chosen: string
}>): ReactElement {
  const served = toolSets.data?.find(({ name }) => name === chosen)
  return (
    <>
      {toolSets.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Tool sets…
        </p>
      )}
      {toolSets.isError && (
        <p role="alert" className="text-sm text-destructive">
          {`The Tool sets could not be loaded: ${toolSets.error.message}`}
        </p>
      )}
      {served && (
        <ul
          aria-label={`Tools of ${served.name}`}
          className="flex flex-col gap-1 text-xs text-muted-foreground"
        >
          {served.tools.map((tool) => (
            <li key={tool.name}>
              <code className="font-medium text-foreground">{tool.name}</code>: {tool.description}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
