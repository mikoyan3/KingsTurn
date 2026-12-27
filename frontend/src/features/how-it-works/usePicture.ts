// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'
import { exampleTokens, exampleTurn } from './facts'
import { freeArea } from './fit.ts'
import { loadScene } from './loadScene.ts'
import {
  SceneUnsupportedError,
  type CreateScene,
  type HowItWorksScene,
  type Insets,
  type OpeningPhase,
  type Quality,
  type SceneView,
} from './sceneContract.ts'
import type { CardId, How, Mode, StepId, WholeId } from './tour.ts'
import { SCENE_WORDS } from './words.ts'
import type { Theme } from '@/shared/lib/theme.ts'
import { useMediaQuery } from '@/shared/lib/useMediaQuery.ts'

/**
 * The smallest window that shows the picture: the app's own `fit` size, 1024 × 640 (design 3.5). The
 * same query as the `fit` variant in `index.css`.
 */
const PICTURE_QUERY = '(width >= 64rem) and (height >= 40rem)'

/**
 * The longest the opening sequence waits for the scene's chunk, in milliseconds: on a slow connection the
 * words then come first, as on every other step (design 3.4).
 */
const LONGEST_TITLE_MS = 4000

/** Why the page tells the story in words only: one line each (design 3.5). */
type TextOnlyReason = 'noWebgl' | 'small' | 'lost'

/**
 * The picture's state, marked on the page for the browser tests (design 19.2): `loading` until the
 * scene is made, then `moving` until it reports that it has come to rest, then `still`.
 */
type PictureState = 'loading' | 'moving' | 'still'

interface Wanted {
  step: StepId
  mode: Mode
  how: How
  /** How many times the reader pressed Reset: each shows the view anew, with a straight camera. */
  resets: number
  cardOpen: boolean
  reducedMotion: boolean
  /** Whether the opening sequence plays: a new scene then begins with it instead of the step (design 15). */
  isOpening: boolean
  /** The title card of the opening sequence, while it plays: it comes in before the scene is made. */
  titleCard: RefObject<HTMLElement | null>
  /** The opening sequence has come to this phase, or is over. */
  onOpening: (phase: OpeningPhase | null) => void
  /** The quality the page is in, or `null` before the first scene asked {@link pickStartQuality}. */
  quality: Quality | null
  /** The quality a new scene starts in. */
  pickStartQuality: () => Quality
  /** Full quality is too slow on this machine. */
  onSlow: () => void
  /** The reader clicked a part of the picture, or nothing. */
  onPick: (card: CardId | null) => void
  /** The reader clicked a piece in the view of all six. */
  onEnter: (whole: WholeId) => void
  /** The pointer is over a part of the picture, at this place in the window, or over none. */
  onHover: (card: CardId | null, x: number, y: number) => void
}

interface Picture {
  /** Why there is no picture, or `null` while there is one. */
  reason: TextOnlyReason | null
  state: PictureState
  /**
   * Step 3.3: how many tokens of the answer are on the scene's ribbon now, so that the panel writes
   * in step with it (design 6.4). `null` when nothing is being written: the answer is all there.
   */
  written: number | null
  /** Where the page puts the scene's canvas. */
  host: RefObject<HTMLDivElement | null>
  /** Where the page writes the labels the scene places (design 17.2). */
  labels: RefObject<HTMLDivElement | null>
}

/**
 * The picture behind the panel (design 3.3 to 3.5, 14.3, 17.2): loads the scene's chunk once the
 * words are on screen, makes a scene on a fresh canvas whenever the window is large enough, tells it
 * the step, the theme, the quality, the motion and the free area, and frees it when the window becomes too small
 * or the page is left. A failed load or scene gives the text-only page for good. It stays one hook
 * because its effects share the scene and the view it last rested at.
 */
export function usePicture({
  step,
  mode,
  how,
  resets,
  cardOpen,
  reducedMotion,
  isOpening,
  titleCard,
  onOpening,
  quality,
  pickStartQuality,
  onSlow,
  onPick,
  onEnter,
  onHover,
}: Wanted): Picture {
  const fits = useMediaQuery(PICTURE_QUERY)
  const theme = useShownTheme()
  const [failure, setFailure] = useState<'noWebgl' | 'lost' | null>(null)
  const reason = failure ?? (fits ? null : 'small')
  const canDraw = reason === null
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<HowItWorksScene | null>(null)
  /** The view the scene last came to rest at, and which scene. */
  const [rested, setRested] = useState<{ scene: HowItWorksScene; view: SceneView } | null>(null)
  /** What the scene last reported written at this step, or `null` before its first report. */
  const [reported, setReported] = useState<number | null>(null)

  // What a new scene starts with: the page's state when the chunk arrives, not when it was asked for.
  const start = useRef({ theme, reducedMotion, cardOpen })
  useEffect(() => {
    start.current = { theme, reducedMotion, cardOpen }
  }, [theme, reducedMotion, cardOpen])

  // What the scene calls back lives as long as the scene; these reach the page as it is by then.
  const pick = useEffectEvent(onPick)
  const enter = useEffectEvent(onEnter)
  const hover = useEffectEvent(onHover)
  const tellOpening = useEffectEvent(onOpening)
  const slow = useEffectEvent(onSlow)
  const pickFirstQuality = useEffectEvent(pickStartQuality)

  /** When the page began to load the scene, with its words on screen: a time of `performance.now()`. */
  const wordsSince = useRef(0)
  useEffect(() => {
    wordsSince.current = performance.now()
    const into = host.current
    const labelLayer = labels.current
    if (!canDraw || into === null || labelLayer === null) return
    // A canvas whose graphics context was freed cannot draw again, and React mounts every effect
    // twice in development: each scene gets a canvas of its own (#296).
    const canvas = document.createElement('canvas')
    canvas.className = 'block size-full'
    into.append(canvas)
    let cancelled = false
    let made: HowItWorksScene | null = null

    function fail(error: unknown): void {
      if (cancelled) return
      if (error instanceof SceneUnsupportedError) {
        setFailure('noWebgl')
        return
      }
      console.error('How it works: the 3D picture stopped working', error)
      setFailure('lost')
    }

    const titleTimer = window.setTimeout(() => {
      tellOpening(null)
    }, LONGEST_TITLE_MS)

    async function loadBehindWords(): Promise<CreateScene> {
      const createScene = await loadScene()
      window.clearTimeout(titleTimer)
      await animationsIn(titleCard.current)
      return createScene
    }

    loadBehindWords().then(
      (createScene) => {
        if (cancelled) return
        try {
          const scene = createScene({
            canvas,
            labels: labelLayer,
            facts: exampleTurn,
            tokens: exampleTokens,
            words: SCENE_WORDS,
            theme: start.current.theme,
            quality: pickFirstQuality(),
            reducedMotion: start.current.reducedMotion,
            insets: insetsFor(start.current.cardOpen),
            on: {
              pick: (card) => {
                pick(card)
              },
              enter: (whole) => {
                enter(whole)
              },
              hover: (card, x, y) => {
                hover(card, x, y)
              },
              written: setReported,
              rest: (view) => {
                setRested({ scene, view })
              },
              slow: () => {
                slow()
              },
              lost: () => {
                setFailure('lost')
              },
            },
          })
          made = scene
          setScene(scene)
          // The first view of a scene is at once: the whole answer stands, also after a Next.
          setReported(exampleTokens.answers[0].length)
        } catch (error) {
          fail(error)
        }
      },
      (error: unknown) => {
        fail(error)
      },
    )

    return () => {
      window.clearTimeout(titleTimer)
      cancelled = true
      made?.dispose()
      canvas.remove()
      setScene(null)
      hover(null, 0, 0)
    }
  }, [canDraw, titleCard])

  // The opening sequence is over for the page: a scene that still plays it stops. Before the next effect,
  // which may already ask for another view.
  const skipOpening = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (isOpening) return
    skipOpening.current?.()
    skipOpening.current = null
  }, [isOpening])

  // The view: the first one a scene shows is at once, or comes with the opening sequence, then as the
  // reader got there; with reduced motion every view appears at once (design 11.4).
  const shownTo = useRef<{ scene: HowItWorksScene; view: SceneView; resets: number } | null>(null)
  useEffect(() => {
    if (scene === null) return
    const shown = shownTo.current?.scene === scene ? shownTo.current : null
    const before = shown?.view ?? null
    const view: SceneView = { step, mode }
    if (shown !== null && sameView(shown.view, view) && shown.resets === resets) return
    shownTo.current = { scene, view, resets }
    // A rest from before this show says nothing about it: the picture is moving until the scene
    // rests again, also on a view it rested at before.
    setRested(null)
    // So does what was written before, once the step changes.
    if (before !== null && before.step !== step) setReported(null)
    if (before === null && isOpening) {
      const titleShownFor = (performance.now() - wordsSince.current) / 1000
      skipOpening.current = scene.open((phase) => {
        tellOpening(phase)
      }, titleShownFor)
      return
    }
    scene.show(view, before === null || reducedMotion ? 'jump' : how)
  }, [scene, step, mode, how, resets, reducedMotion, isOpening])

  // The theme changes the scene in place: the step and an open card stay (design 5).
  useEffect(() => {
    scene?.setTheme(theme)
  }, [scene, theme])

  useEffect(() => {
    scene?.setReducedMotion(reducedMotion)
  }, [scene, reducedMotion])

  useEffect(() => {
    if (quality !== null) scene?.setQuality(quality)
  }, [scene, quality])

  // The free area follows the window and the card (design 10.1).
  useEffect(() => {
    if (scene === null) return
    const send = (): void => {
      scene.setInsets(insetsFor(cardOpen))
    }
    send()
    window.addEventListener('resize', send)
    return () => {
      window.removeEventListener('resize', send)
    }
  }, [scene, cardOpen])

  const state: PictureState =
    scene === null
      ? 'loading'
      : rested?.scene === scene && sameView(rested.view, { step, mode })
        ? 'still'
        : 'moving'
  // Only Next writes the answer piece by piece. Until the scene's first report nothing is written,
  // so that the whole answer does not flash up before it.
  const writing = scene !== null && !reducedMotion && how === 'travel'
  return { reason, state, written: writing ? (reported ?? 0) : null, host, labels }
}

function sameView(one: SceneView, other: SceneView): boolean {
  return one.step === other.step && one.mode === other.mode
}

/** Resolves once every animation inside `element` is over, or gone with its element. */
async function animationsIn(element: HTMLElement | null): Promise<void> {
  const animations = element?.getAnimations({ subtree: true }) ?? []
  await Promise.allSettled(animations.map(({ finished }) => finished))
}

/** The free area of design 10.1 and 7.1 in the window as it is now. */
function insetsFor(cardOpen: boolean): Insets {
  return freeArea({ width: window.innerWidth, height: window.innerHeight }, cardOpen)
}

/**
 * The app's theme: the `dark` class on the root element. The theme switch keeps its state to
 * itself, so the page watches the class (design 17.3).
 */
function useShownTheme(): Theme {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange)
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      return () => {
        observer.disconnect()
      }
    },
    () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light'),
  )
}
