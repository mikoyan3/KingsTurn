import type { ReactElement } from 'react'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentResults } from '../api.ts'
import { couldOnlyPlay, offeredTools } from '../offeredTools.ts'
import { toolName } from '@/shared/lib/toolNames.ts'
import { calledWithoutOffer, toolsOf } from '../toolUse.ts'
import { OnlyPlayed } from './OnlyPlayed.tsx'
import { ToolRoutines } from './ToolRoutines.tsx'
import { ToolUseHeatmap } from './ToolUseHeatmap.tsx'

/** The opened "Tool use" tile (#219): how often each Agent calls each Tool, and in what order. */
export function ToolUse({
  experiment,
  results,
}: Readonly<{
  experiment: Experiment
  results: ExperimentResults
}>): ReactElement {
  const rows = agentRows(experiment.agents, results)
  const offered = offeredTools(experiment)
  const withoutOffer = calledWithoutOffer(rows, offered)
  return (
    <div className="flex flex-col gap-8">
      {couldOnlyPlay(experiment) ? (
        <div>
          <OnlyPlayed />
          {withoutOffer.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {`Called without being offered: ${withoutOffer.map(toolName).join(', ')}.`}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Calls of each Tool per Turn. A stronger colour means more calls. Calls skipped after the
            Move are not counted.
          </p>
          <ToolUseHeatmap
            rows={rows}
            tools={toolsOf(rows, offered)}
            offered={offered}
            size="full"
          />
        </div>
      )}
      <ToolRoutines rows={rows} />
    </div>
  )
}
