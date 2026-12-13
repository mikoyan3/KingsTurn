import type { ReactElement } from 'react'

/** What the reader can do when a screen's data does not arrive: the API is down or restarting. */
const LOAD_ERROR_NEXT_STEP = 'Check that the API is running, then reload the page.'

/**
 * A screen's error state (#224): what could not be loaded, the API's reason when there is one, and
 * what to do next. `what` starts the sentence ("The Model lineup").
 */
export function LoadError({
  what,
  reason,
}: Readonly<{ what: string; reason?: string }>): ReactElement {
  const because =
    reason === undefined ? '.' : `: ${reason}${/[.!?]$/.test(reason.trim()) ? '' : '.'}`
  return (
    <p role="alert" className="text-sm text-destructive">
      {`${what} could not be loaded${because} ${LOAD_ERROR_NEXT_STEP}`}
    </p>
  )
}
