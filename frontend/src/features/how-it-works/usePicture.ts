import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { exampleTokens, exampleTurn } from './facts'
import { loadScene } from './loadScene.ts'
import {
  SceneUnsupportedError,
  type HowItWorksScene,
  type Insets,
  type Theme,
} from './sceneContract.ts'
import type { How, StepId } from './tour.ts'

/**
 * The smallest window that shows the picture: the app's own `fit` size, 1024 × 640 (design 3.5). The
 * same query as the `fit` variant in `index.css`.
 */
export const PICTURE_QUERY = '(width >= 64rem) and (height >= 40rem)'

/** Why the page tells the story in words only: one line each (design 3.5). */
export type TextOnlyReason = 'noWebgl' | 'small' | 'lost'

/**
 * The picture's state, marked on the page for the browser tests (design 19.2): `loading` until the
 * scene is made, then `moving` until it reports that it has come to rest, then `still`.
 */
export type PictureState = 'loading' | 'moving' | 'still'

interface Wanted {
  step: StepId
  how: How
  cardOpen: boolean
  reducedMotion: boolean
}

interface Picture {
  /** Why there is no picture, or `null` while there is one. */
  reason: TextOnlyReason | null
  state: PictureState
  /** Where the page puts the scene's canvas. */
  host: RefObject<HTMLDivElement | null>
  /** Where the page writes the labels the scene places (design 17.2). */
  labels: RefObject<HTMLDivElement | null>
}

/**
 * The picture behind the panel (design 3.3 to 3.5, 14.3, 17.2): loads the scene's chunk once the
 * words are on screen, makes a scene on a fresh canvas whenever the window is large enough, tells it
 * the step, the theme, the motion and the free area, and frees it when the window becomes too small
 * or the page is left. A failed load or scene gives the text-only page for good.
 */
export function usePicture({ step, how, cardOpen, reducedMotion }: Wanted): Picture {
  const fits = useMediaQuery(PICTURE_QUERY)
  const theme = useTheme()
  const [failure, setFailure] = useState<'noWebgl' | 'lost' | null>(null)
  const reason = failure ?? (fits ? null : 'small')
  const wanted = reason === null
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<HowItWorksScene | null>(null)
  /** The step the scene last came to rest at, and which scene. */
  const [rested, setRested] = useState<{ scene: HowItWorksScene; step: StepId } | null>(null)

  // What a new scene starts with: the page's state when the chunk arrives, not when it was asked for.
  const start = useRef({ theme, reducedMotion, cardOpen })
  useEffect(() => {
    start.current = { theme, reducedMotion, cardOpen }
  }, [theme, reducedMotion, cardOpen])

  useEffect(() => {
    const into = host.current
    const labelLayer = labels.current
    if (!wanted || into === null || labelLayer === null) return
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

    loadScene().then(
      (createScene) => {
        if (cancelled) return
        try {
          const scene = createScene({
            canvas,
            labels: labelLayer,
            facts: exampleTurn,
            tokens: exampleTokens,
            words: {},
            theme: start.current.theme,
            quality: 'full',
            reducedMotion: start.current.reducedMotion,
            insets: insetsFor(start.current.cardOpen),
            on: {
              pick: () => {},
              enter: () => {},
              hover: () => {},
              written: () => {},
              rest: (view) => {
                setRested({ scene, step: view.step })
              },
              slow: () => {},
              lost: () => {
                setFailure('lost')
              },
            },
          })
          made = scene
          setScene(scene)
        } catch (error) {
          fail(error)
        }
      },
      (error: unknown) => {
        fail(error)
      },
    )

    return () => {
      cancelled = true
      made?.dispose()
      canvas.remove()
      setScene(null)
    }
  }, [wanted])

  // The step: the first one a scene shows is at once, then as the reader got there; with reduced
  // motion every step appears at once (design 11.4).
  const shownTo = useRef<{ scene: HowItWorksScene; step: StepId } | null>(null)
  useEffect(() => {
    if (scene === null) return
    const before = shownTo.current
    if (before?.scene === scene && before.step === step) return
    const first = before?.scene !== scene
    shownTo.current = { scene, step }
    // A rest from before this show says nothing about it: the picture is moving until the scene
    // rests again, also on a step it rested at before.
    setRested(null)
    scene.show({ step, mode: 'step' }, first || reducedMotion ? 'jump' : how)
  }, [scene, step, how, reducedMotion])

  // The theme changes the scene in place: the step and an open card stay (design 5).
  useEffect(() => {
    scene?.setTheme(theme)
  }, [scene, theme])

  useEffect(() => {
    scene?.setReducedMotion(reducedMotion)
  }, [scene, reducedMotion])

  // The free area follows the window and the card (design 10.1).
  useEffect(() => {
    if (scene === null) return
    function send(): void {
      scene?.setInsets(insetsFor(cardOpen))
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
      : rested?.scene === scene && rested.step === step
        ? 'still'
        : 'moving'
  return { reason, state, host, labels }
}

/**
 * The free area of design 10.1: the window minus the panel and its margins on the left, the card and
 * its margins on the right when one is open, the top bar and the transport.
 */
export function insetsFor(cardOpen: boolean): Insets {
  const width = window.innerWidth
  const panel = Math.min(420, 0.31 * width)
  const card = Math.min(440, 0.33 * width)
  return {
    left: 28 + panel + 28,
    right: cardOpen ? card + 56 : 28,
    top: 72,
    bottom: 118,
  }
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => {
        list.removeEventListener('change', onChange)
      }
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/**
 * The app's theme: the `dark` class on the root element. The theme switch keeps its state to
 * itself, so the page watches the class (design 17.3).
 */
function useTheme(): Theme {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange)
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      return () => {
        observer.disconnect()
      }
    },
    () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light'),
    () => 'light',
  )
}
