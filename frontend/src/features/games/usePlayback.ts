import { useEffect, useEffectEvent, useState } from 'react'
import type { Turn } from './api/game.ts'
import { turnWords } from './steps.ts'
import {
  advance,
  choose,
  isTurnComplete,
  jumpToLive,
  nextSpeed,
  openPlayback,
  pause,
  phaseDuration,
  play,
  stepBy,
  turnsBehind,
  type Playback,
} from './playback.ts'

/** The Game viewer's paced playback (#209) and the ways to steer it. */
export interface PlaybackController {
  readonly playback: Playback
  /** Stored Turns not shown complete yet; 0 once caught up. */
  readonly behind: number
  readonly togglePlay: () => void
  /** Pauses on Turn `index`, shown complete. */
  readonly choose: (index: number) => void
  /** Pauses on the Turn played at `ply`. */
  readonly choosePly: (ply: number) => void
  /** Pauses one Turn back (−1) or on (+1). */
  readonly step: (by: -1 | 1) => void
  readonly jumpToLive: () => void
  readonly cycleSpeed: () => void
}

/** Whether a Turn has text for the `reason` phase: any words of its Model (#210). */
const hasReason = (turn: Turn): boolean => turnWords(turn).length > 0

/**
 * Plays `turns` one at a time on a timer, pacing only the viewer: polling and the Game are not
 * touched. A live Game opens at its newest Turn and plays on as Turns arrive; a finished one opens
 * at its end, paused. With `arrowKeys`, ← / → step from anywhere on the screen, except while
 * typing in a field. One hook, though long: the timer and every control change the one state.
 */
export function usePlayback(
  turns: readonly Turn[],
  live: boolean,
  { arrowKeys = true }: Readonly<{ arrowKeys?: boolean }> = {},
): PlaybackController {
  const [state, setState] = useState(() => openPlayback(turns.length, live))
  // A Game that can no longer change stops at its end; Play then replays it from the start.
  const settle = (current: Playback): Playback => {
    const stopped = !live && current.turn >= turns.length - 1 && isTurnComplete(current)
    return stopped && current.playing ? { ...current, playing: false } : current
  }
  const playback = settle(state)
  const due = phaseDuration(playback, turns)
  /** Applies `change` to the latest state, so quick clicks build on each other. */
  const update = (change: (current: Playback) => Playback) => {
    setState((current) => change(settle(current)))
  }

  // The phase runs its time once; a poll that brings new Turns does not restart it.
  const onDue = useEffectEvent(() => {
    setState((current) => advance(current, turns, hasReason))
  })
  useEffect(() => {
    if (due === null) return
    const timer = setTimeout(onDue, due)
    return () => {
      clearTimeout(timer)
    }
  }, [state, due])

  const controls: PlaybackController = {
    playback,
    behind: turnsBehind(playback, turns.length),
    togglePlay: () => {
      update((current) => (current.playing ? pause(current) : play(current, turns.length, live)))
    },
    choose: (index) => {
      update((current) => choose(current, index))
    },
    choosePly: (ply) => {
      const index = turns.findIndex((turn) => turn.ply === ply)
      if (index >= 0) update((current) => choose(current, index))
    },
    step: (by) => {
      update((current) => stepBy(current, by, turns.length))
    },
    jumpToLive: () => {
      update((current) => jumpToLive(current, turns.length))
    },
    cycleSpeed: () => {
      update((current) => ({ ...current, speed: nextSpeed(current.speed) }))
    },
  }

  useArrowKeySteps(arrowKeys, turns.length, controls.step)

  return controls
}

/** While `enabled`, ← / → anywhere on the screen step through the stored Turns. */
function useArrowKeySteps(
  enabled: boolean,
  knownTurns: number,
  step: PlaybackController['step'],
): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || isTextField(event.target)) return
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (by === 0 || knownTurns === 0) return
    event.preventDefault()
    step(by)
  })
  useEffect(() => {
    if (!enabled) return
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [enabled])
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}
