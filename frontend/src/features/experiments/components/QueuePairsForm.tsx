import { useState, type ReactElement } from 'react'
import { usePairsEstimate, useQueuePairs, type Experiment } from '../api.ts'
import { MAX_QUEUED_PAIRS, queuePairsPlan, type PairingsMode } from '../experimentDraft.ts'
import { EstimateLine } from './EstimateLine.tsx'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { countOf } from '@/shared/lib/format.ts'
import { agentName } from '@/shared/lib/modelNames.ts'

/**
 * Queue N Game pairs from the Experiment detail screen (#30): a round-robin among every Agent of
 * the Experiment, or the pairs of two of its Agents. Shows the pre-start estimate (#27) before
 * anything is queued.
 */
export function QueuePairsForm({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const queue = useQueuePairs(experiment.id)
  const agents = experiment.agents
  const [pairs, setPairs] = useState('1')
  const [mode, setMode] = useState<PairingsMode>('round-robin')
  const [first, setFirst] = useState(agents[0]?.id ?? '')
  const [second, setSecond] = useState(agents[1]?.id ?? '')

  const plan = queuePairsPlan({ pairs, mode, first, second }, agents.length)
  const estimate = usePairsEstimate(experiment.id, plan)

  return (
    <form
      aria-label="Queue game pairs"
      className="flex flex-col gap-3 rounded-lg border p-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (plan !== null) queue.mutate(plan)
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="queue-pairs">Game pairs per pairing</Label>
          <Input
            id="queue-pairs"
            className="w-24 tabular-nums"
            inputMode="numeric"
            value={pairs}
            onChange={(e) => {
              setPairs(e.target.value)
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="queue-mode">Pairings</Label>
          <NativeSelect
            id="queue-mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value === 'two' ? 'two' : 'round-robin')
            }}
          >
            <NativeSelectOption value="round-robin">Round-robin (every pairing)</NativeSelectOption>
            <NativeSelectOption value="two">Two agents</NativeSelectOption>
          </NativeSelect>
        </div>
        {mode === 'two' && (
          <>
            <AgentSelect
              id="queue-first"
              label="First agent"
              agents={agents}
              value={first}
              onChange={setFirst}
            />
            <AgentSelect
              id="queue-second"
              label="Second agent"
              agents={agents}
              value={second}
              onChange={setSecond}
            />
          </>
        )}
        <Button type="submit" disabled={plan === null || queue.isPending}>
          Queue game pairs
        </Button>
      </div>
      <EstimateLine
        estimate={estimate}
        hint={
          plan === null
            ? `Game pairs need two different agents and 1 to ${String(MAX_QUEUED_PAIRS)} pairs per pairing.`
            : null
        }
      />
      <QueueOutcome queue={queue} />
    </form>
  )
}

/** What queueing did: how many Games, or why none. */
function QueueOutcome({
  queue,
}: Readonly<{ queue: ReturnType<typeof useQueuePairs> }>): ReactElement | null {
  if (queue.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {queue.error.message}
      </p>
    )
  }
  if (!queue.isSuccess) return null
  return (
    <p role="status" className="text-sm">{`Queued ${countOf(queue.data.games.length, 'game')}.`}</p>
  )
}

function AgentSelect({
  id,
  label,
  agents,
  value,
  onChange,
}: Readonly<{
  id: string
  label: string
  agents: Experiment['agents']
  value: string
  onChange: (agentId: string) => void
}>): ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
        }}
      >
        {agents.map((agent) => (
          <NativeSelectOption key={agent.id} value={agent.id}>
            {agentName(agent)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}
