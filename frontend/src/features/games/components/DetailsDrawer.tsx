import { ListTree } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { Button } from '@/shared/ui/button.tsx'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet.tsx'

/**
 * The button "Moves and details" and the drawer it opens on the right, below the top bar (product
 * design §11, #212). The drawer is not modal: the board and the playback stay in use beside it, so
 * it closes only by its Close button, Escape, or the button that opened it.
 */
export function DetailsDrawer({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <Sheet modal={false}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <ListTree aria-hidden="true" />
          Moves and details
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        className="gap-0 rounded-l-3xl border bg-popover motion-reduce:animate-none data-[side=right]:top-14 data-[side=right]:h-auto data-[side=right]:w-[min(28rem,94vw)] data-[side=right]:sm:max-w-none"
      >
        <SheetHeader className="px-5 pt-4 pb-2">
          <SheetTitle className="text-lg font-semibold">Moves and details</SheetTitle>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 pt-1 pb-5">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
