import { describe, expect, it } from 'vitest'
import type { GameResponse, TurnResponse } from '@/shared/api/contract.ts'
import { nth } from '@/shared/lib/nth.ts'
import { zGame, type Game, type Turn } from './api/game.ts'
import {
  AFTER_E4,
  AFTER_E5,
  AFTER_NF3,
  START_FEN,
  recordedGame,
  recordedTurn,
} from '@/test/fixtures/game.ts'
import { moveLabel, movePrefix, movesByNumber, replayGame } from './replay.ts'

/** `json` (what the API sends) as the viewer reads it, parsed by its schema for the Game. */
function viewed(json: GameResponse): Game {
  return zGame.parse(json)
}

/** One Turn of the recorded Game, as the viewer reads it. */
function viewedTurn(json: TurnResponse): Turn {
  return nth(viewed({ ...recordedGame, turns: [json] }).turns, 0)
}

describe('replayGame', () => {
  it('gives the position after each Turn, and the unchanged position after a Turn with no move', () => {
    const moves = replayGame(viewed(recordedGame))

    expect(moves.map((move) => move.fen)).toEqual([AFTER_E4, AFTER_E5, AFTER_NF3, AFTER_NF3])
  })
  it('marks the squares of the move each Turn played, and none when it played none', () => {
    const moves = replayGame(viewed(recordedGame))

    expect(moves.map((move) => move.lastMove)).toEqual([
      { from: 'e2', to: 'e4' },
      { from: 'e7', to: 'e5' },
      { from: 'g1', to: 'f3' },
      null,
    ])
  })
  it('draws a ghost arrow for each Illegal move attempt it can place on the board', () => {
    const moves = replayGame(viewed(recordedGame))

    expect(moves.map((move) => move.ghostArrows)).toEqual([
      [{ from: 'e1', to: 'e3' }], // SAN `Ke3`
      [{ from: 'e7', to: 'e4' }], // UCI `e7e4`
      [],
      [{ from: 'd8', to: 'f2' }], // SAN `Qxf2`; the unreadable `zz` has no arrow
    ])
  })
  /** A one-Turn Game for White from the start position whose only tool call is `rawArguments`. */
  function attemptFromStart(rawArguments: string): GameResponse {
    const first = recordedTurn(0)
    const illegal = first.tool_calls.find((call) => call.validity === 'illegal_move')
    if (!illegal) throw new Error('The first recorded Turn has an Illegal move attempt')
    const call = { ...illegal, arguments: rawArguments }
    return { ...recordedGame, turns: [{ ...first, fen_before: START_FEN, tool_calls: [call] }] }
  }

  it.each([
    ['O-O', { from: 'e1', to: 'g1' }],
    ['O-O-O', { from: 'e1', to: 'c1' }],
    ['exd3', { from: 'e2', to: 'd3' }],
    ['e5', { from: 'e2', to: 'e5' }],
    ['Ngd2', { from: 'g1', to: 'd2' }],
    ['Nd2+', null], // both knights could mean it: no arrow
    ['Kxe8#', { from: 'e1', to: 'e8' }],
    ['e2e5', { from: 'e2', to: 'e5' }],
    ['b1d3q', { from: 'b1', to: 'd3' }],
  ])('places the attempt %s', (move, arrow) => {
    const [replayed] = replayGame(viewed(attemptFromStart(JSON.stringify({ move }))))

    expect(replayed?.ghostArrows).toEqual(arrow ? [arrow] : [])
  })

  it.each(['not json', '{"square": "e4"}', '{"move": 42}'])(
    'draws no arrow for arguments it cannot read: %s',
    (rawArguments) => {
      const [replayed] = replayGame(viewed(attemptFromStart(rawArguments)))

      expect(replayed?.ghostArrows).toEqual([])
    },
  )

  /** A one-Turn Game for White from `fen` that plays `uci`. */
  function moveFrom(fen: string, uci: string): GameResponse {
    return { ...recordedGame, turns: [{ ...recordedTurn(0), fen_before: fen, move_uci: uci }] }
  }

  it.each([
    ['takes nothing', START_FEN, 'e2e4', null],
    [
      'takes on its square',
      'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      'e4d5',
      { piece: 'bP', square: 'd5' },
    ],
    [
      'takes en passant, beside its square',
      'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
      'e5f6',
      { piece: 'bP', square: 'f5' },
    ],
  ])('names the piece a move %s', (_case, fen, uci, captured) => {
    const [replayed] = replayGame(viewed(moveFrom(fen, uci)))

    expect(replayed?.captured).toEqual(captured)
  })

  it('keeps the position before a Turn whose move chess.js refuses, instead of failing', () => {
    // Castling as king-takes-rook (Chess960 style) from the start position.
    const odd = { ...recordedTurn(0), move_uci: 'e1h1', move_san: 'O-O' }

    const [replayed] = replayGame(viewed({ ...recordedGame, turns: [odd] }))

    expect(replayed?.fen).toBe(START_FEN)
    expect(replayed?.lastMove).toEqual({ from: 'e1', to: 'h1' })
  })
})

describe('moveLabel', () => {
  // A Move always has its SAN (the API sends both notations); one without breaks the contract.
  it.each([
    [{ move_san: 'e4' }, '1. e4'],
    [
      {
        move_san: null,
        move_uci: null,
        outcome: 'forfeit' as const,
        forfeit_reason: 'illegal_move_limit',
      },
      '1. Forfeit',
    ],
    [{ move_san: null, move_uci: null, outcome: 'aborted' as const }, '1. Aborted'],
  ])('labels %o as %s', (fields, label) => {
    expect(moveLabel(viewedTurn({ ...recordedTurn(0), ...fields }))).toBe(label)
  })
})

describe('movesByNumber', () => {
  it('pairs White’s and Black’s Move of each move number, keeping each Move’s index', () => {
    const rows = movesByNumber(replayGame(viewed(recordedGame)))

    expect(
      rows.map(({ number, moves }) => [
        number,
        moves.map(({ move, index }) => [move.turn.ply, index]),
      ]),
    ).toEqual([
      [
        1,
        [
          [1, 0],
          [2, 1],
        ],
      ],
      [
        2,
        [
          [3, 2],
          [4, 3],
        ],
      ],
    ])
  })
})

describe('movePrefix', () => {
  it('numbers White’s Move with a full stop and Black’s with an ellipsis', () => {
    const [white, black] = recordedGame.turns.map((turn) => viewedTurn(turn))

    expect([white, black].map((turn) => turn && movePrefix(turn))).toEqual(['1.', '1…'])
  })
})
