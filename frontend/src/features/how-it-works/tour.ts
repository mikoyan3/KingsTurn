// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The tour (design 17.1): the steps in order, and one pure function from the tour's state and an
// action to its next state. It knows nothing about React, addresses or the keyboard.

/** The six pieces, in the order of the story (design 4.5). */
export const WHOLE_IDS = ['position', 'setup', 'model', 'tools', 'rules', 'referee'] as const
export type WholeId = (typeof WHOLE_IDS)[number]

/** blue: text on its way to the model; orange: text the model wrote; green: the referee (design 6). */
export const COLOURS = ['blue', 'orange', 'green'] as const
export type Colour = (typeof COLOURS)[number]

/** The 31 steps, in order (design 6). Their id is their address (design 3.1). */
const STEP_LIST = [
  { id: 'position-start', n: '1.0', whole: 'position', colour: 'blue', card: 'position' },
  { id: 'position-board', n: '1.1', whole: 'position', colour: 'blue', card: 'board' },
  { id: 'position-fen', n: '1.2', whole: 'position', colour: 'blue', card: 'fen' },
  { id: 'position-message', n: '1.3', whole: 'position', colour: 'blue', card: 'message' },
  { id: 'setup-arrive', n: '2.0', whole: 'setup', colour: 'blue', card: 'setup' },
  { id: 'setup-instructions', n: '2.1', whole: 'setup', colour: 'blue', card: 'instructions' },
  { id: 'setup-asking', n: '2.2', whole: 'setup', colour: 'blue', card: 'asking' },
  { id: 'setup-tools', n: '2.3', whole: 'setup', colour: 'blue', card: 'toolsOffered' },
  { id: 'setup-prompt', n: '2.4', whole: 'setup', colour: 'blue', card: 'prompt' },
  { id: 'model-arrive', n: '3.0', whole: 'model', colour: 'blue', card: 'model' },
  { id: 'model-tokens', n: '3.1', whole: 'model', colour: 'blue', card: 'tokens' },
  { id: 'model-weights', n: '3.2', whole: 'model', colour: 'blue', card: 'weights' },
  { id: 'model-writing', n: '3.3', whole: 'model', colour: 'orange', card: 'writing' },
  { id: 'model-request', n: '3.4', whole: 'model', colour: 'orange', card: 'writing' },
  { id: 'tools-arrive', n: '4.0', whole: 'tools', colour: 'orange', card: 'tools' },
  { id: 'tools-readable', n: '4.1', whole: 'tools', colour: 'orange', card: 'readable' },
  { id: 'tools-which', n: '4.2', whole: 'tools', colour: 'orange', card: 'which' },
  { id: 'tools-facts', n: '4.3', whole: 'tools', colour: 'blue', card: 'facts' },
  { id: 'tools-answer', n: '4.4', whole: 'tools', colour: 'blue', card: 'loop' },
  { id: 'tools-again', n: '4.5', whole: 'tools', colour: 'orange', card: 'loop' },
  { id: 'tools-try', n: '4.6', whole: 'tools', colour: 'blue', card: 'loop' },
  { id: 'tools-decision', n: '4.7', whole: 'tools', colour: 'orange', card: 'loop' },
  { id: 'rules-arrive', n: '5.0', whole: 'rules', colour: 'orange', card: 'rules' },
  { id: 'rules-legal', n: '5.1', whole: 'rules', colour: 'orange', card: 'legal' },
  { id: 'rules-refused', n: '5.2', whole: 'rules', colour: 'orange', card: 'refused' },
  { id: 'rules-moves', n: '5.3', whole: 'rules', colour: 'orange', card: 'moves' },
  { id: 'rules-recorded', n: '5.4', whole: 'rules', colour: 'orange', card: 'recorded' },
  { id: 'referee-asleep', n: '6.0', whole: 'referee', colour: 'green', card: 'referee' },
  { id: 'referee-positions', n: '6.1', whole: 'referee', colour: 'green', card: 'positions' },
  { id: 'referee-costs', n: '6.2', whole: 'referee', colour: 'green', card: 'costs' },
  { id: 'referee-accuracy', n: '6.3', whole: 'referee', colour: 'green', card: 'accuracy' },
] as const satisfies readonly {
  id: string
  n: string
  whole: WholeId
  colour: Colour
  card: string
}[]

export type Step = (typeof STEP_LIST)[number]
export type StepId = Step['id']
/** The cards: one for each step's part, and two that belong to no step (design 7.2). */
export type CardId = Step['card'] | 'channel' | 'point'

export const STEPS: readonly Step[] = STEP_LIST

/** The step at `index`, which the tour keeps inside {@link STEPS}. */
export function stepAt(index: number): Step {
  const step = STEPS[index]
  if (step === undefined)
    throw new RangeError(`No step ${String(index)} of ${String(STEPS.length)}`)
  return step
}

/** Whether the step is part of the round trip between the Queen and the Knight: 4.4 to 4.7 (design 6.5). */
export function isRoundTrip({ card }: Step): boolean {
  return card === 'loop'
}

/** The two pieces of the round trip, side by side in the picture (design 9). */
export const ROUND_TRIP_PIECES: readonly WholeId[] = ['model', 'tools']

/** The index of the step with this id, or `undefined` for an unknown one. */
export function stepIndex(id: string): number | undefined {
  const index = STEPS.findIndex((step) => step.id === id)
  return index === -1 ? undefined : index
}

/** A piece that has steps, with the indexes of its first and last step: one bar of the map (design 4.2). */
export interface WholeSpan {
  whole: WholeId
  first: number
  last: number
}

export const WHOLE_SPANS: readonly WholeSpan[] = WHOLE_IDS.flatMap((whole) => {
  const first = STEPS.findIndex((step) => step.whole === whole)
  if (first === -1) return []
  const last = STEPS.findLastIndex((step) => step.whole === whole)
  return [{ whole, first, last }]
})

/** A piece's own card: the card of its first step (design 7.2). */
export function cardOfWhole(whole: WholeId): CardId {
  const span = WHOLE_SPANS.find((candidate) => candidate.whole === whole)
  return stepAt(span?.first ?? 0).card
}

/**
 * How the picture should reach the step (design 17.1, 17.2): `travel` for Next, `settle` for
 * Previous, the map and every change of view, `jump` for an address and Reset. Part of the tour's state by design 17.1; the scene
 * is its reader.
 */
export type How = 'travel' | 'settle' | 'jump'

/** What the reader looks at: the step, the inside of its whole piece, or all six pieces (design 5). */
export type Mode = 'step' | 'inside' | 'all'

/** What an address of the page names: a step, or the view of all six pieces (design 3.1). */
export type Address = StepId | 'all'

/** The first step: the page's own address, and what an unknown one becomes (design 3.1). */
export const FIRST_STEP: StepId = 'position-start'

/** What the last part of the page's address names. */
export function addressNamed(id: string | undefined): Address {
  if (id === 'all') return id
  return STEPS.find((step) => step.id === id)?.id ?? FIRST_STEP
}

/** What the page's address names while the tour is in this state. */
export function addressOf({ mode, step }: TourState): Address {
  return mode === 'all' ? 'all' : stepAt(step).id
}

export interface TourState {
  /** The current step's index in {@link STEPS}; in the view of all six, the one the reader left. */
  step: number
  /** The open explanation card, if any. */
  card: CardId | null
  mode: Mode
  how: How
  /**
   * How many times the reader has pressed Reset: each time the picture shows the first step anew, with
   * the camera straight, also when the reader is there already (design 5).
   */
  resets: number
}

export type TourAction =
  | { type: 'next' }
  | { type: 'previous' }
  /** The first step of a piece, from the map or from the view of all six. */
  | { type: 'whole'; whole: WholeId }
  | { type: 'reset' }
  | { type: 'address'; to: Address }
  | { type: 'open'; card: CardId }
  /** A click in the picture: on a part, or on nothing, which closes an open card (design 5). */
  | { type: 'pick'; card: CardId | null }
  /** "Look inside", or "Close the piece" while it is open. */
  | { type: 'inside' }
  /** "All six pieces". */
  | { type: 'all' }
  /** From the view of all six back to the step the reader left. */
  | { type: 'back' }
  /** Closes the first of these that is open: the card, "Look inside", the view of all six (design 5, Esc). */
  | { type: 'close' }

export function startAt(address: Address): TourState {
  const mode = address === 'all' ? 'all' : 'step'
  const step = address === 'all' ? 0 : (stepIndex(address) ?? 0)
  return { step, card: null, mode, how: 'jump', resets: 0 }
}

/**
 * The tour's next state. A step change closes the card (design 5). In the view of all six, Next leads back
 * to the step the reader left, and Previous nowhere (design 4.2).
 */
export function tour(state: TourState, action: TourAction): TourState {
  switch (action.type) {
    case 'next':
      if (state.mode === 'all') return toStep(state)
      return go(state, Math.min(state.step + 1, STEPS.length - 1), 'travel')
    case 'previous':
      if (state.mode === 'all') return state
      return go(state, Math.max(state.step - 1, 0), 'settle')
    case 'whole': {
      const span = WHOLE_SPANS.find((candidate) => candidate.whole === action.whole)
      if (span === undefined) return state
      // The bar of the piece the reader is looking into closes it, and a piece among all six is entered,
      // also when the reader is on its first step.
      return go(toStep(state), span.first, 'settle')
    }
    case 'reset':
      // Step 1.0 with everything closed, also when the reader is already there (design 5).
      return { ...startAt(FIRST_STEP), resets: state.resets + 1 }
    case 'address':
      // The view of all six keeps the step the reader is on, to go back to.
      if (action.to === 'all') return { ...state, card: null, mode: 'all', how: 'jump' }
      return { ...startAt(action.to), resets: state.resets }
    case 'open':
    case 'pick':
      return { ...state, card: action.card }
    case 'inside':
      return state.mode === 'inside' ? toStep(state) : { ...state, mode: 'inside', how: 'settle' }
    case 'all':
      return { ...state, card: null, mode: 'all', how: 'settle' }
    case 'back':
      return toStep(state)
    case 'close':
      return state.card === null ? toStep(state) : { ...state, card: null }
  }
}

/**
 * Goes to `step`. Only a change of step closes the card and the opened piece: an arrow at an end
 * changes nothing.
 */
function go(state: TourState, step: number, how: How): TourState {
  if (step === state.step) return state
  return { ...state, step, card: null, mode: 'step', how }
}

/**
 * Back to the step from another view, which eases to its final state (design 17.2). A card opened over all six
 * pieces closes, because it says nothing about the step.
 */
function toStep(state: TourState): TourState {
  switch (state.mode) {
    case 'step':
      return state
    case 'inside':
      return { ...state, mode: 'step', how: 'settle' }
    case 'all':
      return { ...state, card: null, mode: 'step', how: 'settle' }
  }
}
