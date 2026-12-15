import { useId, type ReactElement } from 'react'

/**
 * Final mix's range (research design §33): a labelled slider in the accent colour with a word
 * under each end ("Predictable" … "Surprising"), so a reader knows which way is which without
 * reading the number.
 */
export function Range({
  label,
  value,
  min,
  max,
  step,
  low,
  high,
  valueText,
  onChange,
}: Readonly<{
  label: string
  value: number
  min: number
  max: number
  step: number
  /** The word under the lowest value. */
  low: string
  /** The word under the highest value. */
  high: string
  /** Words shown and announced instead of the number, e.g. when no value is set yet. */
  valueText?: string | undefined
  onChange: (value: number) => void
}>): ReactElement {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2 text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {/* The slider tells a screen reader its value itself. */}
        <span aria-hidden="true" className="ml-auto text-muted-foreground tabular-nums">
          {valueText ?? value}
        </span>
      </div>
      <input
        id={id}
        type="range"
        aria-valuetext={valueText}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value))
        }}
        className="w-full accent-primary focus-outline"
      />
      <div aria-hidden="true" className="flex text-sm text-muted-foreground">
        <span>{low}</span>
        <span className="ml-auto">{high}</span>
      </div>
    </div>
  )
}
