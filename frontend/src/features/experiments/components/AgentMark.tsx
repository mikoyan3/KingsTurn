import type { ReactElement } from 'react'
import { agentColour } from '@/shared/lib/modelColours.ts'
import type { Experiment } from '../api.ts'

/** The dot in an Agent's colour, always beside its name. */
export function AgentMark({
  agent,
  agents,
}: Readonly<{
  agent: Readonly<{ id: string; model: string }>
  agents: Experiment['agents']
}>): ReactElement {
  return <ColourDot colour={agentColour(agent, agents)} />
}

/** {@link AgentMark} where the Agent's colour is already at hand. */
export function ColourDot({ colour }: Readonly<{ colour: string }>): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: colour }}
    />
  )
}
