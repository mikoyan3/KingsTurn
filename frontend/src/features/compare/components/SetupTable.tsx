import { useId, type ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { agentLabel, choiceColour, type Choice } from '../selection.ts'
import { differencesText, differs, SETTINGS, type Setting } from '../setup.ts'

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
 * What differs in the chosen Agents' setups: one row per setting, one column per choice. A
 * differing row says "differs" in words beside its name, so it never depends on colour alone.
 */
export function SetupTable({ choices }: Readonly<{ choices: readonly Choice[] }>): ReactElement {
  const headingId = useId()
  const count = SETTINGS.filter((setting) => differs(setting, choices)).length
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-lg font-semibold">
        {differencesText(count)}
      </h2>
      <div className="overflow-x-auto">
        <table aria-label="What differs" className="w-full table-fixed text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-48 px-3 py-2 text-left font-normal">
                <span className="sr-only">Setting</span>
              </th>
              {choices.map((choice) => (
                <ChoiceHeader key={choice.key} choice={choice} choices={choices} />
              ))}
            </tr>
          </thead>
          <tbody>
            {SETTINGS.map((setting) => (
              <SettingRow key={setting.label} setting={setting} choices={choices} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function SettingRow({
  setting,
  choices,
}: Readonly<{ setting: Setting; choices: readonly Choice[] }>): ReactElement {
  const differing = differs(setting, choices)
  return (
    <tr className={cn('border-t align-top', differing && 'bg-accent/40')}>
      <th
        scope="row"
        className={cn(
          'px-3 py-2 text-left font-normal',
          differing ? 'font-medium' : 'text-muted-foreground',
        )}
      >
        {setting.label}
        {differing && (
          <span className="ml-2 rounded-full border px-1.5 text-xs font-medium">differs</span>
        )}
      </th>
      {choices.map((choice) => (
        <td
          key={choice.key}
          className={cn(
            'px-3 py-2 break-words',
            setting.kind === 'prompt' && 'font-mono text-xs whitespace-pre-wrap',
          )}
        >
          {setting.value(choice)}
        </td>
      ))}
    </tr>
  )
}
