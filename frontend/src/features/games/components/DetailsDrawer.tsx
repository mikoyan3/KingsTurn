import { ListTree, X } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { Button } from '@/shared/ui/button.tsx'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui/sheet.tsx'

/**
 * The button "Moves and details" and the drawer it opens on the right, below the top bar (product
 * design §11, #212), in Final mix's look (Final mix comparison row G15, #255): 440px wide, rounded
 * on the left, padded 22px, the title and a close button in one row, sliding in over 0.4 s. The
 * drawer is not modal: the board and the playback stay in use beside it, so it closes only by its
 * close button, Escape, or the button that opened it.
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
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
        className="gap-0 rounded-l-3xl border bg-drawer p-5.5 duration-400 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none data-[side=right]:top-14 data-[side=right]:h-auto data-[side=right]:w-[min(440px,94vw)] data-[side=right]:sm:max-w-none data-[side=right]:data-closed:slide-out-to-right data-[side=right]:data-open:slide-in-from-right"
      >
        <SheetHeader className="flex-row items-center justify-between gap-3 p-0">
          <SheetTitle className="text-xl font-semibold">Moves and details</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Close">
              <X aria-hidden="true" />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2 pt-4 pb-2">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
