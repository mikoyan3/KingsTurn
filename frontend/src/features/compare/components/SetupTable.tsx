import type { ReactElement } from 'react'
import { agentColour } from '@/shared/lib/modelColours.ts'
import { agentLabel, type Choice } from '../selection.ts'

/** The column header of a choice: its colour, its Model and setup, and its Experiment. */
export function ChoiceHeader({
  choice,
  choices,
}: Readonly<{ choice: Choice; choices: readonly Choice[] }>): ReactElement {
  return (
    <th scope="col" className="px-3 py-2 text-left align-bottom font-medium">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: choiceColour(choice, choices) }}
        />
        {agentLabel(choice.agent)}
      </span>
      <span className="block text-xs font-normal text-muted-foreground">
        in {choice.experiment.name}
      </span>
    </th>
  )
}

/**
 * A choice's colour: its Model's, or the lighter tint for a later choice of the same Model. The
 * same Agent in two Experiments is two choices, so the key, not the Agent's id, tells them apart.
 */
export function choiceColour(choice: Choice, choices: readonly Choice[]): string {
  const asAgent = ({ key, agent }: Choice) => ({ id: key, model: agent.model })
  return agentColour(asAgent(choice), choices.map(asAgent))
}

/** What differs in the chosen Agents' setups: one row per setting, one column per choice. */
export function SetupTable({ choices }: Readonly<{ choices: readonly Choice[] }>): ReactElement {
  return (
    <table aria-label="What differs" className="w-full text-sm">
      <thead>
        <tr>
          <th scope="col" className="sr-only">
            Setting
          </th>
          {choices.map((choice) => (
            <ChoiceHeader key={choice.key} choice={choice} choices={choices} />
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">
            Model
          </th>
          {choices.map(({ key, agent }) => (
            <td key={key} className="px-3 py-2">
              {agent.model}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
