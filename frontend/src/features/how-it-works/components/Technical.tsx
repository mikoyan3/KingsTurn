import type { ReactElement, ReactNode } from 'react'
import { exampleTokens, exampleTurn } from '../facts'
import type { CardId } from '../tour.ts'
import { TECHNICAL, UI } from '../words.ts'
import { Code, FactsTable, Moves, Pairs } from './blocks.tsx'
import { nth } from './nth.ts'
import { Chips } from './Chips.tsx'

const grouped = new Intl.NumberFormat('en')

/** What "Technical details" holds for a card (design 7.3): real texts from the facts. */
export function Technical({ card }: Readonly<{ card: CardId }>): ReactElement {
  const { setup, position, model, toolCalls, calls } = exampleTurn
  switch (card) {
    case 'position':
      return (
        <>
          <Moves moves={position.movesSoFar} />
          <Code text={position.fen} />
          <Code text={position.turnMessage} />
        </>
      )
    case 'board':
      return (
        <>
          <Moves moves={position.movesSoFar} />
          <Code text={position.fen} />
          <p>{TECHNICAL.board.ply(position.ply, position.sideToMove)}</p>
        </>
      )
    case 'fen':
      return (
        <FactsTable
          head={[TECHNICAL.fen.value, TECHNICAL.fen.meaning]}
          rows={position.fen.split(' ').map((value, index) => [
            <code key="value" className="font-mono break-all">
              {value}
            </code>,
            TECHNICAL.fen.fields[index],
          ])}
        />
      )
    case 'message':
      return (
        <>
          <Code text={position.template} />
          <Code text={position.turnMessage} />
        </>
      )
    case 'setup': {
      const { limits } = setup
      return (
        <>
          <Pairs
            rows={[
              [TECHNICAL.setup.protocol, setup.protocol],
              [TECHNICAL.setup.tools, setup.tools.map(({ name }) => name).join(', ')],
              [
                TECHNICAL.setup.modelCalls,
                TECHNICAL.setup.atMost(grouped.format(limits.modelCalls)),
              ],
              [
                TECHNICAL.setup.outputTokens,
                TECHNICAL.setup.atMost(grouped.format(limits.outputTokens)),
              ],
              [TECHNICAL.setup.illegalTries, grouped.format(limits.illegalTries)],
              [TECHNICAL.setup.malformedCalls, grouped.format(limits.malformedCalls)],
              [TECHNICAL.setup.temperature, TECHNICAL.setup.noTemperature],
              [TECHNICAL.setup.stop, setup.stop],
            ]}
          />
          <p>{TECHNICAL.setup.thesis}</p>
        </>
      )
    }
    case 'instructions':
      return <Code text={setup.instructions} />
    case 'asking':
      return <Code text={setup.asking} />
    case 'toolsOffered':
      return <Code text={setup.toolsText} />
    case 'prompt':
      return (
        <>
          <Label>
            {UI.carries.system} ·{' '}
            {TECHNICAL.prompt.characters(grouped.format(setup.systemMessage.length))}
          </Label>
          <Code text={setup.systemMessage} />
          <Label>{UI.carries.user}</Label>
          <Code text={position.turnMessage} />
        </>
      )
    case 'model': {
      // The request as the Foundry adapter sends it, the system message shortened.
      const request = {
        model: model.deployment,
        messages: [
          {
            role: 'system',
            content: TECHNICAL.model.systemShortened(
              grouped.format(setup.systemMessage.length),
              grouped.format(exampleTokens.counts.systemMessage),
            ),
          },
          { role: 'user', content: position.turnMessage },
        ],
        max_completion_tokens: setup.limits.outputTokens,
        stop: [setup.stop],
        seed: TECHNICAL.model.seed,
      }
      return (
        <>
          <Code text={JSON.stringify(request, null, 2)} />
          <p>{TECHNICAL.model.temperature}</p>
        </>
      )
    }
    case 'tokens':
      return (
        <>
          <p>
            {TECHNICAL.tokens.sizes(
              exampleTokens.tokenizer,
              grouped.format(exampleTokens.counts.systemMessage),
              grouped.format(exampleTokens.counts.turnMessage),
            )}
          </p>
          <Chips tokens={exampleTokens.turnMessage} colour="blue" named={false} />
        </>
      )
    case 'weights':
      return <p>{TECHNICAL.weights.general}</p>
    case 'writing':
      return (
        <>
          <Code text={model.answers[0]} />
          <p>{TECHNICAL.writing.note}</p>
        </>
      )
    case 'tools':
      return (
        <FactsTable
          head={[
            TECHNICAL.tools.modelCall,
            TECHNICAL.tools.tool,
            TECHNICAL.tools.arguments,
            TECHNICAL.tools.answer,
          ]}
          rows={toolCalls.map((call) => [
            String(call.modelCall),
            call.name,
            JSON.stringify(call.arguments),
            call.result.split('\n')[0],
          ])}
        />
      )
    case 'readable':
      return (
        <>
          <Label>{TECHNICAL.readable.broken}</Label>
          <Code text={exampleTurn.broken.answer} />
          <Label>{TECHNICAL.readable.answered}</Label>
          <Code text={exampleTurn.broken.result} />
          <p>{TECHNICAL.readable.limit}</p>
        </>
      )
    case 'which': {
      const first = nth(toolCalls, 0)
      return (
        <>
          <Label>{TECHNICAL.which.request}</Label>
          <Code text={JSON.stringify({ name: first.name, arguments: first.arguments }, null, 2)} />
          <Label>{TECHNICAL.which.offered}</Label>
          <p className="font-mono text-xs">{setup.tools.map(({ name }) => name).join(', ')}</p>
          <Label>{TECHNICAL.which.unknown(exampleTurn.unknownTool.name)}</Label>
          <Code text={exampleTurn.unknownTool.result} />
        </>
      )
    }
    case 'facts':
      return (
        <>
          <Code text={nth(toolCalls, 0).result} />
          <p>{TECHNICAL.facts.note}</p>
        </>
      )
    case 'loop':
      return (
        <FactsTable
          head={[
            TECHNICAL.loop.modelCall,
            TECHNICAL.loop.messages,
            TECHNICAL.loop.sent,
            TECHNICAL.loop.written,
            TECHNICAL.loop.asked,
          ]}
          rows={calls.map((call, index) => {
            // Each model call asked for one tool: the tool calls carry their model call's number.
            const asked = toolCalls.find(({ modelCall }) => modelCall === index + 1)
            return [
              String(index + 1),
              String(call.messages.length),
              grouped.format(nth(exampleTokens.counts.calls, index).total),
              String(nth(exampleTokens.answers, index).length),
              asked === undefined
                ? '—'
                : [asked.name, ...Object.values(asked.arguments).map(String)].join(' '),
            ]
          })}
        />
      )
  }
}

/** A small heading over a real text. */
function Label({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <p className="text-xs font-semibold text-muted-foreground">{children}</p>
}
