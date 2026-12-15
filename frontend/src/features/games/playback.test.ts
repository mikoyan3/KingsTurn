import { describe, expect, it } from 'vitest'
import { recordedGame } from '@/test/fixtures/game.ts'
import { zGame } from './api/game.ts'
import { advance, nextThinker, openPlayback, type Phase, type Playback } from './playback.ts'

// The phases are tested through the rendered app (GameViewerPlayback.test.tsx). The rule for the
// `reason` phase, which a Turn reaches only when its Model said something (#210), is also checked
// here on its own.

const turns = zGame.parse(recordedGame).turns

/** The phases Turn `index` goes through from its thinking to its Move. */
function phasesOf(index: number, hasReason: boolean): Phase['kind'][] {
  let playback: Playback = { ...openPlayback(turns.length, true), turn: index - 1 }
  playback = advance(playback, turns, () => hasReason)
  const kinds: Phase['kind'][] = [playback.phase.kind]
  while (playback.phase.kind !== 'move') {
    playback = advance(playback, turns, () => hasReason)
    kinds.push(playback.phase.kind)
  }
  return kinds
}

describe('nextThinker', () => {
  // The glows lean toward the side about to think while a replay draws a Move (#263), so that they
  // do not fall back to rest between every two Turns.
  const drawing = (turn: number, playing = true): Playback => ({
    turn,
    phase: { kind: 'move' },
    playing,
    speed: 1,
  })

  it('is the side of the next Turn while a playing replay draws a Move', () => {
    expect(nextThinker(drawing(0), turns)).toBe(turns[1]?.color)
    expect(nextThinker(drawing(1), turns)).toBe(turns[2]?.color)
  })

  it('is nobody after the last Turn, while paused, or in any other phase', () => {
    expect(nextThinker(drawing(turns.length - 1), turns)).toBeNull()
    expect(nextThinker(drawing(0, false), turns)).toBeNull()
    expect(nextThinker({ ...drawing(0), phase: { kind: 'complete' } }, turns)).toBeNull()
    expect(nextThinker({ ...drawing(0), phase: { kind: 'thinking' } }, turns)).toBeNull()
  })
})

describe('advance', () => {
  it('plays a Turn as thinking, one step per tool call, then its Move', () => {
    expect(phasesOf(0, false)).toEqual(['thinking', 'step', 'step', 'move'])
  })

  it('shows the reason between the steps and the Move when the Turn has text', () => {
    expect(phasesOf(2, true)).toEqual(['thinking', 'step', 'reason', 'move'])
  })
})
