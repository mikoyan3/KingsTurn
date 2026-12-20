import type { ReactElement, ReactNode } from 'react'
import { exampleTokens, exampleTurn } from '../facts'
import type { Colour, StepId } from '../tour.ts'
import { TOOL_WORDS, UI } from '../words.ts'
import { Folded, Message, Moves, New, Pairs, Text } from './blocks.tsx'
import { Chips } from './Chips.tsx'

const grouped = new Intl.NumberFormat('en')

/**
 * What the point carries at a step (design 4.1, 6.1 to 6.5), built from the blocks of design 6.1.
 * Every real text comes from the facts, never from the words.
 */
export function Carried({ step }: Readonly<{ step: StepId }>): ReactElement {
  const { position, setup, model, calls, toolCalls } = exampleTurn
  const { counts } = exampleTokens
  const [firstAnswer] = exampleTokens.answers
  switch (step) {
    case 'position-start':
      return <Moves moves={position.movesSoFar} />
    case 'position-board':
      return (
        <>
          <Moves moves={position.movesSoFar} />
          <New colour="blue">
            <p className="text-xs text-muted-foreground">{UI.carries.toMove}</p>
          </New>
        </>
      )
    case 'position-fen':
      return (
        <Message role={UI.carries.fen} colour="blue" isNew>
          <Text>{position.fen}</Text>
        </Message>
      )
    case 'position-message':
      return (
        <Message role={UI.carries.user} colour="blue" isNew>
          <Text>
            <FilledTemplate />
          </Text>
        </Message>
      )
    case 'setup-arrive':
      return (
        <Message role={UI.carries.user} colour="blue">
          <Text>{position.turnMessage}</Text>
        </Message>
      )
    case 'setup-instructions':
      return (
        <>
          <Message role={UI.carries.system} colour="blue" isNew>
            <Text>{setup.instructions}</Text>
          </Message>
          <FoldedTurnMessage />
        </>
      )
    case 'setup-asking':
      return (
        <>
          <Message role={UI.carries.system} colour="blue">
            <div className="flex flex-col gap-2">
              <FoldedPart part="instructions" />
              <New colour="blue">
                <Text>{setup.asking}</Text>
              </New>
            </div>
          </Message>
          <FoldedTurnMessage />
        </>
      )
    case 'setup-tools':
      return (
        <>
          <Message role={UI.carries.system} colour="blue">
            <div className="flex flex-col gap-2">
              <FoldedPart part="instructions" />
              <FoldedPart part="asking" />
              <New colour="blue">
                <ul>
                  {setup.tools.map(({ name }) => (
                    <li key={name}>
                      {name} <span className="text-muted-foreground">{TOOL_WORDS[name]}</span>
                    </li>
                  ))}
                </ul>
              </New>
            </div>
          </Message>
          <FoldedTurnMessage />
        </>
      )
    case 'setup-prompt':
      return (
        <>
          <Message
            role={UI.carries.sized(UI.carries.system, grouped.format(counts.systemMessage))}
            colour="blue"
          >
            <Pairs
              rows={[
                [UI.carries.parts.instructions, grouped.format(counts.instructions)],
                [UI.carries.parts.asking, grouped.format(counts.asking)],
                [UI.carries.parts.tools, grouped.format(counts.tools)],
              ]}
            />
          </Message>
          <Message
            role={UI.carries.sized(UI.carries.user, grouped.format(counts.turnMessage))}
            colour="blue"
          >
            <Text>{position.turnMessage}</Text>
          </Message>
        </>
      )
    case 'model-arrive':
      return (
        <>
          <Message role={UI.carries.system} colour="blue">
            <Text>{setup.instructions}</Text>
            <p className="mt-1 text-muted-foreground italic">{UI.carries.systemRest}</p>
          </Message>
          <Message role={UI.carries.user} colour="blue">
            <Text>{position.turnMessage}</Text>
          </Message>
        </>
      )
    case 'model-tokens':
      return (
        <>
          <p className="text-xs text-muted-foreground">{UI.carries.tokensBefore}</p>
          <New colour="blue">
            <Chips tokens={exampleTokens.turnMessage} colour="blue" />
          </New>
        </>
      )
    case 'model-weights':
      // The same as step 3.1, dimmed. Nothing is added, so nothing is marked new (design 6.4).
      return (
        <>
          <p className="text-xs text-muted-foreground">{UI.carries.tokensBefore}</p>
          <Chips tokens={exampleTokens.turnMessage} colour="blue" dim />
        </>
      )
    case 'model-writing':
      return (
        <Message role={UI.carries.model} colour="orange" isNew>
          <div className="flex flex-wrap items-center gap-1">
            <Chips tokens={firstAnswer} colour="orange" />
            <span
              aria-hidden="true"
              className="inline-block h-4 w-0.5 animate-pulse bg-data-by motion-reduce:animate-none"
            />
          </div>
        </Message>
      )
    case 'model-request':
      return (
        <Message role={UI.carries.model} colour="orange">
          <div className="flex flex-wrap items-center gap-1">
            <Chips tokens={firstAnswer} colour="orange" />
            <New colour="orange" inline>
              <span className="rounded-md border border-dashed border-chip-by-edge px-1.5 py-0.5 font-mono text-xs">
                {setup.stop}
              </span>
            </New>
            <span className="text-xs text-muted-foreground">{UI.carries.stopped}</span>
          </div>
        </Message>
      )
    case 'tools-arrive':
      return (
        <Message role={UI.carries.model} colour="orange">
          <Text>{model.answers[0]}</Text>
        </Message>
      )
    case 'tools-readable':
      return (
        <New colour="orange">
          <ToolRequest call={0} />
        </New>
      )
    case 'tools-which':
      return <ToolRequest call={0} named />
    case 'tools-facts':
      return (
        <Message role={UI.carries.tool} colour="blue" isNew>
          <Text>{nth(toolCalls, 0).result}</Text>
        </Message>
      )
    case 'tools-answer':
      return (
        <>
          <Conversation call={1} newFrom={nth(calls, 0).messages.length} />
          <Message role={UI.carries.tool} colour="blue">
            <Text>{nth(nth(calls, 1).messages, 3).content}</Text>
          </Message>
        </>
      )
    case 'tools-again':
      return (
        <>
          <Conversation call={1} total />
          <Message role={UI.carries.model} colour="orange" isNew>
            <Text>{model.answers[1]}</Text>
          </Message>
        </>
      )
    case 'tools-try':
      return (
        <Message role={UI.carries.tool} colour="blue" isNew>
          <Text>{nth(toolCalls, 1).result}</Text>
        </Message>
      )
    case 'tools-decision':
      return (
        <>
          <Conversation call={2} total />
          <Message role={UI.carries.model} colour="orange" isNew>
            <Text>{model.answers[2]}</Text>
          </Message>
        </>
      )
  }
}

/** Item `index` of a list from the facts, which the facts' checks guarantee is there. */
function nth<T>(list: readonly T[], index: number): T {
  const item = list[index]
  if (item === undefined) throw new RangeError(`The facts have no item ${String(index)}`)
  return item
}

/** The turn message as the template made it: the four filled blanks in bold (design 6.2). */
function FilledTemplate(): ReactElement {
  const { position } = exampleTurn
  const values: Readonly<Record<string, string>> = {
    fen: position.fen,
    side_to_move: position.sideToMove,
    move_number: String(position.moveNumber),
    opponent_last_move: position.opponentLastMove,
  }
  const parts: ReactNode[] = position.template.split(/(\{\w+\})/).map((part, index) => {
    const blank = /^\{(\w+)\}$/.exec(part)?.[1]
    const value = blank === undefined ? undefined : values[blank]
    // The template never changes order, so a part's place is its key.
    return value === undefined ? part : <strong key={index}>{value}</strong>
  })
  return <>{parts}</>
}

/** The turn message, folded, with its tokens (design 6.3). */
function FoldedTurnMessage(): ReactElement {
  return (
    <Folded
      role={UI.carries.user}
      text={exampleTurn.position.turnMessage}
      tokens={UI.carries.tokens(exampleTokens.counts.turnMessage)}
      colour="blue"
    />
  )
}

/** One part of the system message, folded, with its tokens (design 6.3). */
function FoldedPart({ part }: Readonly<{ part: 'instructions' | 'asking' }>): ReactElement {
  return (
    <Folded
      role={UI.carries.parts[part]}
      text={exampleTurn.setup[part]}
      tokens={UI.carries.tokens(exampleTokens.counts[part])}
      colour="blue"
    />
  )
}

/** A request as KingsTurn read it: the tool, with its plain name when `named`, and the arguments. */
function ToolRequest({ call, named = false }: Readonly<{ call: number; named?: boolean }>) {
  const { name, arguments: args } = nth(exampleTurn.toolCalls, call)
  return (
    <Pairs
      rows={[
        [
          UI.carries.toolName,
          <>
            {name}
            {named && <span className="text-muted-foreground"> {TOOL_WORDS[name]}</span>}
          </>,
        ],
        [
          UI.carries.arguments,
          Object.keys(args).length === 0 ? UI.carries.none : JSON.stringify(args),
        ],
      ]}
    />
  )
}

/** Who wrote each message of a model call, by its place: the colour says who (design 6). */
function speaker(index: number): { role: string; colour: Colour } {
  if (index === 0) return { role: UI.carries.system, colour: 'blue' }
  if (index === 1) return { role: UI.carries.user, colour: 'blue' }
  return index % 2 === 0
    ? { role: UI.carries.model, colour: 'orange' }
    : { role: UI.carries.tool, colour: 'blue' }
}

/**
 * The messages a model call sends, folded, each with its tokens (design 6.5). Those from `newFrom`
 * on are the ones the step added; `total` adds what they come to.
 */
function Conversation({
  call,
  newFrom,
  total = false,
}: Readonly<{ call: number; newFrom?: number; total?: boolean }>): ReactElement {
  const { messages } = nth(exampleTurn.calls, call)
  const sizes = nth(exampleTokens.counts.calls, call)
  return (
    <div className="flex flex-col gap-1.5">
      <ol aria-label={UI.carries.messages(messages.length)} className="flex flex-col gap-1.5">
        {messages.map((message, index) => {
          const { role, colour } = speaker(index)
          return (
            <Folded
              as="li"
              // A conversation only grows: a message's place is its key.
              key={index}
              role={role}
              text={message.content}
              tokens={UI.carries.tokens(nth(sizes.messages, index))}
              colour={colour}
              isNew={newFrom !== undefined && index >= newFrom}
            />
          )
        })}
      </ol>
      {total && (
        <p className="text-right font-mono text-xs text-muted-foreground">
          {UI.carries.total(grouped.format(sizes.total))}
        </p>
      )}
    </div>
  )
}
