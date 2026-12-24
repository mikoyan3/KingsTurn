import { SUBMIT_MOVE } from '@/shared/lib/toolNames.ts'
import type { ModelCall, ToolCall } from './api/game.ts'
import { stringArgument } from './replay.ts'

/**
 * How an Agent decided, in plain words (product design §11, #210): the Model's words first, then
 * one step per tool call, each with what the Tool answered ("Tested Nd5: the opponent has 27
 * replies"). The raw calls stay in the Turn trace behind "Technical details". Final mix's timeline
 * (#254) shows a step's two parts on two lines, so a step is described as both.
 *
 * A step is read from the Tool's own result text (backend `application/turn_tools.py`). That text
 * is part of the Tool set version, so it does not change under a stored Game; a result in a shape
 * this file does not know still gets its step, without the answer. A Tool it does not know at all
 * is shown by its real name, with the first line of its answer.
 */

/** "Reasoning": what a reasoning Model returned by itself. "Explanation": the reply text of an
 * Agent whose Harness version asks for one (#222, research design §24). "Message": any other reply
 * text. */
type WordsLabel = 'Reasoning' | 'Explanation' | 'Message'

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
  const joined = (texts: readonly (string | null)[]) =>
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

/** A step in two parts: what the Agent did, and what the Tool answered (`null` when nothing). */
export interface Step {
  /** "Tested Nd5". */
  readonly text: string
  /** "The opponent has 27 replies", as a line of its own: it starts with a capital. */
  readonly answer: string | null
  /** Both in one sentence: "Tested Nd5: the opponent has 27 replies". */
  readonly sentence: string
}

/** One tool call as a plain-language step that includes the Tool's answer. */
export function stepSentence(call: ToolCall): string {
  return describeStep(call).sentence
}

/** Whether `call` played the Turn's Move: an accepted `submit_move`. */
export function isPlayedMove(call: ToolCall): boolean {
  return call.name === SUBMIT_MOVE && call.validity === 'valid'
}

/** The steps before the Move: every tool call but the one that played it, which is the Move. */
export function stepsBeforeMove(calls: readonly ToolCall[]): ToolCall[] {
  return calls.filter((call) => !isPlayedMove(call))
}

/** How a step is marked in the timeline and the strip: an illegal try apart, the Move last. */
export type StepKind = 'step' | 'illegal' | 'move'

/** The mark of a step before the Move. */
export function stepKind(call: ToolCall): Exclude<StepKind, 'move'> {
  return call.validity === 'illegal_move' ? 'illegal' : 'step'
}

/** One tool call as a step, with what the Tool answered apart. */
export function describeStep(call: ToolCall): Step {
  switch (call.validity) {
    case 'malformed':
      return answered(
        `Made a broken call to ${call.name}`,
        withoutPrefix(call.result, 'Malformed tool call: '),
      )
    case 'skipped':
      return answered(`Asked for ${call.name} after its move`, 'it was not run', '; ')
    case 'illegal_move':
      return illegalAttempt(call)
    case 'valid':
      return validStep(call)
  }
}

function illegalAttempt(call: ToolCall): Step {
  const move = stringArgument(call.arguments, 'move') ?? 'a move'
  return rejection(`Tried ${move}`, withoutPrefix(call.result, 'Illegal move: '))
}

/**
 * `subject` with why its move was rejected (backend `domain/chess_rules.py`), retold for the reader:
 * the reason speaks to the Model ("your knight", "Add the origin file…"), the step about it.
 */
function rejection(subject: string, reason: string): Step {
  const told = reason
    .replace(/\byou have\b/g, 'it has')
    .replace(/\byour\b/g, 'its')
    .replace(/ Add the origin file or rank \(e\.g\. [^)]*\)\./, '')
  const because = /^\S+ is not a legal move: (.+)$/.exec(told)?.[1]
  if (because) return answered(subject, because, ', but ')
  if (/^\S+ is not a legal move in this position\.?$/.test(told)) {
    return {
      text: subject,
      answer: 'Not a legal move here.',
      sentence: `${subject}, which is not a legal move here.`,
    }
  }
  return answered(subject, told)
}

function validStep(call: ToolCall): Step {
  const describe = STEP_BY_TOOL[call.name]
  if (describe) return describe(call.result, call)
  const firstLine = call.result.split('\n', 1)[0]?.trim()
  return answered(`Used ${call.name}`, firstLine)
}

/** A valid call's step, from the Tool's result text and the call's arguments. */
type DescribeStep = (result: string, call: ToolCall) => Step

/** The step of every Tool the Tool server offers (backend `domain/tools.py`). */
const STEP_BY_TOOL: Readonly<Partial<Record<string, DescribeStep>>> = {
  submit_move: (result, call) => {
    const san =
      /^Move accepted: (.+?)\.?$/.exec(result)?.[1] ?? stringArgument(call.arguments, 'move')
    return answered(san ? `Played ${san}` : 'Played its move', null)
  },
  get_board: (result) => {
    const toMove = /^(White|Black) to move\./m.exec(result)?.[1]
    return answered('Looked at the board', toMove && `${toMove} to move`)
  },
  get_legal_moves: (result, call) => {
    const square = stringArgument(call.arguments, 'square')
    if (result.startsWith('Not a square'))
      return answered(`Asked for the moves from ${square ?? 'nowhere'}`, 'not a square', ', ')
    const subject = square ? `Listed the moves from ${square}` : 'Listed the legal moves'
    if (result.startsWith('No legal moves')) return answered(subject, 'there are none')
    const moves = count(result)
    return answered(subject, moves === undefined ? null : `${String(moves)} of them`)
  },
  get_move_history: (result) => {
    if (result.startsWith('No moves')) return answered('Read the moves so far', 'none yet')
    const moves = result.split(/\s+/).filter((token) => token && !/^\d+\.+$/.test(token))
    return answered('Read the moves so far', plural(moves.length, 'move'))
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
    if (/^Status: checkmate\./m.test(result)) return answered(tested, 'checkmate')
    const draw = /^Status: (.+)\. The game is drawn\.$/m.exec(result)?.[1]
    if (draw) return answered(tested, `a draw by ${draw}`)
    const replies = /legal replies \((\d+)\)/.exec(result)?.[1]
    if (replies === undefined) return answered(tested, null)
    const check = /^Status: .*, in check\.$/m.test(result) ? 'check, ' : ''
    return answered(
      tested,
      `${check}the opponent has ${plural(Number(replies), 'reply', 'replies')}`,
    )
  },
  get_square_info: (result) => {
    const [heading = '', first = '', second = ''] = result.split('\n')
    const square = /^(\w+): (.+)$/.exec(heading)
    if (!square) return answered('Looked at a square', null)
    const [, name = '', content = ''] = square
    const looked = `Looked at ${name} (${content})`
    if (content === 'empty') {
      return answered(
        looked,
        `White controls it ${plural(pieceCount(first), 'time')}, Black ${plural(pieceCount(second), 'time')}`,
      )
    }
    return answered(
      looked,
      `attacked by ${String(pieceCount(first))}, defended by ${String(pieceCount(second))}`,
    )
  },
  write_note: (result) => {
    const cut = /cut to its first (\d+) of/.exec(result)?.[1]
    if (cut) return answered('Wrote a note for its next turn', `cut to ${cut} characters`, ', ')
    const length = /^Note saved \((\d+) characters\)/.exec(result)?.[1]
    return answered('Wrote a note for its next turn', length && `(${length} characters)`, ' ')
  },
  lookup_opening: (result) => {
    if (result.startsWith('Not in the opening book')) {
      return answered('Looked up the opening', 'not in the book')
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

/** `subject` with `answer`, joined by `separator` in the sentence; the subject alone without one. */
function answered(subject: string, answer: string | null | undefined, separator = ': '): Step {
  if (!answer) return { text: subject, answer: null, sentence: subject }
  return {
    text: subject,
    answer: answer.charAt(0).toUpperCase() + answer.slice(1),
    sentence: `${subject}${separator}${answer}`,
  }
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
