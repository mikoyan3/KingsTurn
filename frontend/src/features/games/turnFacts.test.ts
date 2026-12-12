import { describe, expect, it } from 'vitest'
import { zGame } from './api/game.ts'
import { agentColour } from './turnFacts.ts'
import { BLACK, WHITE, recordedGame } from '@/test/fixtures/game.ts'

const gameOf = (white: typeof WHITE, black: typeof WHITE) =>
  zGame.parse({
    ...recordedGame,
    white_agent: { ...white, explanation_sentence_version: null },
    black_agent: { ...black, explanation_sentence_version: null },
  })

describe('agentColour', () => {
  const first = { ...WHITE, model: 'gpt-4.1-mini' }
  const second = { ...BLACK, model: 'gpt-4.1-mini' }

  it('gives the second Agent of the same Model the tint, also after they swap sides', () => {
    expect(agentColour(gameOf(first, second), 'white')).toBe('var(--model-gpt)')
    expect(agentColour(gameOf(first, second), 'black')).toBe('var(--model-gpt-tint)')
    expect(agentColour(gameOf(second, first), 'white')).toBe('var(--model-gpt-tint)')
    expect(agentColour(gameOf(second, first), 'black')).toBe('var(--model-gpt)')
  })

  it('gives Agents of different Models their own colour, without a tint', () => {
    const game = gameOf(first, { ...BLACK, model: 'Llama-3.3-70B-Instruct' })
    expect(agentColour(game, 'black')).toBe('var(--model-llama)')
  })
})
