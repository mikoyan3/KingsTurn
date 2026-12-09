import type { ReactElement } from 'react'
import type { Model } from '../api.ts'
import { formatDate } from '@/shared/lib/format.ts'

/** The model-access check result in words, with the date of the run kept on one line. */
export function AccessCheckCell({
  check,
}: Readonly<{ check: Model['access_check'] }>): ReactElement {
  if (check === null) return <>Not checked</>
  const result = !check.reachable
    ? 'Not reachable'
    : check.native_tool_calls
      ? 'Reachable, native tool calls work'
      : 'Reachable, no native tool calls'
  return (
    <>
      {result} <span className="whitespace-nowrap">({formatDate(check.checked_on)})</span>
    </>
  )
}
