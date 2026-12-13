import { useState, type ReactElement } from 'react'
import { usePairsEstimate, useQueuePairs, type Experiment, type QueuePairs } from '../api.ts'
import { EstimateLine } from './EstimateLine.tsx'
import { zQueueGamePairsRequest } from '@/shared/api/contract.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Input } from '@/shared/ui/input.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { agentName } from '@/shared/lib/modelNames.ts'

type Mode = 'round-robin' | 'two'

/**
 * Queue N Game pairs from the Experiment detail screen (#30): a round-robin among every Agent of
 * the Experiment, or the pairs of two of its Agents. Shows the pre-start estimate (#27) before
 * anything is queued.
 */
export function QueuePairsForm({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const queue = useQueuePairs(experiment.id)
  const agents = experiment.agents
  const [pairs, setPairs] = useState('1')
  const [mode, setMode] = useState<Mode>('round-robin')
  const [first, setFirst] = useState(agents[0]?.id ?? '')
  const [second, setSecond] = useState(agents[1]?.id ?? '')

  const body =
    mode === 'two' ? { pairs: Number(pairs), agent_ids: [first, second] } : { pairs: Number(pairs) }
  const parsed = zQueueGamePairsRequest.safeParse(body)
  const plan: QueuePairs | null =
    pairs.trim() !== '' &&
    parsed.success &&
    (mode === 'round-robin' ? agents.length >= 2 : first !== second)
      ? parsed.data
      : null
  const estimate = usePairsEstimate(experiment.id, plan)

  return (
    <form
      aria-label="Queue Game pairs"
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
            <NativeSelectOption value="two">Two Agents</NativeSelectOption>
          </NativeSelect>
        </div>
        {mode === 'two' && (
          <>
            <AgentSelect
              id="queue-first"
              label="First Agent"
              agents={agents}
              value={first}
              onChange={setFirst}
            />
            <AgentSelect
              id="queue-second"
              label="Second Agent"
              agents={agents}
              value={second}
              onChange={setSecond}
            />
          </>
        )}
        <Button type="submit" disabled={plan === null || queue.isPending}>
          Queue Game pairs
        </Button>
      </div>
      <EstimateLine
        estimate={estimate}
        hint={
          plan === null
            ? 'Game pairs need two different Agents and 1 to 50 pairs per pairing.'
            : null
        }
      />
      {queue.isSuccess && (
        <p role="status" className="text-sm">{`Queued ${queue.data.games.length} Games.`}</p>
      )}
      {queue.isError && (
        <p role="alert" className="text-sm text-destructive">
          {queue.error.message}
        </p>
      )}
    </form>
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
