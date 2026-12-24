import { ChevronRight } from 'lucide-react'
import { useId, useState, type ReactElement } from 'react'
import { Term } from '@/shared/components/Term.tsx'
import { Warning } from '@/shared/components/Warning.tsx'
import { CUSTOM_TOOL_SET, inToolOrder, toolName } from '@/shared/lib/toolNames.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { cn } from '@/shared/lib/utils.ts'
import { choiceColour, choiceLabel, type Choice } from '../selection.ts'
import {
  differencesText,
  differs,
  promptLines,
  SETTINGS,
  toolsPhrase,
  type Setting,
} from '../setup.ts'
import { ColourDot } from './AgentPicker.tsx'

const PLAIN = SETTINGS.filter(({ technical }) => !technical)
const TECHNICAL = SETTINGS.filter(({ technical }) => technical)

/**
 * "N things differ" (research design §33.12): Final mix's table of the five plain rows, the other
 * settings under a closed "Technical details", and the cautions under it. A differing row is bold
 * and, for a screen reader, says "differs"; the heading counts every differing row, open or not.
 */
export function SetupTable({
  choices,
  cautions,
}: Readonly<{ choices: readonly Choice[]; cautions: readonly string[] }>): ReactElement {
  const headingId = useId()
  const technicalId = useId()
  const [open, setOpen] = useState(false)
  const count = (settings: readonly Setting[]) =>
    settings.filter((setting) => differs(setting, choices)).length
  const technicalCount = count(TECHNICAL)
  return (
    <section aria-labelledby={headingId} className="glass-panel min-w-0 p-5.5">
      <h2 id={headingId} className="mb-2.5 font-heading text-2xl font-bold">
        {differencesText(count(PLAIN) + technicalCount)}
      </h2>
      <div className="overflow-x-auto">
        <table aria-label="What differs" className="w-full table-fixed text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-36 py-2.5 pr-3 text-left font-normal">
                <span className="sr-only">Setting</span>
              </th>
              {choices.map((choice) => (
                <th
                  key={choice.key}
                  scope="col"
                  className="py-2.5 pr-3 text-left align-bottom font-semibold"
                >
                  <span className="flex items-center gap-1.5">
                    <ColourDot colour={choiceColour(choice, choices)} />
                    {choiceLabel(choice, choices)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAIN.map((setting) => (
              <SettingRow key={setting.label} setting={setting} choices={choices} />
            ))}
          </tbody>
          <TechnicalToggle
            columns={choices.length + 1}
            differingCount={technicalCount}
            open={open}
            controls={technicalId}
            onToggle={() => {
              setOpen((current) => !current)
            }}
          />
          <tbody id={technicalId}>
            {open &&
              TECHNICAL.map((setting) => (
                <SettingRow key={setting.label} setting={setting} choices={choices} />
              ))}
          </tbody>
        </table>
      </div>
      {cautions.length > 0 && <Warning className="mt-4">{cautions.join(' ')}</Warning>}
    </section>
  )
}

/** The row that opens and closes "Technical details", saying how many of its settings differ. */
function TechnicalToggle({
  columns,
  differingCount,
  open,
  controls,
  onToggle,
}: Readonly<{
  columns: number
  differingCount: number
  open: boolean
  controls: string
  onToggle: () => void
}>): ReactElement {
  return (
    <tbody>
      <tr className="border-t">
        <td colSpan={columns} className="py-1.5">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={controls}
            onClick={onToggle}
            className="flex items-center gap-1 rounded-sm py-1 text-muted-foreground outline-none hover:text-foreground focus-outline"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform motion-reduce:transition-none',
                open && 'rotate-90',
              )}
            />
            Technical details
            {differingCount > 0 &&
              `, ${String(differingCount)} ${differingCount === 1 ? 'differs' : 'differ'}`}
          </button>
        </td>
      </tr>
    </tbody>
  )
}

function SettingRow({
  setting,
  choices,
}: Readonly<{ setting: Setting; choices: readonly Choice[] }>): ReactElement {
  const differing = differs(setting, choices)
  return (
    <tr className="border-t align-top">
      <th scope="row" className="py-2.5 pr-3 text-left font-normal text-muted-foreground">
        {setting.exact === undefined ? (
          setting.label
        ) : (
          <Term exact={setting.exact}>{setting.label}</Term>
        )}
        {/* Bold is for the eye; a screen reader hears it, after a pause. */}
        {differing && <span className="sr-only">, differs</span>}
      </th>
      {choices.map((choice) => (
        <td
          key={choice.key}
          className={cn(
            'py-2.5 pr-3 break-words',
            differing && 'font-[650]',
            setting.kind === 'prompt' && 'whitespace-pre-wrap',
          )}
        >
          <SettingValue setting={setting} choice={choice} choices={choices} />
        </td>
      ))}
    </tr>
  )
}

function SettingValue({
  setting,
  choice,
  choices,
}: Readonly<{ setting: Setting; choice: Choice; choices: readonly Choice[] }>): ReactElement {
  switch (setting.kind) {
    case 'prompt':
      return <Prompt setting={setting} choice={choice} choices={choices} />
    case 'tools':
      return <Tools harness={choice.agent.harness_version} />
    case 'text':
      return <>{setting.value(choice)}</>
    default:
      return unreachable(setting.kind)
  }
}

/**
 * The Tools in Final mix's phrase; in a tooltip every one by its plain name, and whether they are a
 * preset or a custom choice (ADR-0036).
 */
function Tools({
  harness,
}: Readonly<{ harness: Choice['agent']['harness_version'] }>): ReactElement {
  const { tools, tool_set } = harness
  return (
    <Term
      lead="Tools"
      exact={inToolOrder(tools).map(toolName).join(', ')}
      note={tool_set === CUSTOM_TOOL_SET ? 'A custom choice.' : `The preset ${tool_set}.`}
    >
      {toolsPhrase(tools)}
    </Term>
  )
}

/** A prompt in full, one line per line; a line another prompt lacks is marked "≠" and in words. */
function Prompt({
  setting,
  choice,
  choices,
}: Readonly<{ setting: Setting; choice: Choice; choices: readonly Choice[] }>): ReactElement {
  return (
    <>
      {keyedLines(promptLines(setting, choice, choices)).map(({ key, line, differs: marked }) =>
        marked ? (
          <mark key={key} className="block rounded-sm bg-accent px-1 text-accent-foreground">
            <span aria-hidden="true">≠ </span>
            <span className="sr-only">Differs: </span>
            {line}
          </mark>
        ) : (
          <span key={key} className="block px-1">
            {line || ' '}
          </span>
        ),
      )}
    </>
  )
}

/** Keys from each line's content and how often it came before, so repeated lines stay apart. */
function keyedLines<Line extends { line: string }>(lines: readonly Line[]) {
  const seen = new Map<string, number>()
  return lines.map((entry) => {
    const count = seen.get(entry.line) ?? 0
    seen.set(entry.line, count + 1)
    return { ...entry, key: `${entry.line}#${String(count)}` }
  })
}
