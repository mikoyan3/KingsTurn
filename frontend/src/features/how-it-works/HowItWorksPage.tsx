import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react'
import { useNavigate, useParams } from 'react-router'
import { cn } from '@/shared/lib/utils.ts'
import { ExplanationCard } from './components/ExplanationCard.tsx'
import { StepPanel } from './components/StepPanel.tsx'
import { Transport } from './components/Transport.tsx'
import { startAt, stepAt, stepIndex, tour } from './tour.ts'
import { STEP_WORDS, UI } from './words.ts'

const BASE = '/how-it-works'

/** The address of a step (design 3.1): the first step is the page's own address. */
function addressOf(step: number): string {
  return step === 0 ? BASE : `${BASE}/${stepAt(step).id}`
}

/** The step an address names; an unknown id, or none, is the first step (design 3.1). */
function stepOf(id: string | undefined): number {
  return id === undefined ? 0 : (stepIndex(id) ?? 0)
}

/**
 * Whether an arrow key belongs to what has the focus: a text field, a slider or a menu keeps its
 * own arrows (design 5).
 */
function keepsArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest('input, textarea, select')) return true
  return (
    target.closest(
      '[role="slider"], [role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="listbox"], [role="combobox"], [role="spinbutton"], [role="textbox"]',
    ) !== null
  )
}

/**
 * The "How it works" page (design 3 to 5, 17.1): reads the address, owns the tour's state, and shows
 * the story in words. The picture comes with later tickets; until then the page is always in its
 * text-only layout (design 3.5): the panel centred, the transport stuck to the bottom of the window.
 */
export function HowItWorksPage(): ReactElement {
  const { step: id } = useParams()
  const navigate = useNavigate()
  const [state, dispatch] = useReducer(tour, stepOf(id), startAt)
  const [announced, setAnnounced] = useState('')
  const about = useRef<HTMLButtonElement>(null)
  /** What had the focus when the card opened: it gets the focus back when the card closes (design 7.1). */
  const opener = useRef<HTMLElement | null>(null)
  const step = stepAt(state.step)

  // The address follows the step and is replaced, not pushed, so Back leaves the page (design 3.1).
  const address = addressOf(state.step)
  useEffect(() => {
    if (window.location.pathname !== address) void navigate(address, { replace: true })
  }, [address, navigate])

  // An address from outside the page (the top bar's link, a typed one) opens its step.
  const named = stepOf(id)
  const shown = useRef(state.step)
  useEffect(() => {
    if (named !== shown.current) dispatch({ type: 'address', step: named })
  }, [named])

  // A polite live region says the new step (design 18); the first one is the page's own heading.
  useEffect(() => {
    if (shown.current === state.step) return
    shown.current = state.step
    setAnnounced(`${step.n} ${STEP_WORDS[step.id].title}`)
  }, [state.step, step])

  // Focus goes back to what opened the card when it closes, or to "About this part" (design 7.1).
  const card = state.card
  const hadCard = useRef(false)
  useEffect(() => {
    if (card !== null) {
      hadCard.current = true
      return
    }
    if (!hadCard.current) return
    hadCard.current = false
    const back = opener.current
    opener.current = null
    // A step change closes the card with Next or an arrow key, which keeps its own focus.
    if (back !== null && back.isConnected && document.activeElement === document.body) back.focus()
    else if (document.activeElement === document.body) about.current?.focus()
  }, [card])

  // ← and → step, Esc closes; no letter does anything (design 5).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') {
        dispatch({ type: 'close' })
        return
      }
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      if (keepsArrows(event.target)) return
      event.preventDefault()
      dispatch({ type: event.key === 'ArrowRight' ? 'next' : 'previous' })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    // An open card stands at the right edge; the column is centred in the space left of it.
    <section className={cn('w-full', card !== null && 'lg:pr-[calc(var(--how-card-width)+28px)]')}>
      <div className="mx-auto flex w-full max-w-170 flex-col gap-5 pb-4">
        <h1 className="sr-only">{UI.page}</h1>
        <StepPanel
          step={step}
          how={state.how}
          aboutRef={about}
          onAbout={() => {
            opener.current = about.current
            dispatch({ type: 'open', card: step.card })
          }}
        />
        <p role="status" aria-live="polite" className="sr-only">
          {announced}
        </p>
        <div className="sticky bottom-5.5 z-20 flex justify-center">
          <Transport
            step={state.step}
            onPrevious={() => {
              dispatch({ type: 'previous' })
            }}
            onNext={() => {
              dispatch({ type: 'next' })
            }}
            onWhole={(whole) => {
              dispatch({ type: 'whole', whole })
            }}
            onReset={() => {
              dispatch({ type: 'reset' })
            }}
          />
        </div>
        {card !== null && (
          <ExplanationCard
            card={card}
            onClose={() => {
              dispatch({ type: 'close' })
            }}
          />
        )}
      </div>
    </section>
  )
}
