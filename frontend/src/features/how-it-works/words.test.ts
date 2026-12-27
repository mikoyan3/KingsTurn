// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The "How it works" page's words against its facts (design 16.4 and 16.5, #293).
import { describe, expect, it } from 'vitest'
import { nth } from '@/shared/lib/nth.ts'
import { exampleTokens, exampleTurn, type ExampleTokens, type ExampleTurn } from './facts'
import { CARDS, SCENE_WORDS, STEP_WORDS, TECHNICAL, UI } from './words.ts'

// Design 16.4: every number typed in the words is compared with the facts. When the facts change,
// the failure names the text to edit and what it should say.
describe('the words agree with the facts', () => {
  it.each(checks(exampleTurn, exampleTokens))('%s', (where, text, says) => {
    for (const fact of says) {
      expect(text, `Edit ${where}: it should say "${fact}"`).toContain(fact)
    }
  })

  // Design 16.5: the owner may raise the limit of illegal tries. The facts then change by
  // themselves, and the comparison names every text that says the limit.
  it('names the texts that say the limit of illegal tries when the limit changes', () => {
    const raised = structuredClone(exampleTurn)
    raised.setup.limits.illegalTries = 5

    expect(disagreements(raised, exampleTokens)).toEqual([
      'words.ts STEP_WORDS["rules-refused"].caption',
      'words.ts SCENE_WORDS.plates.refused.foot',
      'words.ts CARDS.refused.how',
    ])
  })
})

/** The texts that do not say what the facts hold: where each one is. */
function disagreements(turn: ExampleTurn, tokens: ExampleTokens): string[] {
  return checks(turn, tokens)
    .filter(([, text, says]) => says.some((fact) => !text.includes(fact)))
    .map(([where]) => where)
}

/**
 * Every text of the words that types a number, with what it should say according to these facts:
 * where it is, the text, and the phrases it must contain. It is long because it is one table with a
 * row per text.
 */
function checks(turn: ExampleTurn, tokens: ExampleTokens): [string, string, string[]][] {
  const grouped = new Intl.NumberFormat('en')
  const NUMBER_WORDS = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
  ]
  const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh']
  const capital = (word: string) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`
  const { counts } = tokens
  const { position, setup, calls, toolCalls, tried } = turn
  const tools = setup.tools.length
  const looking = setup.tools.filter(({ name }) => name !== 'submit_move').length
  const blanks = position.template.match(/\{\w+\}/g)?.length ?? 0
  const enPassant = nth(position.fen.split(' '), 3)
  const sentences = setup.instructions.split(/(?<=\.)\s+/).length
  /** The number of legal moves a tool's answer lists. */
  const listed = (result: string) => Number(/\((\d+)\)/.exec(result)?.[1])
  const legal = listed(nth(toolCalls, 0).result)
  const tested = nth(toolCalls, 1)
  const testedMove = String(Object.values(tested.arguments)[0])
  const decided = nth(toolCalls, 2)
  const { move, refused, game, referee } = turn
  /** The index of the example's move in the game. */
  const ply = game.moves.findIndex(({ uci }) => uci === move.uci)
  /** The class the referee gave to the move written `san`, as its word. */
  const classOf = (san: string) =>
    nth(
      referee.moves,
      game.moves.findIndex((played) => played.san === san),
    ).class
  const lastMove = Math.ceil(game.moves.length / 2)
  // Five tokens of the FEN in a row, as the tokenizer cut them.
  const fenStart = tokens.turnMessage.indexOf(' rn')
  const fenPieces = tokens.turnMessage
    .slice(fenStart, fenStart + 5)
    .map((token) => token.trim())
    .join(' · ')
  const [, toMove, , , , refusedMove] = refused.fen.split(' ')
  const refusedSide = toMove === 'b' ? 'Black' : 'White'
  const millions = (count: number) => (count === 1_000_000 ? 'one million' : grouped.format(count))
  const limits = [
    referee.classLimits.inaccuracy,
    referee.classLimits.mistake,
    referee.classLimits.blunder,
  ].map((limit) => `from ${limit.toFixed(2)}`)

  return [
    [
      'words.ts STEP_WORDS["position-start"].caption',
      STEP_WORDS['position-start'].caption,
      [`${nth(ORDINALS, position.moveNumber)} move`, `${position.sideToMove}’s`],
    ],
    [
      'words.ts UI.carries.toMove',
      UI.carries.toMove,
      [`${position.sideToMove} to move, move ${String(position.moveNumber)}`],
    ],
    [
      'words.ts STEP_WORDS["position-fen"].changed',
      STEP_WORDS['position-fen'].changed,
      [`${String(position.fen.length)} characters`],
    ],
    [
      'words.ts SCENE_WORDS.plates.board.toMove',
      SCENE_WORDS.plates.board.toMove,
      [`${position.sideToMove} to move`],
    ],
    [
      'words.ts SCENE_WORDS.plates.fen.fields',
      SCENE_WORDS.plates.fen.fields.join('; '),
      [
        `${position.sideToMove} to move`,
        enPassant === '-' ? 'no en passant' : `en passant on ${enPassant}`,
      ],
    ],
    [
      'words.ts SCENE_WORDS.plates.message.note',
      SCENE_WORDS.plates.message.note,
      [`${nth(NUMBER_WORDS, blanks)} blanks`],
    ],
    [
      'words.ts SCENE_WORDS.plates.toolsOffered.note',
      SCENE_WORDS.plates.toolsOffered.note,
      [`${nth(NUMBER_WORDS, tools)} in this AI setup`],
    ],
    [
      'words.ts SCENE_WORDS.plates.prompt.note',
      SCENE_WORDS.plates.prompt.note,
      [`${nth(NUMBER_WORDS, nth(calls, 0).messages.length)} messages`],
    ],
    [
      'words.ts SCENE_WORDS.plates.prompt.parts.tools',
      SCENE_WORDS.plates.prompt.parts.tools,
      [`${capital(nth(NUMBER_WORDS, tools))} tools`],
    ],
    [
      'words.ts SCENE_WORDS.plates.prompt.sum',
      SCENE_WORDS.plates.prompt.sum,
      [`${grouped.format(nth(counts.calls, 0).total)} tokens`],
    ],
    [
      'words.ts SCENE_WORDS.plates.readable.foot',
      SCENE_WORDS.plates.readable.foot,
      [`The ${nth(ORDINALS, setup.limits.malformedCalls)} time in one turn loses the game`],
    ],
    [
      'words.ts SCENE_WORDS.plates.which.note',
      SCENE_WORDS.plates.which.note,
      [`one of the ${nth(NUMBER_WORDS, tools)} on offer`],
    ],
    ['words.ts CARDS.fen.why', CARDS.fen.why, [`${String(position.fen.length)} characters`]],
    [
      'words.ts STEP_WORDS["position-message"].caption',
      STEP_WORDS['position-message'].caption,
      [`${nth(NUMBER_WORDS, blanks)} blanks`],
    ],
    [
      'words.ts STEP_WORDS["position-message"].changed',
      STEP_WORDS['position-message'].changed,
      [`${capital(nth(NUMBER_WORDS, blanks))} blanks`],
    ],
    [
      'words.ts STEP_WORDS["setup-instructions"].changed',
      STEP_WORDS['setup-instructions'].changed,
      [`${nth(NUMBER_WORDS, sentences)} sentences`],
    ],
    [
      'words.ts STEP_WORDS["setup-tools"].caption',
      STEP_WORDS['setup-tools'].caption,
      [`offers ${nth(NUMBER_WORDS, tools)}:`, `${nth(NUMBER_WORDS, looking)} to look and to test`],
    ],
    [
      'words.ts STEP_WORDS["setup-tools"].changed',
      STEP_WORDS['setup-tools'].changed,
      [`${capital(nth(NUMBER_WORDS, tools))} tools`],
    ],
    [
      'words.ts UI.carries.parts.tools',
      UI.carries.parts.tools,
      [`${capital(nth(NUMBER_WORDS, tools))} tools`],
    ],
    [
      'words.ts STEP_WORDS["setup-prompt"].changed',
      STEP_WORDS['setup-prompt'].changed,
      [
        `${capital(nth(NUMBER_WORDS, nth(calls, 0).messages.length))} messages`,
        `${grouped.format(nth(counts.calls, 0).total)} tokens`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-readable"].changed',
      STEP_WORDS['tools-readable'].changed,
      [`${nth(toolCalls, 0).name}, with no arguments`],
    ],
    [
      'words.ts STEP_WORDS["tools-facts"].changed',
      STEP_WORDS['tools-facts'].changed,
      [`the ${String(legal)} legal moves`],
    ],
    [
      'words.ts STEP_WORDS["tools-answer"].changed',
      STEP_WORDS['tools-answer'].changed,
      [
        `from ${String(nth(calls, 0).messages.length)} messages to ${String(nth(calls, 1).messages.length)}`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-again"].caption',
      STEP_WORDS['tools-again'].caption,
      [`the ${String(legal)} moves`, `to test one move, ${testedMove}.`],
    ],
    [
      'words.ts STEP_WORDS["tools-again"].changed',
      STEP_WORDS['tools-again'].changed,
      [
        `${String(nth(calls, 1).messages.length)} messages, ${grouped.format(nth(counts.calls, 1).total)} tokens`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-try"].caption',
      STEP_WORDS['tools-try'].caption,
      [
        `${tested.name} plays ${testedMove}`,
        tried.inCheck ? 'Black is in check' : 'Black is not in check',
        `${String(tried.legalReplies)} legal replies`,
        `${String(listed(tested.result))} legal replies`,
      ],
    ],
    [
      'words.ts STEP_WORDS["tools-try"].changed',
      STEP_WORDS['tools-try'].changed,
      [`after ${testedMove}.`],
    ],
    [
      'words.ts STEP_WORDS["tools-decision"].caption',
      STEP_WORDS['tools-decision'].caption,
      [`${decided.name} with ${String(Object.values(decided.arguments)[0])}`],
    ],
    [
      'words.ts STEP_WORDS["tools-decision"].changed',
      STEP_WORDS['tools-decision'].changed,
      [
        `${String(nth(calls, 2).messages.length)} messages, ${grouped.format(nth(counts.calls, 2).total)} tokens`,
      ],
    ],
    [
      'words.ts CARDS.readable.how',
      CARDS.readable.how,
      [`the ${nth(ORDINALS, setup.limits.malformedCalls)} one in a turn loses the game`],
    ],
    [
      'words.ts TECHNICAL.readable.limit',
      TECHNICAL.readable.limit,
      [`${capital(nth(NUMBER_WORDS, setup.limits.malformedCalls))} unreadable requests`],
    ],
    [
      'words.ts CARDS.loop.how',
      CARDS.loop.how,
      [`at most ${String(setup.limits.modelCalls)} model calls`],
    ],
    [
      'words.ts STEP_WORDS["model-tokens"].changed',
      STEP_WORDS['model-tokens'].changed,
      [
        `now ${grouped.format(nth(counts.calls, 0).total)} tokens`,
        `${grouped.format(counts.systemMessage)} for the instructions and tools`,
        `${grouped.format(counts.turnMessage)} for the turn message`,
      ],
    ],
    [
      'words.ts STEP_WORDS["model-writing"].changed',
      STEP_WORDS['model-writing'].changed,
      [`${String(tokens.answers[0].length)} tokens`],
    ],
    [
      'words.ts STEP_WORDS["model-request"].caption',
      STEP_WORDS['model-request'].caption,
      [`asks for a tool: ${nth(turn.toolCalls, 0).name}.`, `stops at ${turn.setup.stop}`],
    ],
    [
      'words.ts STEP_WORDS["model-tokens"].caption',
      STEP_WORDS['model-tokens'].caption,
      [fenPieces],
    ],
    [
      'words.ts UI.carries.systemRest',
      UI.carries.systemRest,
      [
        `the ${nth(NUMBER_WORDS, turn.setup.tools.length)} tools on offer`,
        `${grouped.format(counts.systemMessage)} tokens in all`,
      ],
    ],
    [
      'words.ts UI.carries.tokensBefore',
      UI.carries.tokensBefore,
      [`+ ${grouped.format(counts.systemMessage)} tokens`],
    ],
    [
      'words.ts STEP_WORDS["rules-arrive"].caption',
      STEP_WORDS['rules-arrive'].caption,
      [`${move.san} is ${nth(NUMBER_WORDS, move.san.length)} characters`],
    ],
    [
      'words.ts STEP_WORDS["rules-legal"].caption',
      STEP_WORDS['rules-legal'].caption,
      [`takes on ${move.uci.slice(2, 4)}`, `${position.sideToMove}’s ${String(legal)} legal moves`],
    ],
    [
      'words.ts STEP_WORDS["rules-legal"].changed',
      STEP_WORDS['rules-legal'].changed,
      [`from ${move.uci.slice(0, 2)} to ${move.uci.slice(2, 4)}`],
    ],
    [
      'words.ts SCENE_WORDS.plates.legal.checks',
      SCENE_WORDS.plates.legal.checks.join('; '),
      [
        `takes on ${move.uci.slice(2, 4)}`,
        `one of ${position.sideToMove}’s ${String(legal)} legal moves`,
        move.notationMismatch ? 'is wrong' : 'the capture sign is right',
      ],
    ],
    ['words.ts CARDS.legal.what', CARDS.legal.what, [`${move.san} or ${move.uci}`]],
    [
      'words.ts STEP_WORDS["rules-refused"].caption',
      STEP_WORDS['rules-refused'].caption,
      [`The ${nth(ORDINALS, setup.limits.illegalTries)} illegal try in one turn`],
    ],
    [
      'words.ts SCENE_WORDS.plates.refused.foot',
      SCENE_WORDS.plates.refused.foot,
      [`The ${nth(ORDINALS, setup.limits.illegalTries)} one loses the game`],
    ],
    [
      'words.ts CARDS.refused.how',
      CARDS.refused.how,
      [`${nth(NUMBER_WORDS, setup.limits.illegalTries)} in this one`],
    ],
    [
      'words.ts SCENE_WORDS.plates.refused.note',
      SCENE_WORDS.plates.refused.note,
      [`${refusedSide}’s ${String(refusedMove)}th move`],
    ],
    [
      'words.ts SCENE_WORDS.plates.positions.note',
      SCENE_WORDS.plates.positions.note,
      [referee.engine, `${millions(referee.settings.nodes)} positions each`],
    ],
    [
      'words.ts SCENE_WORDS.plates.positions.mate',
      SCENE_WORDS.plates.positions.mate,
      [`${game.winner} ${game.ending === 'checkmate' ? 'mates' : 'wins'}`],
    ],
    [
      'words.ts SCENE_WORDS.plates.refused.tries',
      SCENE_WORDS.plates.refused.tries,
      [`${refusedSide} tries`],
    ],
    [
      'words.ts SCENE_WORDS.plates.moves.status',
      SCENE_WORDS.plates.moves.status,
      [`${move.fenAfter.split(' ')[1] === 'b' ? 'Black' : 'White'} to move`],
    ],
    [
      'words.ts UI.carries.example',
      UI.carries.example,
      [`${refusedSide}’s ${String(refusedMove)}th move`],
    ],
    [
      'words.ts STEP_WORDS["rules-refused"].changed',
      STEP_WORDS['rules-refused'].changed,
      [`${move.san} was legal`, `The example is ${refusedSide}’s`],
    ],
    [
      'words.ts STEP_WORDS["rules-moves"].changed',
      STEP_WORDS['rules-moves'].changed,
      [`It is now ${move.fenAfter.split(' ')[1] === 'b' ? 'Black' : 'White'}’s move`],
    ],
    [
      'words.ts STEP_WORDS["rules-recorded"].changed',
      STEP_WORDS['rules-recorded'].changed,
      [`${String(calls.length)} model calls, ${String(toolCalls.length)} tool calls, 1 move`],
    ],
    [
      'words.ts STEP_WORDS["referee-asleep"].caption',
      STEP_WORDS['referee-asleep'].caption,
      [`by ${game.ending} on move ${String(lastMove)}`],
    ],
    [
      'words.ts STEP_WORDS["referee-asleep"].changed',
      STEP_WORDS['referee-asleep'].changed,
      [`${game.winner} won`],
    ],
    [
      'words.ts UI.carries.result',
      UI.carries.result,
      [`${game.winner === 'White' ? '1-0' : '0-1'}, ${game.ending}`],
    ],
    [
      'words.ts STEP_WORDS["referee-costs"].caption',
      STEP_WORDS['referee-costs'].caption,
      [
        `${move.san} was the ${classOf(move.san)} move`,
        `${nth(game.moves, ply + 1).san} a ${classOf(nth(game.moves, ply + 1).san)}`,
      ],
    ],
    [
      'words.ts UI.carries.judged',
      UI.carries.judged,
      [referee.engine, `${millions(referee.settings.nodes)} positions each`],
    ],
    ['words.ts CARDS.referee.runs', CARDS.referee.runs, [referee.engine]],
    ['words.ts CARDS.positions.runs', CARDS.positions.runs, [referee.engine]],
    [
      'words.ts CARDS.positions.how',
      CARDS.positions.how,
      [`${millions(referee.settings.nodes)} positions`],
    ],
    ['words.ts CARDS.costs.how', CARDS.costs.how, limits],
    ['words.ts TECHNICAL.costs.limits', TECHNICAL.costs.limits, limits],
  ]
}
