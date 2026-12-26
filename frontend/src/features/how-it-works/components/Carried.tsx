// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { exampleTokens, exampleTurn, type ExampleTurn } from '../facts'
import type { Colour, StepId } from '../tour.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import { toolName } from '@/shared/lib/toolNames.ts'
import { cn } from '@/shared/lib/utils.ts'
import { TECHNICAL, UI } from '../words.ts'
import { FactsTable, Folded, Message, Moves, New, Pairs, Text } from './blocks.tsx'
import { Chips } from './Chips.tsx'
import { classCell, moveCell, positionCells } from './judgedCells.tsx'
import { cost, JUDGED } from './judgement.ts'
import { nth } from '@/shared/lib/nth.ts'
import { illegalTries, submittedCall, unreadableRequests } from './record.ts'

// Longer than a file should be: it is one switch over every step, so that the compiler checks that
// none is missing, and the parts that only this switch draws.

/**
 * What the point carries at a step (design 4.1, 6.1 to 6.7), built from the blocks of design 6.1.
 * Every real text comes from the facts, never from the words. `animate` lets a step that builds up
 * over time do so (step 6.0); otherwise the step is in its final state. With `reducedMotion` no
 * pulse runs either.
 */
export function Carried({
  step,
  animate,
  written,
  reducedMotion,
}: Readonly<{
  step: StepId
  animate: boolean
  /** Step 3.3: how many tokens of the answer the scene has written; `null` for all of them. */
  written: number | null
  reducedMotion: boolean
}>): ReactElement {
  const { position, setup, model, calls, toolCalls, move, refused, referee } = exampleTurn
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
                      {name} <span className="text-muted-foreground">{toolName(name)}</span>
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
            role={UI.carries.sized(UI.carries.system, formatNumber(counts.systemMessage))}
            colour="blue"
          >
            <Pairs
              rows={[
                [UI.carries.parts.instructions, formatNumber(counts.instructions)],
                [UI.carries.parts.asking, formatNumber(counts.asking)],
                [UI.carries.parts.tools, formatNumber(counts.tools)],
              ]}
            />
          </Message>
          <Message
            role={UI.carries.sized(UI.carries.user, formatNumber(counts.turnMessage))}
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
            <Chips
              tokens={firstAnswer.slice(0, written ?? firstAnswer.length)}
              colour="orange"
              inline
            />
            <span
              aria-hidden="true"
              className={cn('inline-block h-4 w-0.5 bg-data-by', !reducedMotion && 'animate-pulse')}
            />
          </div>
        </Message>
      )
    case 'model-request':
      return (
        <Message role={UI.carries.model} colour="orange">
          <div className="flex flex-wrap items-center gap-1">
            <Chips tokens={firstAnswer} colour="orange" inline />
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
      return <ToolRequest call={0} isNamed />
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
          <Conversation call={1} showsTotal />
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
          <Conversation call={2} showsTotal />
          <Message role={UI.carries.model} colour="orange" isNew>
            <Text>{model.answers[2]}</Text>
          </Message>
        </>
      )
    case 'rules-arrive': {
      const { name } = submittedCall()
      return (
        <New colour="orange">
          <Pairs
            rows={[
              [
                UI.carries.toolName,
                <>
                  {name}
                  <span className="text-muted-foreground"> {toolName(name)}</span>
                </>,
              ],
              [UI.carries.move, move.san],
            ]}
          />
        </New>
      )
    }
    case 'rules-legal':
      return (
        <>
          <Message role={UI.carries.tool} colour="orange" isNew>
            <Text>{move.result}</Text>
          </Message>
          <Muted>{UI.carries.notSent}</Muted>
        </>
      )
    case 'rules-refused':
      return (
        <>
          <Muted>{UI.carries.example}</Muted>
          <Pairs
            rows={[
              [UI.carries.toolName, submittedCall().name],
              [UI.carries.move, refused.move],
            ]}
          />
          <Message role={UI.carries.tool} colour="orange">
            <Text>{refused.result}</Text>
          </Message>
        </>
      )
    case 'rules-moves':
      return (
        <>
          <Moves moves={[...position.movesSoFar, move.san]} newFrom={position.movesSoFar.length} />
          <Message role={UI.carries.fen} colour="orange">
            <Text>{move.fenAfter}</Text>
          </Message>
        </>
      )
    case 'rules-recorded':
      return (
        <New colour="orange">
          <Pairs
            rows={[
              [UI.carries.move, `${String(position.moveNumber)}. ${move.san} (${move.uci})`],
              [UI.carries.record.modelCalls, String(calls.length)],
              [UI.carries.record.toolCalls, toolCalls.map(({ name }) => name).join(', ')],
              [UI.carries.record.illegalTries, String(illegalTries())],
              [UI.carries.record.unreadable, String(unreadableRequests())],
            ]}
          />
        </New>
      )
    case 'referee-asleep':
      return <GameEnd animate={animate} />
    case 'referee-positions':
      return (
        <FactsTable
          head={[TECHNICAL.columns.move, TECHNICAL.columns.evaluation, TECHNICAL.columns.best]}
          rows={JUDGED.map(positionCells)}
        />
      )
    case 'referee-costs':
      return (
        <FactsTable
          head={[TECHNICAL.columns.move, TECHNICAL.columns.cost, TECHNICAL.columns.class]}
          rows={JUDGED.map((judged) => [
            moveCell(judged),
            cost(judged.judgement.loss),
            classCell(judged),
          ])}
        />
      )
    case 'referee-accuracy':
      return (
        <>
          <New colour="green">
            <Pairs
              rows={[
                [UI.carries.white, referee.white.accuracy.toFixed(1)],
                [UI.carries.black, referee.black.accuracy.toFixed(1)],
              ]}
            />
          </New>
          <Muted>{UI.carries.judged}</Muted>
        </>
      )
  }
}

/** A muted line beside the real texts. */
function Muted({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <p className="text-xs text-muted-foreground">{children}</p>
}

/** How long each move of the end of the game takes to appear (design 6.7, step 6.0). */
const REVEAL_MS = 700

/**
 * The end of the game, from the example's move on (design 6.7, step 6.0). With `animate` the moves
 * after it appear one after another, then the result; otherwise all are there at once (design 11.4).
 */
function GameEnd({ animate }: Readonly<{ animate: boolean }>): ReactElement {
  const { game, move, position } = exampleTurn
  const from = game.moves.findIndex(({ uci }) => uci === move.uci)
  const sans = game.moves.slice(from).map(({ san }) => san)
  // The moves shown, and then the result as one more.
  const [shown, setShown] = useState(animate ? 1 : sans.length + 1)
  // Reduced motion switched on during the build-up: the rest is there at once, and stays.
  if (!animate && shown <= sans.length) setShown(sans.length + 1)
  useEffect(() => {
    if (shown > sans.length) return
    const timer = setTimeout(() => {
      setShown((count) => count + 1)
    }, REVEAL_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [shown, sans.length])
  return (
    <>
      <Moves moves={sans.slice(0, shown)} from={position.moveNumber} />
      {shown > sans.length && <p className="font-mono text-[12.5px]">{UI.carries.result}</p>}
    </>
  )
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

/**
 * A request as KingsTurn read it: the tool, with its plain name when `isNamed`, and the
 * arguments.
 */
function ToolRequest({ call, isNamed = false }: Readonly<{ call: number; isNamed?: boolean }>) {
  const { name, arguments: args } = nth(exampleTurn.toolCalls, call)
  return (
    <Pairs
      rows={[
        [
          UI.carries.toolName,
          <>
            {name}
            {isNamed && <span className="text-muted-foreground"> {toolName(name)}</span>}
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

/**
 * Who wrote a message of a model call, by its role: the colour says who (design 6). The first
 * user message is the turn message; every later one brings a tool's answer.
 */
function speaker(
  role: ExampleTurn['calls'][number]['messages'][number]['role'],
  index: number,
): { role: string; colour: Colour } {
  switch (role) {
    case 'system':
      return { role: UI.carries.system, colour: 'blue' }
    case 'assistant':
      return { role: UI.carries.model, colour: 'orange' }
    case 'user':
      return { role: index === 1 ? UI.carries.user : UI.carries.tool, colour: 'blue' }
  }
}

/**
 * The messages a model call sends, folded, each with its tokens (design 6.5). Those from `newFrom`
 * on are the ones the step added; `showsTotal` adds what they come to.
 */
function Conversation({
  call,
  newFrom,
  showsTotal = false,
}: Readonly<{ call: number; newFrom?: number; showsTotal?: boolean }>): ReactElement {
  const { messages } = nth(exampleTurn.calls, call)
  const sizes = nth(exampleTokens.counts.calls, call)
  return (
    <div className="flex flex-col gap-1.5">
      <ol aria-label={UI.carries.messages(messages.length)} className="flex flex-col gap-1.5">
        {messages.map((message, index) => {
          const { role, colour } = speaker(message.role, index)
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
      {showsTotal && (
        <p className="text-right font-mono text-xs text-muted-foreground">
          {UI.carries.total(formatNumber(sizes.total))}
        </p>
      )}
    </div>
  )
}
