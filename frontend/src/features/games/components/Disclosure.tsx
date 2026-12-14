import { ChevronRight } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible.tsx'

/**
 * A closed-at-first part of the Game viewer's drawer (research design §33.8): a chevron and its
 * title, which open what is under it. `open` and `onOpenChange` keep it open from outside, as the
 * technical details do while the reader steps from Move to Move.
 */
export function Disclosure({
  title,
  open,
  onOpenChange,
  children,
}: Readonly<{
  title: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}>): ReactElement {
  return (
    <Collapsible
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      <CollapsibleTrigger className="group flex items-center gap-1 rounded-md text-sm font-medium outline-none focus-outline">
        <ChevronRight
          aria-hidden="true"
          className="size-4 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
        />
        {title}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3">{children}</CollapsibleContent>
    </Collapsible>
  )
}
