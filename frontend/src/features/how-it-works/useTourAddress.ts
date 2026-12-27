// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { addressNamed, STEPS, type Address, type TourAction } from './tour.ts'
import { STEP_WORDS, UI } from './words.ts'

const BASE = '/how-it-works'

/** The path of an address (design 3.1): the first step is the page's own. */
function pathOf(address: Address): string {
  return address === addressNamed(undefined) ? BASE : `${BASE}/${address}`
}

/** The number and title of a step, or the name of the view of all six. */
function nameOf(address: Address): string {
  const step = STEPS.find(({ id }) => id === address)
  return step === undefined ? UI.controls.all : `${step.n} ${STEP_WORDS[step.id].title}`
}

/**
 * Keeps the tour and the page's address together (design 3.1), and returns what a polite live region
 * says for a new step or the view of all six (design 18). `current` is where the tour is, `named` what the
 * address names.
 */
export function useTourAddress(
  current: Address,
  named: Address,
  dispatch: (action: TourAction) => void,
): string {
  const navigate = useNavigate()
  const [announced, setAnnounced] = useState('')
  const shown = useRef(current)

  // The address follows the tour and is replaced, not pushed, so Back leaves the page (design 3.1).
  const path = pathOf(current)
  useEffect(() => {
    if (window.location.pathname !== path) void navigate(path, { replace: true })
  }, [path, navigate])

  // An address from outside the page (the top bar's link, a typed one) opens what it names.
  useEffect(() => {
    if (named !== shown.current) dispatch({ type: 'address', to: named })
  }, [named, dispatch])

  // The first step is not announced: it is the page's own heading.
  useEffect(() => {
    if (shown.current === current) return
    shown.current = current
    setAnnounced(nameOf(current))
  }, [current])

  return announced
}
