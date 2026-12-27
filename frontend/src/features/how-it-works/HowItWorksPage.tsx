// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useReducer, useRef, useState, type ReactElement } from 'react'
import { useParams } from 'react-router'
import { useReducedMotion } from '@/shared/lib/useReducedMotion.ts'
import { cn } from '@/shared/lib/utils.ts'
import { AllSixLabels } from './components/AllSixLabels.tsx'
import { ExplanationCard } from './components/ExplanationCard.tsx'
import { FootLabel } from './components/FootLabel.tsx'
import { OpeningTitle } from './components/OpeningTitle.tsx'
import { Settings } from './components/Settings.tsx'
import { StationPills } from './components/StationPills.tsx'
import { StepPanel } from './components/StepPanel.tsx'
import { Tip } from './components/Tip.tsx'
import { Transport } from './components/Transport.tsx'
import { WholeLabel } from './components/WholeLabel.tsx'
import {
  addressNamed,
  addressOf,
  cardOfWhole,
  isRoundTrip,
  ROUND_TRIP_PIECES,
  startAt,
  stepAt,
  tour,
  type CardId,
  type WholeId,
} from './tour.ts'
import { useCardFocus } from './useCardFocus.ts'
import { useOpening } from './useOpening.ts'
import { usePicture } from './usePicture.ts'
import { useQuality } from './useQuality.ts'
import { useTip } from './useTip.ts'
import { useTourAddress } from './useTourAddress.ts'
import { useTourKeys } from './useTourKeys.ts'
import { UI } from './words.ts'

/**
 * The "How it works" page (design 3 to 5, 17.1): reads the address, owns the tour's state, and tells
 * the story in words. In a large enough window it fills the window and shows the picture behind
 * the panel (design 3.3); otherwise, or when the picture cannot be drawn, it is an ordinary page in
 * its text-only layout (design 3.5): the panel centred, the transport stuck to the bottom of the
 * window, and one line that says why. It stays one long component because the order of its parts
 * is the tab order (design 18).
 */
export function HowItWorksPage(): ReactElement {
  const { step: id } = useParams()
  const named = addressNamed(id)
  const [state, dispatch] = useReducer(tour, named, startAt)
  const step = stepAt(state.step)
  // Reduced motion starts from the system's setting; the pill switches it until the page is left
  // (design 4.4, 11.4). This one answer goes to everything on the page that moves: none of it asks
  // the system on its own, in code or in CSS.
  const systemMotion = useReducedMotion()
  const [chosenMotion, setChosenMotion] = useState<boolean | null>(null)
  const reducedMotion = chosenMotion ?? systemMotion
  // Only the page's own address, and not an unknown one that becomes it (design 3.1).
  const opening = useOpening(id === undefined)
  const titleCard = useRef<HTMLDivElement>(null)
  const { quality, pickStartQuality, onSlow, choose: chooseQuality } = useQuality()
  const nextButton = useRef<HTMLButtonElement>(null)
  const { about, rememberOpener } = useCardFocus(state.card, nextButton)
  const tip = useTip()
  const {
    reason,
    state: pictureState,
    written,
    host,
    labels,
  } = usePicture({
    step: step.id,
    mode: state.mode,
    how: state.how,
    resets: state.resets,
    cardOpen: state.card !== null,
    reducedMotion,
    isOpening: opening.phase !== null,
    titleCard,
    onOpening: opening.setPhase,
    quality,
    pickStartQuality,
    onSlow,
    onPick: (picked) => {
      // A click on nothing closes a card, and the focus still goes back to what opened it.
      if (picked !== null) rememberOpener(null)
      dispatch({ type: 'pick', card: picked })
    },
    onEnter: enter,
    onHover: tip.onHover,
  })
  const drawn = reason === null
  // Without the picture there is no view of all six: the page is at the step the reader left (design 3.5).
  if (!drawn && state.mode === 'all') dispatch({ type: 'back' })
  // The opening sequence needs the picture, and motion (design 15).
  if (opening.phase !== null && (!drawn || reducedMotion)) opening.setPhase(null)
  const isAll = state.mode === 'all'
  // Until the film is almost over the reader sees only it; then the rest comes in from the sides.
  const isArriving = opening.phase === 'arrival'
  const hasControls = opening.phase === null || isArriving
  const announced = useTourAddress(addressOf(state), named, dispatch)
  const card = state.card
  const lookInsideButton = useRef<HTMLButtonElement>(null)
  useTourKeys(dispatch)

  /** Goes to the first step of a piece, from the map or from the view of all six (design 5). */
  function enter(whole: WholeId): void {
    dispatch({ type: 'whole', whole })
  }

  /** Opens a card; the focus goes back to `opener` when it closes (design 7.1). */
  function openCard(opened: CardId, opener: HTMLButtonElement | null): void {
    rememberOpener(opener)
    dispatch({ type: 'open', card: opened })
  }

  return (
    <section
      data-how-it-works=""
      // The shell gives the whole window to a page that marks itself so (design 3.3).
      data-full-window={drawn ? '' : undefined}
      data-picture={drawn ? pictureState : undefined}
      // The lighter mode has solid panels, the shell's top bar too (design 14.1, `index.css`).
      data-solid-panels={drawn && quality === 'light' ? '' : undefined}
      className={cn(
        'w-full',
        // In words, an open card stands at the right edge; the column is centred in the space left
        // of it.
        !drawn && card !== null && 'lg:pr-[calc(var(--how-card-width)+28px)]',
      )}
    >
      {drawn && (
        <>
          <Tip place={tip.place} card={tip.hovered} />
          {/* The picture fills the window, also behind the glass top bar; everything it shows is
            said in the panel, so assistive technology skips it (design 3.3, 18). While the scene
            loads, the area shows the theme's background colour (design 3.4). */}
          <div ref={host} aria-hidden="true" className="fixed inset-0 z-0 bg-background" />
          {opening.phase !== null && <OpeningTitle ref={titleCard} phase={opening.phase} />}
        </>
      )}
      <div
        className={cn('flex w-full flex-col gap-5', drawn ? 'contents' : 'mx-auto max-w-170 pb-4')}
      >
        <h1 className="sr-only">{UI.page}</h1>
        {reason !== null && <p className="text-sm text-muted-foreground">{UI.textOnly[reason]}</p>}
        {/* All six pieces need the room, and none of them is the step's (design 4.1). */}
        {!isAll && hasControls && (
          <StepPanel
            step={step}
            how={state.how}
            written={written}
            reducedMotion={reducedMotion}
            aboutRef={about}
            className={
              drawn
                ? cn(
                    'fixed top-19 left-7 z-20 max-h-[calc(100vh-188px)] w-[min(420px,31vw)]',
                    isArriving && 'arrive-in [--arrive-x:-24px]',
                  )
                : undefined
            }
            onOpenPoint={(button) => {
              openCard('point', button)
            }}
            onAbout={() => {
              openCard(step.card, about.current)
            }}
          />
        )}
        {/* The labels the scene places beside its pieces, or under their feet: after the panel
            and before the transport in the tab order (design 4.5, 18). */}
        {drawn && (
          <div ref={labels} className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
            {isAll ? (
              <AllSixLabels focusAfter={nextButton} onEnter={enter} />
            ) : isRoundTrip(step) ? (
              ROUND_TRIP_PIECES.map((whole) => (
                <FootLabel
                  key={whole}
                  whole={whole}
                  onPress={(button) => {
                    openCard(cardOfWhole(whole), button)
                  }}
                />
              ))
            ) : (
              <WholeLabel
                key={step.whole}
                whole={step.whole}
                onOpen={(button) => {
                  openCard(cardOfWhole(step.whole), button)
                }}
              />
            )}
            {state.mode === 'inside' && step.whole === 'model' && (
              <StationPills
                current={step}
                focusAfter={lookInsideButton}
                onOpen={(stationCard, button) => {
                  openCard(stationCard, button)
                }}
              />
            )}
          </div>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {announced}
        </p>
        {hasControls && (
          <div
            className={cn(
              'z-20 flex justify-center',
              drawn ? 'fixed bottom-5.5 left-1/2 -translate-x-1/2' : 'sticky bottom-5.5',
              isArriving && 'arrive-in [--arrive-y:24px]',
            )}
          >
            <Transport
              step={state.step}
              mode={state.mode}
              views={
                drawn
                  ? {
                      onInside: () => {
                        dispatch({ type: 'inside' })
                      },
                      onAll: () => {
                        dispatch({ type: 'all' })
                      },
                    }
                  : null
              }
              nextRef={nextButton}
              lookInsideRef={lookInsideButton}
              onPrevious={() => {
                dispatch({ type: 'previous' })
              }}
              onNext={() => {
                dispatch({ type: 'next' })
              }}
              onWhole={enter}
              onReset={() => {
                dispatch({ type: 'reset' })
              }}
            />
          </div>
        )}
        {card !== null && (
          <ExplanationCard
            card={card}
            step={step.id}
            reducedMotion={reducedMotion}
            // The focus still goes back to what opened the first card.
            onOpen={(next) => {
              dispatch({ type: 'open', card: next })
            }}
            onClose={() => {
              dispatch({ type: 'close' })
            }}
          />
        )}
        {/* Last in the tab order (design 18); text only has no settings (design 3.5). */}
        {drawn && hasControls && (
          <Settings
            className={isArriving ? 'arrive-in [--arrive-x:24px]' : undefined}
            quality={quality}
            onQuality={chooseQuality}
            reducedMotion={reducedMotion}
            onReducedMotion={() => {
              setChosenMotion(!reducedMotion)
            }}
          />
        )}
      </div>
    </section>
  )
}
