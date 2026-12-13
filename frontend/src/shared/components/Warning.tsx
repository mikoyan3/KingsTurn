import { TriangleAlert } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'

/**
 * Final mix's warning box (research design §33): an orange-edged box that asks the reader to take
 * care. It is a note, read beside what it warns about; the icon is only for the eye.
 */
export function Warning({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>): ReactElement {
  return (
    <div role="note" className={cn('warning-box flex gap-2 text-sm', className)}>
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
