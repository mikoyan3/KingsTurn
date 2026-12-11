import { useEffect, useEffectEvent, useState } from 'react'
import type { Turn } from './api/game.ts'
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
export interface PlaybackControls {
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

/**
 * Whether a Turn has text for the `reason` phase. No Turn has yet: the Model's words arrive with
 * #210, which fills this in.
 */
const hasReason = (): boolean => false

/**
 * Plays `turns` one at a time on a timer, pacing only the viewer: polling and the Game are not
 * touched. A live Game opens at its newest Turn and plays on as Turns arrive; a finished one opens
 * at its end, paused. ← / → step from anywhere on the screen, except while typing in a field.
 */
export function usePlayback(turns: readonly Turn[], live: boolean): PlaybackControls {
  const [state, setState] = useState(() => openPlayback(turns.length, live))
  // A Game that can no longer change stops at its end; Play then replays it from the start.
  const stopped = !live && state.turn >= turns.length - 1 && isTurnComplete(state)
  const playback = stopped && state.playing ? { ...state, playing: false } : state
  const due = phaseDuration(playback, turns)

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

  const controls: PlaybackControls = {
    playback,
    behind: turnsBehind(playback, turns.length),
    togglePlay: () => {
      setState(playback.playing ? pause(playback) : play(playback, turns.length, live))
    },
    choose: (index) => {
      setState(choose(playback, index))
    },
    choosePly: (ply) => {
      const index = turns.findIndex((turn) => turn.ply === ply)
      if (index >= 0) setState(choose(playback, index))
    },
    step: (by) => {
      setState(stepBy(playback, by, turns.length))
    },
    jumpToLive: () => {
      setState(jumpToLive(playback, turns.length))
    },
    cycleSpeed: () => {
      setState({ ...playback, speed: nextSpeed(playback.speed) })
    },
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || isTextField(event.target)) return
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (by === 0 || turns.length === 0) return
    event.preventDefault()
    controls.step(by)
  })
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return controls
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}
