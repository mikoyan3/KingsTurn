// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { CardId, StepId } from '../tour.ts'
import { CARDS, UI } from '../words.ts'
import { Technical } from './Technical.tsx'

/**
 * An explanation card (design 4.3, 7.1): the line above the title, the title, four parts, in the
 * point's card a button to the channel's, and "Technical details", closed at first. It does not block the page. Opening it moves the focus to
 * its close button; the page gives the focus back when it closes.
 */
export function ExplanationCard({
  card,
  step,
  reducedMotion,
  onOpen,
  onClose,
}: Readonly<{
  card: CardId
  /** The current step: the point's card lists the steps up to it. */
  step: StepId
  reducedMotion: boolean
  /** This card leads to another one, which takes its place. */
  onOpen: (card: CardId) => void
  onClose: () => void
}>): ReactElement {
  const titleId = useId()
  const close = useRef<HTMLButtonElement>(null)
  const words = CARDS[card]

  useEffect(() => {
    close.current?.focus()
  }, [card])

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={cn(
        'glass-panel fixed top-28 right-7 bottom-28 z-30 flex w-(--how-card-width) flex-col gap-4 overflow-y-auto rounded-3xl bg-drawer p-5.5 max-lg:top-14 max-lg:right-0 max-lg:bottom-0 max-lg:w-[min(440px,94vw)] max-lg:rounded-r-none',
        !reducedMotion && 'card-in',
      )}
    >
      <Button
        ref={close}
        variant="ghost"
        size="icon-sm"
        aria-label={UI.card.close}
        onClick={onClose}
        className="self-end"
      >
        <X aria-hidden="true" />
      </Button>
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">
          {words.eyebrow}
        </p>
        <h2 id={titleId} className="font-heading text-[28px] font-bold">
          {words.title}
        </h2>
      </div>
      <Part heading={UI.card.runs} text={words.runs} />
      <Part heading={UI.card.what} text={words.what} />
      <Part heading={UI.card.why} text={words.why} />
      <Part heading={UI.card.how} text={words.how} />
      {/* No step has the channel's card as its own: this is its way in by keyboard (design 4.3). */}
      {card === 'point' && (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 self-start"
          onClick={() => {
            onOpen('channel')
          }}
        >
          {CARDS.channel.title}
        </Button>
      )}
      {/* The key closes it again when another card opens in this one's place. */}
      <details key={card} className="group">
        <summary className="cursor-pointer py-1 rounded-md text-sm font-medium outline-none focus-outline">
          {UI.card.technical}
        </summary>
        <div className="flex flex-col gap-2 pt-3 text-sm">
          <Technical card={card} step={step} />
        </div>
      </details>
    </div>
  )
}

function Part({ heading, text }: Readonly<{ heading: string; text: string }>): ReactElement {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{heading}</h3>
      <p className="text-sm leading-relaxed">{text}</p>
    </section>
  )
}
