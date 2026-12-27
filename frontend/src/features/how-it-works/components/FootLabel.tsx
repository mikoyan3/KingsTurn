// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, ReactNode } from 'react'
import type { WholeId } from '../tour.ts'
import { WHOLES } from '../words.ts'

/**
 * The label under the foot of a closed piece where more than one stands (design 4.5, 9): the piece in
 * small capitals, the whole's name, and what else the view says of it. As the label beside a lone piece, the
 * page writes it and the scene places and fades it, so it starts hidden.
 */
export function FootLabel({
  whole,
  onPress,
  children,
}: Readonly<{
  whole: WholeId
  onPress: (button: HTMLButtonElement) => void
  children?: ReactNode
}>): ReactElement {
  const words = WHOLES[whole]
  return (
    <button
      type="button"
      data-whole={whole}
      data-under-foot=""
      onClick={(event) => {
        onPress(event.currentTarget)
      }}
      className="pointer-events-auto invisible absolute top-0 left-0 mt-3.5 grid max-w-[calc(100vw/6-12px)] cursor-pointer justify-items-center gap-y-0.5 rounded-md px-1 text-center opacity-0 outline-none will-change-transform focus-outline"
    >
      <span className="text-[11px] leading-[14px] font-bold tracking-[0.22em] text-muted-foreground uppercase">
        {words.piece}
      </span>{' '}
      <span className="font-heading text-[clamp(16px,1.35vw,21px)] leading-[1.1] font-bold tracking-[-0.01em] text-balance text-foreground">
        {words.name}
      </span>
      {children}
    </button>
  )
}
