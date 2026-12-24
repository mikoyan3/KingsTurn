// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The shapes of the "How it works" page's two generated facts files (design 16.2 and 16.3, #292).
// Both files are written by `npm run generate:facts` from KingsTurn's own code; never edit them by
// hand. A change here goes with a change of the generator, and the reverse.

/** An Evaluation of the Referee, from the side to move's point of view. */
export type Evaluation = { centipawns: number } | { mate: number }

/** The example Turn and its Game (design 16.2): `example-turn.json`. */
export interface ExampleTurn {
  position: {
    movesSoFar: string[]
    fen: string
    ply: number
    moveNumber: number
    sideToMove: string
    opponentLastMove: string
    /** With its four blanks. */
    template: string
    turnMessage: string
  }
  setup: {
    protocol: string
    tools: { name: string; description: string; parameters: object }[]
    /** The stored system prompt. */
    instructions: string
    /** What the text protocol adds. */
    asking: string
    /** From "Available tools:" on. */
    toolsText: string
    /** As sent: the three above. */
    systemMessage: string
    stop: string
    temperature: null
    limits: {
      modelCalls: number
      outputTokens: number
      illegalTries: number
      malformedCalls: number
    }
  }
  model: { name: string; deployment: string; answers: [string, string, string] }
  /** The three requests, as sent. */
  calls: { messages: { role: 'system' | 'user' | 'assistant'; content: string }[] }[]
  toolCalls: {
    modelCall: number
    name: string
    arguments: object
    result: string
    valid: boolean
  }[]
  /** An unreadable request and its answer. */
  broken: { answer: string; result: string }
  /** "best_move" and its answer. */
  unknownTool: { name: string; result: string }
  move: { san: string; uci: string; notationMismatch: boolean; result: string; fenAfter: string }
  /** Of the position after the move. */
  tried: { legalReplies: number; inCheck: boolean }
  refused: { fen: string; move: string; result: string; kind: string; legalMoves: string[] }
  game: {
    moves: { san: string; uci: string; side: string; fenBefore: string }[]
    finalFen: string
    ending: string
    winner: string
  }
  referee: {
    engine: string
    settings: { nodes: number; hashMb: number; threads: number; lines: number }
    /** Read from KingsTurn's move quality code. */
    classLimits: { inaccuracy: number; mistake: number; blunder: number }
    moves: {
      best: string
      /** From the mover's side. */
      bestEvaluation: Evaluation
      /** `null` when there is only one legal move (6... Ke7). */
      second: string | null
      /** `null` together with `second`. */
      secondEvaluation: Evaluation | null
      class: string
      chancesBefore: number
      chancesAfter: number
      loss: number
      centipawnLoss: number
      accuracy: number
    }[]
    white: { accuracy: number; averageCentipawnLoss: number }
    black: { accuracy: number; averageCentipawnLoss: number }
  }
}

/**
 * The example Turn's texts split into GPT-4.1 mini's tokens (`o200k_base`), and the counts
 * (design 16.3): `example-tokens.json`. Counted over the messages' text; the Provider adds a few
 * tokens per message for its chat format, so these are "tokens", not "billed tokens".
 */
export interface ExampleTokens {
  tokenizer: string
  /** The turn message, one text per token. */
  turnMessage: string[]
  /** The Model's three answers, one text per token. */
  answers: [string[], string[], string[]]
  counts: {
    instructions: number
    asking: number
    tools: number
    systemMessage: number
    turnMessage: number
    /** Each model call: the tokens of every message it sends, and all of them together. */
    calls: { messages: number[]; total: number }[]
  }
}
