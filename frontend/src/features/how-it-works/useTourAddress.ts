// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { stepAt, type TourAction } from './tour.ts'
import { STEP_WORDS } from './words.ts'

const BASE = '/how-it-works'

/** The address of a step (design 3.1): the first step is the page's own address. */
function addressOf(step: number): string {
  return step === 0 ? BASE : `${BASE}/${stepAt(step).id}`
}

/**
 * Keeps the tour's step and the page's address together (design 3.1), and returns what a polite live
 * region says for a new step (design 18). `current` is the tour's step, `named` the step the address
 * names.
 */
export function useTourAddress(
  current: number,
  named: number,
  dispatch: (action: TourAction) => void,
): string {
  const navigate = useNavigate()
  const [announced, setAnnounced] = useState('')
  const shown = useRef(current)

  // The address follows the step and is replaced, not pushed, so Back leaves the page (design 3.1).
  const address = addressOf(current)
  useEffect(() => {
    if (window.location.pathname !== address) void navigate(address, { replace: true })
  }, [address, navigate])

  // An address from outside the page (the top bar's link, a typed one) opens its step.
  useEffect(() => {
    if (named !== shown.current) dispatch({ type: 'address', step: named })
  }, [named, dispatch])

  // The first step is not announced: it is the page's own heading.
  useEffect(() => {
    if (shown.current === current) return
    shown.current = current
    const { n, id } = stepAt(current)
    setAnnounced(`${n} ${STEP_WORDS[id].title}`)
  }, [current])

  return announced
}
