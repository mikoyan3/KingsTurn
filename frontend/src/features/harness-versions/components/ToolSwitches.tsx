import { useId, type ReactElement } from 'react'
import { type OfferableTool, type ToolSet, useToolSets, useTools } from '../api.ts'
import { BASE_SETS, hasBase, presetOf, withBase, withTool } from '../draft.ts'
import { toolDescription } from '../toolDescriptions.ts'
import { toolName } from '@/shared/lib/toolNames.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { Switch } from '@/shared/ui/switch.tsx'

interface Choice {
  /** The names of the Tools that are switched on. */
  chosen: readonly string[]
  onChange: (tools: string[]) => void
}

/**
 * Final mix's Tools pane (#220, ADR-0036, research design §33.10, §33.19): how many Tools are on,
 * three buttons for the base sets, a line naming the preset the choice equals, and a switch at the
 * right of each optional Tool. "Play a move" is always on. A Tool switched away from `before` (the
 * setup this one starts from) has a mark. While the lists load, or when they fail, the choice stays.
 */
export function ToolSwitches({
  chosen,
  before,
  sourceName,
  onChange,
}: Readonly<Choice & { before: readonly string[]; sourceName: string }>): ReactElement {
  const tools = useTools()
  const presets = useToolSets()
  const headingId = useId()
  const error = tools.error ?? presets.error
  return (
    <section aria-labelledby={headingId} className="glass-panel flex flex-col gap-4 p-5.5">
      <div className="flex items-baseline gap-2">
        <h2 id={headingId} className="font-heading text-2xl font-semibold">
          Tools
        </h2>
        {tools.data && (
          <span className="ml-auto text-sm text-muted-foreground tabular-nums">
            {`${String(onCount(chosen, tools.data))} of ${String(tools.data.length)} on`}
          </span>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {`The Tools could not be loaded: ${error.message} This setup keeps its Tools: ${chosen.map(toolName).join(', ')}.`}
        </p>
      ) : tools.data && presets.data ? (
        <>
          <BaseSets
            presets={presets.data}
            served={tools.data}
            chosen={chosen}
            onChange={onChange}
          />
          <ToolList
            served={tools.data}
            chosen={chosen}
            before={before}
            sourceName={sourceName}
            onChange={onChange}
          />
        </>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Tools…
        </p>
      )}
    </section>
  )
}

/** How many served Tools are on, counting those always offered. */
function onCount(chosen: readonly string[], served: readonly OfferableTool[]): number {
  return served.filter((tool) => tool.always_offered || chosen.includes(tool.name)).length
}

/** The base-set buttons, and the preset the whole choice equals or "Custom choice". */
function BaseSets({
  presets,
  served,
  chosen,
  onChange,
}: Readonly<Choice & { presets: readonly ToolSet[]; served: readonly OfferableTool[] }>) {
  const preset = presetOf(chosen, presets)
  const bases = BASE_SETS.flatMap(({ name, label }) => {
    const base = presets.find((candidate) => candidate.name === name)
    return base ? [{ base, label }] : []
  })
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Base set" className="flex flex-wrap gap-2">
        {bases.map(({ base, label }) => (
          <Button
            key={base.name}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={hasBase(chosen, base, presets)}
            onClick={() => {
              onChange(withBase(chosen, base, presets, served))
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {preset ? `Equals preset ${preset.name}` : 'Custom choice'}
      </p>
    </div>
  )
}

function ToolList({
  served,
  chosen,
  before,
  sourceName,
  onChange,
}: Readonly<
  Choice & { served: readonly OfferableTool[]; before: readonly string[]; sourceName: string }
>) {
  const names = served.map(({ name }) => name)
  const toggle = (tool: string) => (isOn: boolean) => {
    onChange(withTool(chosen, tool, isOn, served))
  }
  const changed = (tool: string) => chosen.includes(tool) !== before.includes(tool)
  return (
    <>
      <ul aria-label="Tools" className="flex flex-col">
        {served.map((tool) =>
          tool.always_offered ? (
            <AlwaysOn key={tool.name} name={tool.name} description={toolDescription(tool)} />
          ) : (
            <ToolSwitch
              key={tool.name}
              name={tool.name}
              description={toolDescription(tool)}
              isOn={chosen.includes(tool.name)}
              changedFrom={changed(tool.name) ? sourceName : null}
              onToggle={toggle(tool.name)}
            />
          ),
        )}
        {chosen
          .filter((name) => !names.includes(name))
          .map((name) => (
            <ToolSwitch
              key={name}
              name={name}
              description="No longer available. Switch it off to save this setup."
              isOn
              changedFrom={null}
              onToggle={toggle(name)}
            />
          ))}
      </ul>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground">
          What the model is told about these Tools
        </summary>
        <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
          {served
            .filter(({ name, always_offered }) => always_offered || chosen.includes(name))
            .map((tool) => (
              <li key={tool.name}>
                <code className="font-medium text-foreground">{tool.name}</code>: {tool.description}
              </li>
            ))}
        </ul>
      </details>
    </>
  )
}

/** A row with a 1px line above it, and a 3px mark at its left when the Tool was changed. */
function ToolRow({
  isChanged,
  children,
}: Readonly<{ isChanged: boolean; children: React.ReactNode }>) {
  return (
    <li
      className={cn(
        'flex items-start gap-3 border-t py-3 pl-3',
        isChanged && 'border-l-3 border-l-changed-mark',
      )}
    >
      {children}
    </li>
  )
}

function AlwaysOn({ name, description }: Readonly<{ name: string; description: string }>) {
  return (
    <ToolRow isChanged={false}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{toolName(name)}</span>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <span className="ml-auto shrink-0 text-sm text-muted-foreground">Always on</span>
    </ToolRow>
  )
}

function ToolSwitch({
  name,
  description,
  isOn,
  changedFrom,
  onToggle,
}: Readonly<{
  name: string
  description: string
  isOn: boolean
  /** The setup this Tool was switched away from; `null` when it is as there. */
  changedFrom: string | null
  onToggle: (isOn: boolean) => void
}>) {
  const id = useId()
  const descriptionId = useId()
  const changedId = useId()
  return (
    <ToolRow isChanged={changedFrom !== null}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Label htmlFor={id}>{toolName(name)}</Label>
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
        {/* The mark is for the eye; a screen reader hears it with the switch. */}
        {changedFrom !== null && (
          <span id={changedId} className="sr-only">
            {`Changed from ${changedFrom}.`}
          </span>
        )}
      </div>
      <Switch
        id={id}
        checked={isOn}
        onCheckedChange={onToggle}
        aria-describedby={changedFrom === null ? descriptionId : `${descriptionId} ${changedId}`}
        className="mt-0.5 ml-auto shrink-0"
      />
    </ToolRow>
  )
}
