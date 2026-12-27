// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement } from 'react'
import type { WholeId } from '../tour.ts'
import { WHOLES } from '../words.ts'

/**
 * The label beside a closed piece (design 4.5): the piece in small capitals, the whole's name, and
 * two lines that say where it runs, with a short line pointing to the piece. The page writes it; the
 * scene places it beside its piece and fades it (design 17.2), so it starts hidden, out of the tab
 * order, until the scene shows it. Pressing it opens the piece's card. In a narrow or tall window a long name takes two
 * lines: on one, the Rook’s would lie over his foot.
 */
export function WholeLabel({
  whole,
  onOpen,
}: Readonly<{ whole: WholeId; onOpen: (button: HTMLButtonElement) => void }>): ReactElement {
  const words = WHOLES[whole]
  return (
    <button
      type="button"
      data-whole={whole}
      onClick={(event) => {
        onOpen(event.currentTarget)
      }}
      className="pointer-events-auto invisible absolute top-0 left-0 -mt-10 grid cursor-pointer justify-items-start gap-0.5 rounded-md pl-9.5 text-left whitespace-nowrap opacity-0 outline-none will-change-transform before:absolute before:top-10 before:left-0 before:h-px before:w-7 before:bg-foreground/45 focus-outline"
    >
      <span className="text-[11px] font-bold tracking-[0.22em] text-muted-foreground uppercase">
        {words.piece}
      </span>{' '}
      <span className="font-heading text-[22px] font-bold tracking-[-0.01em] text-foreground [@media_(width<90rem)_or_(aspect-ratio<3/2)]:max-w-40 [@media_(width<90rem)_or_(aspect-ratio<3/2)]:leading-7 [@media_(width<90rem)_or_(aspect-ratio<3/2)]:whitespace-normal">
        {words.name}
      </span>{' '}
      <span className="text-[12.5px] text-muted-foreground">{words.runs[0]}</span>{' '}
      <span className="text-[12.5px] text-muted-foreground">{words.runs[1]}</span>
    </button>
  )
}
