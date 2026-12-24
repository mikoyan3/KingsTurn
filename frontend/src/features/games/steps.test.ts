import { describe, expect, it } from 'vitest'
import type { ModelCallResponse as ModelCall, ToolCallResponse } from '@/shared/api/contract.ts'
import { recordedTurn, toolCall } from '@/test/fixtures/game.ts'
import { nth } from '@/shared/lib/nth.ts'
import { describeStep, isPlayedMove, stepSentence, turnWords } from './steps.ts'

// The result texts are the Tools' own (backend `application/turn_tools.py`): they are part of the
// Tool set version, so a step can read its answer from them.

function step(name: string, result: string, fields: Partial<ToolCallResponse> = {}): string {
  return stepSentence(toolCall({ sequence: 1, name, result, ...fields }))
}

const move = (text: string) => JSON.stringify({ move: text })

describe('a step in plain words, with what the Tool answered', () => {
  it('names the Move played', () => {
    expect(step('submit_move', 'Move accepted: Nf3.', { arguments: move('g1f3') })).toBe(
      'Played Nf3',
    )
  })

  it.each([
    [
      'Nf6 is not a legal move: your knight on g8 cannot move to f6.',
      'Tried Nf6, but its knight on g8 cannot move to f6.',
    ],
    ['Nf6 is not a legal move in this position.', 'Tried Nf6, which is not a legal move here.'],
    [
      'Nbd2 is ambiguous: more than one piece can make it. Add the origin file or rank (e.g. Nbd2).',
      'Tried Nf6: Nbd2 is ambiguous: more than one piece can make it.',
    ],
  ])('gives the reason in words for an Illegal move attempt: %s', (reason, expected) => {
    expect(
      step('submit_move', `Illegal move: ${reason}`, {
        arguments: move('Nf6'),
        validity: 'illegal_move',
        illegal_move_kind: 'piece_cannot_move_there',
      }),
    ).toBe(expected)
  })

  it('says a call that never reached its Tool was broken, and why', () => {
    expect(
      step('no_such_tool', 'Malformed tool call: there is no tool named no_such_tool.', {
        validity: 'malformed',
      }),
    ).toBe('Made a broken call to no_such_tool: there is no tool named no_such_tool.')
  })

  it('says a call after the Move was not run', () => {
    expect(step('get_board', 'Not run: the Turn had already ended.', { validity: 'skipped' })).toBe(
      'Asked for get_board after its move; it was not run',
    )
  })

  it('looks at the board', () => {
    const board = ['  a b c d e f g h', '8 r n b q k b n r 8', 'Black to move. Uppercase is …']
    expect(step('get_board', board.join('\n'))).toBe('Looked at the board: Black to move')
  })

  it.each([
    ['', 'Legal moves (20): Na3, Nc3, Nf3', 'Listed the legal moves: 20 of them'],
    ['e2', 'Legal moves from e2 (2): e3, e4', 'Listed the moves from e2: 2 of them'],
    ['e1', 'No legal moves from e1.', 'Listed the moves from e1: there are none'],
    [
      'zz',
      'Not a square: zz. Give a square such as e2.',
      'Asked for the moves from zz, not a square',
    ],
  ])('counts the legal moves (square %o)', (square, result, expected) => {
    expect(step('get_legal_moves', result, { arguments: JSON.stringify({ square }) })).toBe(
      expected,
    )
  })

  it.each([
    ['No moves have been played yet.', 'Read the moves so far: none yet'],
    ['1. e4 e5 2. Nf3', 'Read the moves so far: 3 moves'],
  ])('reads the move history: %s', (result, expected) => {
    expect(step('get_move_history', result)).toBe(expected)
  })

  it('checks the game state: check and material', () => {
    const state = [
      'Side to move: White',
      'Move number: 3',
      'In check: yes',
      'Castling rights: White O-O; Black none',
      'En passant square: none',
      'Times this position has occurred: 1',
      'Halfmove clock (50-move rule): 0',
      'Material (P=1, N=3, B=3, R=5, Q=9): White 39, Black 36',
    ]
    expect(step('get_game_state', state.join('\n'))).toBe(
      'Checked the game: in check, material White 39, Black 36',
    )
  })

  it.each([
    [
      [
        'After Nd5:',
        'FEN: x',
        'Status: Black to move, not in check.',
        "Black's legal replies (27): a6",
      ],
      'Tested Nd5: the opponent has 27 replies',
    ],
    [
      [
        'After Qh5+:',
        'FEN: x',
        'Status: Black to move, in check.',
        "Black's legal replies (1): g6",
      ],
      'Tested Qh5+: check, the opponent has 1 reply',
    ],
    [
      ['After Qh4#:', 'FEN: x', 'Status: checkmate. Black wins.', 'White has no legal replies.'],
      'Tested Qh4#: checkmate',
    ],
    [
      [
        'After Qg6:',
        'FEN: x',
        'Status: stalemate. The game is drawn.',
        'Black has no legal replies.',
      ],
      'Tested Qg6: a draw by stalemate',
    ],
  ])('tests a move: %j', (lines, expected) => {
    expect(step('try_move', lines.join('\n'), { arguments: move('Nd5') })).toBe(expected)
  })

  it('tells the reason of an illegal move to the reader, not to the Model', () => {
    expect(
      step('try_move', 'Not a legal move: Nd2 is not a legal move: you have no piece on b1.', {
        arguments: move('Nd2'),
      }),
    ).toBe('Tested Nd2, but it has no piece on b1.')
  })

  it('says when the game would be over in the checked position', () => {
    const state = [
      'In check: yes',
      'Material (P=1): White 9, Black 3',
      'Status: checkmate. White wins.',
    ]
    expect(step('get_game_state', state.join('\n'))).toBe(
      'Checked the game: in check, material White 9, Black 3, checkmate, White wins',
    )
  })

  it('tests an illegal move', () => {
    expect(
      step('try_move', 'Not a legal move: Ke3 is not a legal move in this position.', {
        arguments: move('Ke3'),
      }),
    ).toBe('Tested Ke3, which is not a legal move here.')
  })

  it.each([
    [
      ['e4: White pawn', 'Attacked by Black (2): knight f6, pawn d5', 'Defended by White: none'],
      'Looked at e4 (White pawn): attacked by 2, defended by 0',
    ],
    [
      ['d5: empty', 'Controlled by White (1): pawn e4', 'Controlled by Black: none'],
      'Looked at d5 (empty): White controls it 1 time, Black 0 times',
    ],
  ])('looks at a square: %j', (lines, expected) => {
    expect(step('get_square_info', lines.join('\n'))).toBe(expected)
  })

  it.each([
    [
      'Note saved (34 characters). It will be shown in your next turn message.',
      'Wrote a note for its next turn (34 characters)',
    ],
    [
      'Note saved, but cut to its first 500 of 812 characters. It will be shown in your next turn message.',
      'Wrote a note for its next turn, cut to 500 characters',
    ],
  ])('writes a Note: %s', (result, expected) => {
    expect(step('write_note', result)).toBe(expected)
  })

  it.each([
    ['Not in the opening book.', 'Looked up the opening: not in the book'],
    [
      'In the opening book: B20 Sicilian Defense.\nBook moves (5): Nf3, Nc3, d4, c3, g3',
      'Looked up the opening: B20 Sicilian Defense, 5 book moves',
    ],
    [
      'In the opening book; no opening is named for this position yet.\nBook moves: none, the book ends here.',
      'Looked up the opening: in the book, not named, no book moves',
    ],
  ])('looks up the opening: %s', (result, expected) => {
    expect(step('lookup_opening', result)).toBe(expected)
  })

  it('shows a Tool it does not know by its real name, with the first line of its answer', () => {
    expect(step('list_legal_moves', 'Nf3 Nc3 d4\nmore')).toBe('Used list_legal_moves: Nf3 Nc3 d4')
  })

  it('keeps a known Tool’s step when its answer has a shape it cannot read', () => {
    expect(step('try_move', 'something new', { arguments: move('e4') })).toBe('Tested e4')
  })
})

describe('a step split into what it did and what the Tool answered (#254)', () => {
  const parts = (name: string, result: string, fields: Partial<ToolCallResponse> = {}) => {
    const { text, answer } = describeStep(toolCall({ sequence: 1, name, result, ...fields }))
    return [text, answer]
  }

  it.each<[string, string, string, string | null]>([
    [
      'try_move',
      'After Nd5:\nFEN: x\nBlack legal replies (27): a6',
      'Tested Nd5',
      'The opponent has 27 replies',
    ],
    ['get_board', 'White to move.\nboard', 'Looked at the board', 'White to move'],
    [
      'submit_move',
      'Illegal move: Nf6 is not a legal move: your knight on g8 cannot move to f6.',
      'Tried Nf6',
      'Its knight on g8 cannot move to f6.',
    ],
    [
      'submit_move',
      'Illegal move: Nf6 is not a legal move in this position.',
      'Tried Nf6',
      'Not a legal move here.',
    ],
    ['submit_move', 'Move accepted: Nf3.', 'Played Nf3', null],
  ])('%s: %j', (name, result, text, answer) => {
    const validity = result.startsWith('Illegal') ? 'illegal_move' : 'valid'
    expect(parts(name, result, { arguments: move('Nf6'), validity })).toEqual([text, answer])
  })

  it('knows the accepted Move from the other steps', () => {
    expect(
      isPlayedMove(toolCall({ sequence: 1, name: 'submit_move', result: 'Move accepted: e4.' })),
    ).toBe(true)
    expect(
      isPlayedMove(
        toolCall({
          sequence: 1,
          name: 'submit_move',
          result: 'Illegal move: x',
          validity: 'illegal_move',
        }),
      ),
    ).toBe(false)
    expect(
      isPlayedMove(toolCall({ sequence: 1, name: 'get_board', result: 'White to move.' })),
    ).toBe(false)
  })
})

describe("a Turn's words", () => {
  const withCalls = (...calls: Partial<ModelCall>[]) => ({
    ...recordedTurn(0),
    model_calls: calls.map((fields, index) => ({
      ...nth(recordedTurn(0).model_calls, 0),
      sequence: index + 1,
      reply_text: null,
      reasoning_text: null,
      ...fields,
    })),
  })

  it('labels reasoning a Model returned by itself "Reasoning" and other text "Message"', () => {
    const turn = withCalls(
      { reasoning_text: 'The king is exposed.', reply_text: 'Trying Ke3.' },
      { reasoning_text: 'e4 then.', reply_text: null },
    )

    expect(turnWords(turn)).toEqual([
      { label: 'Reasoning', text: 'The king is exposed.\n\ne4 then.' },
      { label: 'Message', text: 'Trying Ke3.' },
    ])
  })

  it('has none when no model call returned text', () => {
    expect(turnWords(withCalls({}, {}))).toEqual([])
  })
})
