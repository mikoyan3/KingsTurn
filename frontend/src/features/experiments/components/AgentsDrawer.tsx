import type { ReactElement } from 'react'
import { exportBundleUrl, type Experiment } from '../api.ts'
import { statusLabel } from '../status.ts'
import { agentColumns } from './agentColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { cn } from '@/shared/lib/utils.ts'
import { Button, buttonVariants } from '@/shared/ui/button.tsx'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet.tsx'

/**
 * The button "Agents and setups" and the drawer with the Experiment's reference material (research
 * design §33.9, #257): its status and Opening suite, each Agent's Model and AI setup, and the Export
 * bundle to download.
 */
export function AgentsDrawer({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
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
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-1 pb-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            <dt className="text-muted-foreground">
              <Term exact="Experiment status">Status</Term>
            </dt>
            <dd>{statusLabel(experiment.status)}</dd>
            <dt className="text-muted-foreground">Opening suite</dt>
            <dd>{experiment.opening_suite}</dd>
          </dl>
          <DataTable label="Agents" columns={agentColumns} data={experiment.agents} />
          <a
            href={exportBundleUrl(experiment.id)}
            download
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
          >
            Download export bundle
          </a>
        </div>
      </SheetContent>
    </Sheet>
  )
}
