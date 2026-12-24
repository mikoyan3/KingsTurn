import type { Turn } from './api/game.ts'

/**
 * Paced playback of a Game's stored Turns (product design §11, #209). The viewer, not the Agents,
 * sets the pace: the worker, the Agent loop and polling are unchanged, so latency data stays clean.
 *
 * Each Turn goes through phases, as in the prototype:
 *
 * ```
 * thinking → step (one per tool call) → reason → move → next Turn's thinking
 * ```
 *
 * `reason` is skipped while a Turn has no text to show. After `move` the Turn is `complete`; a
 * paused, stepped or chosen Turn is shown `complete` straight away, without its phases.
 */
export type Phase =
  | { readonly kind: 'thinking' }
  /** `shown` tool calls of the Turn are on screen (1…n); the last of them is the current step. */
  | { readonly kind: 'step'; readonly shown: number }
  | { readonly kind: 'reason' }
  /** The Move is being drawn: ghost, arrow and pulse. The Turn counts as complete. */
  | { readonly kind: 'move' }
  | { readonly kind: 'complete' }

export type Speed = 1 | 2 | 4

export interface Playback {
  /** The index of the Turn in focus; −1 is the start position, before any Turn. */
  readonly turn: number
  readonly phase: Phase
  readonly playing: boolean
  readonly speed: Speed
}

/**
 * How long each phase lasts at 1×, in milliseconds. A Turn is at least `thinking` + `move`
 * (2.35 s), so even a Turn without a tool call takes over 2 seconds at normal speed. An Illegal
 * move attempt stays longer than a valid step, so its red arrow can be read.
 */
export const PHASE_MS = {
  thinking: 850,
  step: 450,
  illegalStep: 1200,
  reason: 1200,
  move: 1500,
} as const

/** How the viewer opens a Game: at its newest Turn, playing on if the Game is still live. */
export function openPlayback(knownTurns: number, live: boolean): Playback {
  return { turn: knownTurns - 1, phase: COMPLETE, playing: live, speed: 1 }
}

const COMPLETE: Phase = { kind: 'complete' }
const THINKING: Phase = { kind: 'thinking' }

/** Whether the Turn in focus is shown with its Move (or its closing statement) on the board. */
export function isTurnComplete(playback: Playback): boolean {
  return playback.phase.kind === 'move' || playback.phase.kind === 'complete'
}

/** The Turn the playback is playing, which it has not shown complete yet. */
export function turnBeingPlayed(playback: Playback, turns: readonly Turn[]): Turn | undefined {
  return isTurnComplete(playback) ? undefined : turns[playback.turn]
}

/**
 * The colour about to think while a playing replay draws a Move: that of the next stored Turn.
 * `null` while paused, in any other phase, or after the last stored Turn. The glows lean toward it
 * (#263), so they do not fall back to rest for the length of every Move.
 */
export function nextThinker(playback: Playback, turns: readonly Turn[]): string | null {
  if (!playback.playing || playback.phase.kind !== 'move') return null
  return turns[playback.turn + 1]?.color ?? null
}

/** How many stored Turns the viewer has not shown complete yet. */
export function turnsBehind(playback: Playback, knownTurns: number): number {
  return knownTurns - 1 - lastShownTurn(playback)
}

/**
 * The index of the last Turn shown complete: the one in focus, or the one before while it is being
 * played (−1: none yet).
 */
export function lastShownTurn(playback: Playback): number {
  return isTurnComplete(playback) ? playback.turn : playback.turn - 1
}

/**
 * How long the current phase lasts at the playback's speed, or `null` when nothing is due: paused,
 * or caught up with the stored Turns. A complete Turn with a stored Turn after it moves on at once.
 */
export function phaseDuration(playback: Playback, turns: readonly Turn[]): number | null {
  if (!playback.playing) return null
  const { phase } = playback
  const atSpeed = (ms: number) => ms / playback.speed
  switch (phase.kind) {
    case 'thinking':
      return atSpeed(PHASE_MS.thinking)
    case 'step': {
      const call = turns[playback.turn]?.tool_calls[phase.shown - 1]
      return atSpeed(call?.validity === 'illegal_move' ? PHASE_MS.illegalStep : PHASE_MS.step)
    }
    case 'reason':
      return atSpeed(PHASE_MS.reason)
    case 'move':
      return atSpeed(PHASE_MS.move)
    case 'complete':
      return playback.turn + 1 < turns.length ? 0 : null
  }
}

/**
 * The next phase once the current one has run its time. `hasReason` says whether a Turn has text
 * to show in the `reason` phase.
 */
export function advance(
  playback: Playback,
  turns: readonly Turn[],
  hasReason: (turn: Turn) => boolean,
): Playback {
  const { phase } = playback
  const turn = turns[playback.turn]
  const afterSteps = (): Phase => (turn && hasReason(turn) ? { kind: 'reason' } : { kind: 'move' })
  switch (phase.kind) {
    case 'thinking':
      return {
        ...playback,
        phase: turn && turn.tool_calls.length > 0 ? { kind: 'step', shown: 1 } : afterSteps(),
      }
    case 'step':
      return {
        ...playback,
        phase:
          turn && phase.shown < turn.tool_calls.length
            ? { kind: 'step', shown: phase.shown + 1 }
            : afterSteps(),
      }
    case 'reason':
      return { ...playback, phase: { kind: 'move' } }
    case 'move':
    case 'complete':
      return playback.turn + 1 < turns.length
        ? { ...playback, turn: playback.turn + 1, phase: THINKING }
        : { ...playback, phase: COMPLETE }
  }
}

/** Pauses, showing the Turn in focus complete. */
export function pause(playback: Playback): Playback {
  return { ...playback, playing: false, phase: COMPLETE }
}

/**
 * Plays on from the Turn in focus. At the end of a Game that can no longer change, it starts again
 * from the start position, so a finished Game is replayed with the same controls.
 */
export function play(playback: Playback, knownTurns: number, live: boolean): Playback {
  const atEnd = playback.turn >= knownTurns - 1 && isTurnComplete(playback)
  return atEnd && !live
    ? { ...playback, turn: -1, phase: COMPLETE, playing: true }
    : { ...playback, playing: true }
}

/** Pauses on Turn `index`, shown complete. */
export function choose(playback: Playback, index: number): Playback {
  return { ...playback, turn: index, phase: COMPLETE, playing: false }
}

/**
 * Pauses on the Turn `by` before (−1) or after (+1) the last one shown complete, within the stored
 * Turns. While a Turn is being played, the one before it is the last shown complete.
 */
export function stepBy(playback: Playback, by: number, knownTurns: number): Playback {
  if (knownTurns === 0) return pause(playback)
  const target = lastShownTurn(playback) + by
  return choose(playback, Math.min(Math.max(target, 0), knownTurns - 1))
}

/** Shows the newest stored Turn and plays on from there. */
export function jumpToLive(playback: Playback, knownTurns: number): Playback {
  return { ...playback, turn: knownTurns - 1, phase: COMPLETE, playing: true }
}

/** 1× → 2× → 4× → 1×. */
const NEXT_SPEED: Readonly<Record<Speed, Speed>> = { 1: 2, 2: 4, 4: 1 }

export function nextSpeed(speed: Speed): Speed {
  return NEXT_SPEED[speed]
}
