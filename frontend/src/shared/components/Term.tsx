import { useId, useRef, useState, type ReactElement, type ReactNode } from 'react'

/**
 * A plain word on screen with its exact term (CONTEXT.md) in a tooltip (#224, product design §11):
 * "AI setup" opens "Exact term: Harness version". It opens when the word is reached by keyboard,
 * pointed at with a mouse, or tapped, and closes with Escape, on leaving it, or with a second tap.
 * While open it also describes the word to a screen reader.
 */
export function Term({
  exact,
  note,
  children,
}: Readonly<{
  /** The term of CONTEXT.md, as the code, the API and the thesis call it. */
  exact: string
  /** An optional sentence after the term, saying what it means. */
  note?: string
  children: ReactNode
}>): ReactElement {
  const [open, setOpen] = useState(false)
  // The pointer that is pressing the word, from its press to its click; null for a key press. A tap
  // or click focuses the word before it clicks it: that focus must not open the tooltip, or a tap
  // would close it again at once. Only a tap toggles: a mouse user already opened it by pointing
  // at it and a keyboard user by reaching it, so their click or key press keeps it open.
  const pressedBy = useRef<string | null>(null)
  const id = useId()

  return (
    <span className="relative inline-block">
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        className="cursor-help rounded-sm underline decoration-dotted decoration-1 underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onPointerDown={(event) => {
          pressedBy.current = event.pointerType
        }}
        onFocus={() => {
          if (pressedBy.current === null) setOpen(true)
        }}
        onClick={() => {
          const tapped = pressedBy.current === 'touch' || pressedBy.current === 'pen'
          pressedBy.current = null
          setOpen((current) => (tapped ? !current : true))
        }}
        onBlur={() => {
          pressedBy.current = null
          setOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setOpen(true)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setOpen(false)
        }}
      >
        {children}
      </button>
      {open && (
        <span
          role="tooltip"
          id={id}
          className="absolute top-full left-0 z-50 mt-1 w-max max-w-72 rounded-lg bg-popover/95 px-2.5 py-1.5 text-left text-xs font-normal text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          {`Exact term: ${exact}.`}
          {note !== undefined && ` ${note}`}
        </span>
      )}
    </span>
  )
}
