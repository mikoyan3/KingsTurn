// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { Fragment, type ReactElement, type RefObject } from 'react'
import { WHOLE_IDS, type WholeId } from '../tour.ts'
import { useFocusAfter } from '../useFocusAfter.ts'
import { WHOLES } from '../words.ts'
import { FootLabel } from './FootLabel.tsx'

/**
 * The labels under all six pieces (design 4.5, 18), in the order of the story: each names its piece and
 * says where it runs. Pressing one enters the piece.
 */
export function AllSixLabels({
  focusAfter,
  onEnter,
}: Readonly<{
  /** What gets the focus when the labels go while one of them has it. */
  focusAfter: RefObject<HTMLButtonElement | null>
  onEnter: (whole: WholeId) => void
}>): ReactElement {
  const labels = useFocusAfter<HTMLDivElement>(focusAfter)
  return (
    <div ref={labels} className="contents">
      {WHOLE_IDS.map((whole) => (
        <FootLabel
          key={whole}
          whole={whole}
          onPress={() => {
            onEnter(whole)
          }}
        >
          {WHOLES[whole].runs.map((line) => (
            <Fragment key={line}>
              {' '}
              <span className="text-xs leading-4 text-balance xl:text-[12.5px] text-muted-foreground">
                {line}
              </span>
            </Fragment>
          ))}
        </FootLabel>
      ))}
    </div>
  )
}
