import type { ReactElement } from 'react'
import type { Experiment } from '../api.ts'
import { agentColumns } from './agentColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Button } from '@/shared/ui/button.tsx'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet.tsx'

/** The button "Agents and setups" and the drawer with each Agent's Model and AI setup. */
export function AgentsDrawer({ agents }: Readonly<{ agents: Experiment['agents'] }>): ReactElement {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          Agents and setups
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        className="gap-0 rounded-l-3xl border bg-popover motion-reduce:animate-none data-[side=right]:w-[min(52rem,94vw)] data-[side=right]:sm:max-w-none"
      >
        <SheetHeader className="px-5 pt-4 pb-2">
          <SheetTitle className="text-lg font-semibold">Agents and setups</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">
          <DataTable label="Agents" columns={agentColumns} data={agents} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
