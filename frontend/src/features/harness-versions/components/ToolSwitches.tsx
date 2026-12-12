import { useId, type ReactElement } from 'react'
import { type OfferableTool, type ToolSet, useToolSets, useTools } from '../api.ts'
import { presetOf, withTool } from '../draft.ts'
import { toolDescription } from '../toolDescriptions.ts'
import { CUSTOM_TOOL_SET, toolName } from '@/shared/lib/toolNames.ts'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { Switch } from '@/shared/ui/switch.tsx'

interface Choice {
  /** The names of the Tools that are switched on. */
  chosen: readonly string[]
  onChange: (tools: string[]) => void
}

/**
 * The Tools of a new Harness version (#220, ADR-0036): every Tool the API serves with its own switch,
 * and the presets above them. While the lists load, or when they fail, the choice stays as it is.
 */
export function ToolSwitches({ chosen, onChange }: Readonly<Choice>): ReactElement {
  const tools = useTools()
  const presets = useToolSets()
  const error = tools.error ?? presets.error
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">Tools</legend>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {`The Tools could not be loaded: ${error.message} This version keeps its Tools: ${chosen.map(toolName).join(', ')}.`}
        </p>
      ) : tools.data && presets.data ? (
        <>
          <PresetSelect presets={presets.data} chosen={chosen} onChange={onChange} />
          <ToolList served={tools.data} chosen={chosen} onChange={onChange} />
        </>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Tools…
        </p>
      )}
    </fieldset>
  )
}

/** The preset the choice equals, or "custom", which is no option to choose. */
function PresetSelect({
  presets,
  chosen,
  onChange,
}: Readonly<Choice & { presets: readonly ToolSet[] }>) {
  const id = useId()
  const current = presetOf(chosen, presets)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={id}>Start from a preset</Label>
      <NativeSelect
        id={id}
        value={current?.name ?? CUSTOM_TOOL_SET}
        onChange={(event) => {
          const preset = presets.find(({ name }) => name === event.target.value)
          if (preset) onChange(preset.tools.map(({ name }) => name))
        }}
      >
        {!current && (
          <NativeSelectOption value={CUSTOM_TOOL_SET} disabled>
            {CUSTOM_TOOL_SET}
          </NativeSelectOption>
        )}
        {presets.map(({ name }) => (
          <NativeSelectOption key={name} value={name}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

function ToolList({
  served,
  chosen,
  onChange,
}: Readonly<Choice & { served: readonly OfferableTool[] }>) {
  const names = served.map(({ name }) => name)
  const toggle = (tool: string) => (isOn: boolean) => {
    onChange(withTool(chosen, tool, isOn, served))
  }
  return (
    <>
      <ul aria-label="Tools" className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
        {served.map((tool) => (
          <ToolSwitch
            key={tool.name}
            name={tool.name}
            description={`${toolDescription(tool)}${tool.always_offered ? ' Always on: without it an Agent cannot play.' : ''}`}
            isOn={tool.always_offered || chosen.includes(tool.name)}
            isFixed={tool.always_offered}
            onToggle={toggle(tool.name)}
          />
        ))}
        {chosen
          .filter((name) => !names.includes(name))
          .map((name) => (
            <ToolSwitch
              key={name}
              name={name}
              description="No longer available. Switch it off to save this version."
              isOn
              isFixed={false}
              onToggle={toggle(name)}
            />
          ))}
      </ul>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground">
          What the Model is told about these Tools
        </summary>
        <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
          {served
            .filter(({ name }) => chosen.includes(name))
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

function ToolSwitch({
  name,
  description,
  isOn,
  isFixed,
  onToggle,
}: Readonly<{
  name: string
  description: string
  isOn: boolean
  isFixed: boolean
  onToggle: (isOn: boolean) => void
}>) {
  const id = useId()
  const descriptionId = useId()
  return (
    <li className="flex items-start gap-3">
      <Switch
        id={id}
        checked={isOn}
        disabled={isFixed}
        onCheckedChange={onToggle}
        aria-describedby={descriptionId}
        className="mt-0.5"
      />
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={id}>{toolName(name)}</Label>
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      </div>
    </li>
  )
}
