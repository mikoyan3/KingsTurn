import type { ModelCall, ToolCall } from './api/game.ts'
import { submittedMove } from './replay.ts'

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

/** "Reasoning": what a reasoning Model returned by itself. "Message": any other reply text. An
 * "Explanation" a Harness asks for arrives with that Harness setting (spec #207). */
export type WordsLabel = 'Reasoning' | 'Message'

export interface Words {
  readonly label: WordsLabel
  readonly text: string
}

/** The Turn's words, Reasoning before Message, each joined over its model calls; none is empty. */
export function turnWords(turn: { readonly model_calls: readonly ModelCall[] }): Words[] {
  const joined = (texts: (string | null)[]) =>
    texts.filter((text): text is string => text !== null).join('\n\n')
  const reasoning = joined(turn.model_calls.map((call) => call.reasoning_text))
  const message = joined(turn.model_calls.map((call) => call.reply_text))
  return [
    ...(reasoning ? [{ label: 'Reasoning' as const, text: reasoning }] : []),
    ...(message ? [{ label: 'Message' as const, text: message }] : []),
  ]
}

/** One tool call as a plain-language step that includes the Tool's answer. */
export function stepText(call: ToolCall): string {
  switch (call.validity) {
    case 'malformed':
      return `Made a broken call to ${call.name}: ${after(call.result, 'Malformed tool call: ')}`
    case 'skipped':
      return `Asked for ${call.name} after its Move; it was not run`
    case 'illegal_move':
      return illegalAttempt(call)
    case 'valid':
      return validStep(call)
  }
}

function illegalAttempt(call: ToolCall): string {
  const move = argument(call, 'move') ?? 'a move'
  const reason = after(call.result, 'Illegal move: ')
  const because = /^\S+ is not a legal move: (.+)$/.exec(reason)?.[1]
  if (because) return `Tried ${move}, but ${because}`
  if (/^\S+ is not a legal move in this position\.?$/.test(reason)) {
    return `Tried ${move}, which is not a legal move here.`
  }
  return `Tried ${move}: ${reason}`
}

function validStep(call: ToolCall): string {
  const describe = KNOWN[call.name]
  if (describe) return describe(call.result, call)
  const firstLine = call.result.split('\n', 1)[0]?.trim()
  return firstLine ? `Used ${call.name}: ${firstLine}` : `Used ${call.name}`
}

type Describe = (result: string, call: ToolCall) => string

/** The step of every Tool the Tool server offers (backend `application/ports/tools.py`). */
const KNOWN: Partial<Record<string, Describe>> = {
  submit_move: (result, call) => {
    const san = /^Move accepted: (.+?)\.?$/.exec(result)?.[1] ?? argument(call, 'move')
    return san ? `Played ${san}` : 'Played its Move'
  },
  get_board: (result) => {
    const toMove = /^(White|Black) to move\./m.exec(result)?.[1]
    return answered('Looked at the board', toMove && `${toMove} to move`)
  },
  get_legal_moves: (result, call) => {
    const square = argument(call, 'square')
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
    const facts = [
      check && (check === 'yes' ? 'in check' : 'not in check'),
      material && `material ${material}`,
    ].filter(Boolean)
    return answered('Checked the game', facts.join(', '))
  },
  try_move: (result, call) => {
    const tested = `Tested ${/^After (.+):$/m.exec(result)?.[1] ?? argument(call, 'move') ?? 'a move'}`
    if (result.startsWith('Not a legal move')) return `${tested}: not a legal move`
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
      return `${looked}: White controls it ${times(first)}, Black ${times(second)}`
    }
    return `${looked}: attacked by ${pieces(first)}, defended by ${pieces(second)}`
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
function pieces(line: string): number {
  return count(line) ?? 0
}

function times(line: string): string {
  return plural(pieces(line), 'time')
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${String(n)} ${n === 1 ? one : many}`
}

function after(text: string, prefix: string): string {
  return text.startsWith(prefix) ? text.slice(prefix.length) : text
}

/** A string argument of the call, or `null` when the arguments do not have it. */
function argument(call: ToolCall, name: string): string | null {
  if (name === 'move') return submittedMove(call.arguments)
  try {
    const parsed: unknown = JSON.parse(call.arguments)
    if (typeof parsed === 'object' && parsed !== null && name in parsed) {
      const value: unknown = (parsed as Record<string, unknown>)[name]
      return typeof value === 'string' && value.trim() ? value.trim() : null
    }
  } catch {
    // Arguments that are not JSON: the step is told without them.
  }
  return null
}
