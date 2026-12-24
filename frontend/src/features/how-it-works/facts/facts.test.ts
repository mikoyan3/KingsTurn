// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The generated facts have exactly the shapes of design 16.2 and 16.3 (#292), so the casts in
// index.ts are true: the schemas below check the files, and `tsc` checks that what a schema lets
// through fits the type in types.ts. The values themselves are checked by the backend's test of the
// generator (backend/tests/test_example_turn.py) and by the CI check that the files are current.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { exampleTokens, exampleTurn, type ExampleTokens, type ExampleTurn } from '.'

const evaluation = z.union([
  z.strictObject({ centipawns: z.number().int() }),
  z.strictObject({ mate: z.number().int() }),
])
const object = z.record(z.string(), z.unknown())
const side = z.strictObject({ accuracy: z.number(), averageCentipawnLoss: z.number() })

const turnSchema: z.ZodType<ExampleTurn> = z.strictObject({
  position: z.strictObject({
    movesSoFar: z.array(z.string()),
    fen: z.string(),
    ply: z.number().int(),
    moveNumber: z.number().int(),
    sideToMove: z.string(),
    opponentLastMove: z.string(),
    template: z.string(),
    turnMessage: z.string(),
  }),
  setup: z.strictObject({
    protocol: z.string(),
    tools: z.array(
      z.strictObject({ name: z.string(), description: z.string(), parameters: object }),
    ),
    instructions: z.string(),
    asking: z.string(),
    toolsText: z.string(),
    systemMessage: z.string(),
    stop: z.string(),
    temperature: z.null(),
    limits: z.strictObject({
      modelCalls: z.number().int(),
      outputTokens: z.number().int(),
      illegalTries: z.number().int(),
      malformedCalls: z.number().int(),
    }),
  }),
  model: z.strictObject({
    name: z.string(),
    deployment: z.string(),
    answers: z.tuple([z.string(), z.string(), z.string()]),
  }),
  calls: z.array(
    z.strictObject({
      messages: z.array(
        z.strictObject({ role: z.enum(['system', 'user', 'assistant']), content: z.string() }),
      ),
    }),
  ),
  toolCalls: z.array(
    z.strictObject({
      modelCall: z.number().int(),
      name: z.string(),
      arguments: object,
      result: z.string(),
      valid: z.boolean(),
    }),
  ),
  broken: z.strictObject({ answer: z.string(), result: z.string() }),
  unknownTool: z.strictObject({ name: z.string(), result: z.string() }),
  move: z.strictObject({
    san: z.string(),
    uci: z.string(),
    notationMismatch: z.boolean(),
    result: z.string(),
    fenAfter: z.string(),
  }),
  tried: z.strictObject({ legalReplies: z.number().int(), inCheck: z.boolean() }),
  refused: z.strictObject({
    fen: z.string(),
    move: z.string(),
    result: z.string(),
    kind: z.string(),
    legalMoves: z.array(z.string()),
  }),
  game: z.strictObject({
    moves: z.array(
      z.strictObject({ san: z.string(), uci: z.string(), side: z.string(), fenBefore: z.string() }),
    ),
    finalFen: z.string(),
    ending: z.string(),
    winner: z.string(),
  }),
  referee: z.strictObject({
    engine: z.string(),
    settings: z.strictObject({
      nodes: z.number().int(),
      hashMb: z.number().int(),
      threads: z.number().int(),
      lines: z.number().int(),
    }),
    classLimits: z.strictObject({
      inaccuracy: z.number(),
      mistake: z.number(),
      blunder: z.number(),
    }),
    moves: z.array(
      z.strictObject({
        best: z.string(),
        bestEvaluation: evaluation,
        second: z.string().nullable(),
        secondEvaluation: evaluation.nullable(),
        class: z.string(),
        chancesBefore: z.number(),
        chancesAfter: z.number(),
        loss: z.number(),
        centipawnLoss: z.number().int(),
        accuracy: z.number(),
      }),
    ),
    white: side,
    black: side,
  }),
})

const tokenTexts = z.array(z.string())
const tokensSchema: z.ZodType<ExampleTokens> = z.strictObject({
  tokenizer: z.literal('o200k_base'),
  turnMessage: tokenTexts,
  answers: z.tuple([tokenTexts, tokenTexts, tokenTexts]),
  counts: z.strictObject({
    instructions: z.number().int(),
    asking: z.number().int(),
    tools: z.number().int(),
    systemMessage: z.number().int(),
    turnMessage: z.number().int(),
    calls: z.array(
      z.strictObject({ messages: z.array(z.number().int()), total: z.number().int() }),
    ),
  }),
})

describe('the How it works facts', () => {
  it('have the shape of the example turn', () => {
    expect(() => turnSchema.parse(exampleTurn)).not.toThrow()
  })

  it('have the shape of its tokens', () => {
    expect(() => tokensSchema.parse(exampleTokens)).not.toThrow()
  })

  it('split the texts into tokens without losing a character', () => {
    expect(exampleTokens.turnMessage.join('')).toBe(exampleTurn.position.turnMessage)
    expect(exampleTokens.answers.map((tokens) => tokens.join(''))).toEqual(
      exampleTurn.model.answers,
    )
  })

  it('count one number per message of each model call', () => {
    expect(exampleTokens.counts.calls.map((call) => call.messages.length)).toEqual(
      exampleTurn.calls.map((call) => call.messages.length),
    )
  })
})
