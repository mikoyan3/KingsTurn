import type { ReactElement } from 'react'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentResults } from '../api.ts'
import { couldOnlyPlay, type OfferedTools } from '../offeredTools.ts'
import { toolName } from '../toolNames.ts'
import { calledWithoutOffer, toolsOf } from '../toolUse.ts'
import { OnlyPlayed } from './OnlyPlayed.tsx'
import { ToolRoutines } from './ToolRoutines.tsx'
import { ToolUseHeatmap } from './ToolUseHeatmap.tsx'

/** The opened "Tool use" tile (#219): how often each Agent calls each Tool, and in what order. */
export function ToolUse({
  experiment,
  results,
  offered,
}: Readonly<{
  experiment: Experiment
  results: ExperimentResults
  offered: OfferedTools
}>): ReactElement {
  const rows = agentRows(experiment.agents, results)
  const withoutOffer = calledWithoutOffer(rows, offered)
  return (
    <div className="flex flex-col gap-8">
      {couldOnlyPlay(experiment, offered) ? (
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
            {offered.size < experiment.agents.length &&
              ' Tools that were offered but never called may be missing: the Tools of some Agents could not be read.'}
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
