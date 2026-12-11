import { describe, expect, it } from 'vitest'
import { recordedGame } from '@/test/fixtures/game.ts'
import { zGame } from './api/game.ts'
import { advance, openPlayback, type Phase, type Playback } from './playback.ts'

// The phases are tested through the rendered app (GameViewerPlayback.test.tsx). The `reason` phase
// cannot be reached there yet, because no Turn has text to show until the Model's words arrive
// (#210), so its rule is checked here.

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

describe('advance', () => {
  it('plays a Turn as thinking, one step per tool call, then its Move', () => {
    expect(phasesOf(0, false)).toEqual(['thinking', 'step', 'step', 'move'])
  })

  it('shows the reason between the steps and the Move when the Turn has text', () => {
    expect(phasesOf(2, true)).toEqual(['thinking', 'step', 'reason', 'move'])
  })
})
