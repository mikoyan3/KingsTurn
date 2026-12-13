import type { ModelCall, ToolCall } from './api/game.ts'
import { stringArgument } from './replay.ts'

/**
 * How an Agent decided, in plain words (product design §11, #210): the Model's words first, then
 * one step per tool call, each with what the Tool answered ("Tested Nd5: the opponent has 27
 * replies"). The raw calls stay in the Turn trace behind "Technical details".
 *
 * A step is read from the Tool's own result text (backend `application/turn_tools.py`). That text
 * is part of the Tool set version, so it does not change under a stored Game; a result in a shape
 * this file does not know still gets its step, without the answer. A Tool it does not know at all
 * is shown by its real name, with the first line of its answer.
 */

/** "Reasoning": what a reasoning Model returned by itself. "Explanation": the reply text of an
 * Agent whose Harness version asks for one (#222, research design §24). "Message": any other reply
 * text. */
export type WordsLabel = 'Reasoning' | 'Explanation' | 'Message'

export interface Words {
  readonly label: WordsLabel
  readonly text: string
}

/**
 * The Turn's words, Reasoning before the reply text, each joined over its model calls; none is
 * empty. The reply text is an Explanation when `asksForExplanation` (the Agent's Harness version
 * asks for one), else a Message.
 */
export function turnWords(
  turn: { readonly model_calls: readonly ModelCall[] },
  asksForExplanation = false,
): Words[] {
  const joined = (texts: (string | null)[]) =>
    texts.filter((text): text is string => text !== null).join('\n\n')
  const reasoning = joined(turn.model_calls.map((call) => call.reasoning_text))
  const message = joined(turn.model_calls.map((call) => call.reply_text))
  return [
    ...(reasoning ? [{ label: 'Reasoning' as const, text: reasoning }] : []),
    ...(message
      ? [{ label: asksForExplanation ? 'Explanation' : 'Message', text: message } as const]
      : []),
  ]
}

/** One tool call as a plain-language step that includes the Tool's answer. */
export function stepText(call: ToolCall): string {
  switch (call.validity) {
    case 'malformed':
      return `Made a broken call to ${call.name}: ${withoutPrefix(call.result, 'Malformed tool call: ')}`
    case 'skipped':
      return `Asked for ${call.name} after its Move; it was not run`
    case 'illegal_move':
      return illegalAttempt(call)
    case 'valid':
      return validStep(call)
  }
}

function illegalAttempt(call: ToolCall): string {
  const move = stringArgument(call.arguments, 'move') ?? 'a move'
  return rejection(`Tried ${move}`, withoutPrefix(call.result, 'Illegal move: '))
}

/**
 * `subject` with why its move was rejected (backend `domain/chess_rules.py`), retold for the reader:
 * the reason speaks to the Model ("your knight", "Add the origin file…"), the step about it.
 */
function rejection(subject: string, reason: string): string {
  const told = reason
    .replace(/\byou have\b/g, 'it has')
    .replace(/\byour\b/g, 'its')
    .replace(/ Add the origin file or rank \(e\.g\. [^)]*\)\./, '')
  const because = /^\S+ is not a legal move: (.+)$/.exec(told)?.[1]
  if (because) return `${subject}, but ${because}`
  if (/^\S+ is not a legal move in this position\.?$/.test(told)) {
    return `${subject}, which is not a legal move here.`
  }
  return `${subject}: ${told}`
}

function validStep(call: ToolCall): string {
  const describe = STEP_BY_TOOL[call.name]
  if (describe) return describe(call.result, call)
  const firstLine = call.result.split('\n', 1)[0]?.trim()
  return firstLine ? `Used ${call.name}: ${firstLine}` : `Used ${call.name}`
}

/** A valid call's step, from the Tool's result text and the call's arguments. */
type DescribeStep = (result: string, call: ToolCall) => string

/** The step of every Tool the Tool server offers (backend `application/ports/tools.py`). */
const STEP_BY_TOOL: Partial<Record<string, DescribeStep>> = {
  submit_move: (result, call) => {
    const san =
      /^Move accepted: (.+?)\.?$/.exec(result)?.[1] ?? stringArgument(call.arguments, 'move')
    return san ? `Played ${san}` : 'Played its Move'
  },
  get_board: (result) => {
    const toMove = /^(White|Black) to move\./m.exec(result)?.[1]
    return answered('Looked at the board', toMove && `${toMove} to move`)
  },
  get_legal_moves: (result, call) => {
    const square = stringArgument(call.arguments, 'square')
    if (result.startsWith('Not a square'))
      return `Asked for the moves from ${square ?? 'nowhere'}, not a square`
    const subject = square ? `Listed the moves from ${square}` : 'Listed the legal moves'
    if (result.startsWith('No legal moves')) return `${subject}: there are none`
    const moves = count(result)
    return answered(subject, moves === undefined ? null : `${String(moves)} of them`)
  },
  get_move_history: (result) => {
    if (result.startsWith('No moves')) return 'Read the moves so far: none yet'
    const moves = result.split(/\s+/).filter((token) => token && !/^\d+\.+$/.test(token))
    return `Read the moves so far: ${plural(moves.length, 'move')}`
  },
  get_game_state: (result) => {
    const check = /^In check: (yes|no)$/m.exec(result)?.[1]
    const material = /^Material \(.*?\): (.+)$/m.exec(result)?.[1]
    // Only when the Game is over in the position: "Status: checkmate. White wins."
    const ending = /^Status: (.+)\.$/m.exec(result)?.[1]?.replace('. ', ', ')
    const facts = [
      check && (check === 'yes' ? 'in check' : 'not in check'),
      material && `material ${material}`,
      ending,
    ].filter(Boolean)
    return answered('Checked the game', facts.join(', '))
  },
  try_move: (result, call) => {
    const tested = `Tested ${/^After (.+):$/m.exec(result)?.[1] ?? stringArgument(call.arguments, 'move') ?? 'a move'}`
    if (result.startsWith('Not a legal move: ')) {
      return rejection(tested, withoutPrefix(result, 'Not a legal move: '))
    }
    if (/^Status: checkmate\./m.test(result)) return `${tested}: checkmate`
    const draw = /^Status: (.+)\. The game is drawn\.$/m.exec(result)?.[1]
    if (draw) return `${tested}: a draw by ${draw}`
    const replies = /legal replies \((\d+)\)/.exec(result)?.[1]
    if (replies === undefined) return tested
    const check = /^Status: .*, in check\.$/m.test(result) ? 'check, ' : ''
    return `${tested}: ${check}the opponent has ${plural(Number(replies), 'reply', 'replies')}`
  },
  get_square_info: (result) => {
    const [heading = '', first = '', second = ''] = result.split('\n')
    const square = /^(\w+): (.+)$/.exec(heading)
    if (!square) return 'Looked at a square'
    const [, name = '', content = ''] = square
    const looked = `Looked at ${name} (${content})`
    if (content === 'empty') {
      return `${looked}: White controls it ${plural(pieceCount(first), 'time')}, Black ${plural(pieceCount(second), 'time')}`
    }
    return `${looked}: attacked by ${String(pieceCount(first))}, defended by ${String(pieceCount(second))}`
  },
  write_note: (result) => {
    const cut = /cut to its first (\d+) of/.exec(result)?.[1]
    if (cut) return `Wrote a Note for its next Turn, cut to ${cut} characters`
    const length = /^Note saved \((\d+) characters\)/.exec(result)?.[1]
    return answered('Wrote a Note for its next Turn', length && `(${length} characters)`, ' ')
  },
  lookup_opening: (result) => {
    if (result.startsWith('Not in the opening book')) {
      return 'Looked up the opening: not in the book'
    }
    const name = /^In the opening book: (.+?)\.$/m.exec(result)?.[1] ?? 'in the book, not named'
    const moves = /^Book moves: none/m.test(result) ? 'no book moves' : count(result)
    return answered(
      'Looked up the opening',
      [name, typeof moves === 'number' ? plural(moves, 'book move') : moves]
        .filter(Boolean)
        .join(', '),
    )
  },
}

/** `subject: answer`, or the subject alone when there is no answer to give. */
function answered(subject: string, answer: string | null | undefined, separator = ': '): string {
  return answer ? `${subject}${separator}${answer}` : subject
}

/** The `(n)` count a Tool writes before its list (`Legal moves (20): …`). */
function count(result: string): number | undefined {
  const found = /\((\d+)\):/.exec(result)?.[1]
  return found === undefined ? undefined : Number(found)
}

/** How many pieces a `… (n): piece square, …` or `…: none` line names. */
function pieceCount(line: string): number {
  return count(line) ?? 0
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${String(n)} ${n === 1 ? one : many}`
}

function withoutPrefix(text: string, prefix: string): string {
  return text.startsWith(prefix) ? text.slice(prefix.length) : text
}
