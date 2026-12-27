// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, ReactNode } from 'react'
import { exampleTokens, exampleTurn } from '../facts'
import { COLOURS, stepIndex, STEPS, type CardId, type StepId } from '../tour.ts'
import { STEP_WORDS, TECHNICAL, UI } from '../words.ts'
import { formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Code, FactsTable, Moves, Pairs } from './blocks.tsx'
import { nth } from '@/shared/lib/nth.ts'
import { Chips } from './Chips.tsx'
import { COLOUR } from './colours.ts'
import { classCell, moveCell, positionCells } from './judgedCells.tsx'
import { cost } from '../judgedMoves.ts'
import { JUDGED, secondBest, signed } from './judgement.ts'
import { illegalTries, submittedCall, unreadableRequests } from '../record.ts'

// Longer than a file should be: it is one switch over every card, so that the compiler checks that
// none is missing.

/**
 * What "Technical details" holds for a card (design 7.3): real texts from the facts. The point's card
 * lists the steps up to `step`, the current one.
 */
export function Technical({ card, step }: Readonly<{ card: CardId; step: StepId }>): ReactElement {
  const { setup, position, model, toolCalls, calls, move, tried, refused, referee } = exampleTurn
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
              [TECHNICAL.setup.modelCalls, TECHNICAL.setup.atMost(formatNumber(limits.modelCalls))],
              [
                TECHNICAL.setup.outputTokens,
                TECHNICAL.setup.atMost(formatNumber(limits.outputTokens)),
              ],
              [TECHNICAL.setup.illegalTries, formatNumber(limits.illegalTries)],
              [TECHNICAL.setup.malformedCalls, formatNumber(limits.malformedCalls)],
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
            {TECHNICAL.prompt.characters(formatNumber(setup.systemMessage.length))}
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
              formatNumber(setup.systemMessage.length),
              formatNumber(exampleTokens.counts.systemMessage),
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
              formatNumber(exampleTokens.counts.systemMessage),
              formatNumber(exampleTokens.counts.turnMessage),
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
          <Code text={requestText(first.name, first.arguments)} />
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
              formatNumber(nth(exampleTokens.counts.calls, index).total),
              String(nth(exampleTokens.answers, index).length),
              asked === undefined
                ? '—'
                : [asked.name, ...Object.values(asked.arguments).map(String)].join(' '),
            ]
          })}
        />
      )
    case 'rules': {
      const submitted = submittedCall(exampleTurn)
      return (
        <>
          <Code text={requestText(submitted.name, submitted.arguments)} />
          <Code text={move.result} />
        </>
      )
    }
    case 'legal': {
      const { right, wrong, notNeeded } = TECHNICAL.legal
      return (
        <Pairs
          rows={[
            [TECHNICAL.legal.written, move.san],
            [TECHNICAL.legal.coordinates, move.uci],
            [TECHNICAL.legal.capture, move.notationMismatch ? wrong : right],
            [
              TECHNICAL.legal.check,
              tried.inCheck ? (move.notationMismatch ? wrong : right) : notNeeded,
            ],
          ]}
        />
      )
    }
    case 'refused':
      return (
        <>
          <Label>{UI.carries.example}</Label>
          <Code text={refused.fen} />
          <Label>{TECHNICAL.refused.request}</Label>
          <Code text={requestText(submittedCall(exampleTurn).name, { move: refused.move })} />
          <Label>{TECHNICAL.refused.answered}</Label>
          <Code text={refused.result} />
          <Label>{TECHNICAL.refused.kind}</Label>
          <Code text={refused.kind} />
          <p>
            {refused.legalMoves.length === 1
              ? TECHNICAL.refused.only(nth(refused.legalMoves, 0))
              : TECHNICAL.refused.legalMoves(refused.legalMoves.join(', '))}
          </p>
        </>
      )
    case 'moves':
      return (
        <>
          <Moves moves={[...position.movesSoFar, move.san]} />
          <Code text={move.fenAfter} />
          <p>{TECHNICAL.moves.notOver}</p>
        </>
      )
    case 'recorded': {
      const unreadable = unreadableRequests(exampleTurn)
      const count = String(toolCalls.length)
      return (
        <Pairs
          rows={[
            [TECHNICAL.recorded.ply, String(position.ply)],
            [TECHNICAL.recorded.side, position.sideToMove],
            [TECHNICAL.recorded.outcome, TECHNICAL.recorded.move],
            [TECHNICAL.recorded.moveName, `${move.san}, ${move.uci}`],
            [TECHNICAL.recorded.modelCalls, String(calls.length)],
            [
              TECHNICAL.recorded.toolCalls,
              unreadable === 0
                ? TECHNICAL.recorded.allReadable(count)
                : TECHNICAL.recorded.someUnreadable(count, String(unreadable)),
            ],
            [TECHNICAL.recorded.illegalTries, String(illegalTries(exampleTurn))],
          ]}
        />
      )
    }
    case 'referee': {
      const { settings } = referee
      const { columns } = TECHNICAL
      return (
        <>
          <Pairs
            rows={[
              [TECHNICAL.referee.engine, referee.engine],
              [TECHNICAL.referee.nodes, formatNumber(settings.nodes)],
              [TECHNICAL.referee.memory, TECHNICAL.referee.megabytes(String(settings.hashMb))],
              [TECHNICAL.referee.threads, String(settings.threads)],
              [TECHNICAL.referee.lines, String(settings.lines)],
            ]}
          />
          <FactsTable
            head={[
              columns.move,
              columns.evaluation,
              columns.best,
              columns.second,
              columns.cost,
              columns.class,
            ]}
            rows={JUDGED.map((judged) => [
              ...positionCells(judged),
              secondBest(judged),
              cost(judged.judgement.loss),
              classCell(judged),
            ])}
          />
        </>
      )
    }
    case 'positions': {
      const { columns } = TECHNICAL
      return (
        <FactsTable
          head={[columns.move, columns.evaluation, columns.best, columns.second]}
          rows={JUDGED.map((judged) => [...positionCells(judged), secondBest(judged)])}
        />
      )
    }
    case 'costs': {
      const { columns } = TECHNICAL
      return (
        <>
          <FactsTable
            head={[
              columns.move,
              columns.chancesBefore,
              columns.chancesAfter,
              columns.cost,
              columns.class,
              columns.accuracy,
            ]}
            rows={JUDGED.map((judged) => [
              moveCell(judged),
              signed(judged.judgement.chancesBefore),
              signed(judged.judgement.chancesAfter),
              cost(judged.judgement.loss),
              classCell(judged),
              judged.judgement.accuracy.toFixed(1),
            ])}
          />
          <p>{TECHNICAL.costs.limits}</p>
        </>
      )
    }
    case 'accuracy': {
      const { white, black, settings } = referee
      return (
        <Pairs
          rows={[
            [UI.carries.white, white.accuracy.toFixed(1)],
            [UI.carries.black, black.accuracy.toFixed(1)],
            [
              TECHNICAL.accuracy.loss,
              TECHNICAL.accuracy.lossOf(
                white.averageCentipawnLoss.toFixed(1),
                black.averageCentipawnLoss.toFixed(1),
              ),
            ],
            [TECHNICAL.accuracy.engine, referee.engine],
            [
              TECHNICAL.accuracy.settings,
              TECHNICAL.accuracy.settingsOf(
                formatNumber(settings.nodes),
                String(settings.hashMb),
                String(settings.threads),
                String(settings.lines),
              ),
            ],
          ]}
        />
      )
    }
    case 'channel':
      return (
        <ul className="flex flex-col gap-1.5">
          {COLOURS.map((colour) => (
            <li key={colour} className="flex items-center gap-2">
              <span aria-hidden="true" className={cn('size-2 rounded-full', COLOUR[colour].dot)} />
              {TECHNICAL.channel[colour]}
            </li>
          ))}
        </ul>
      )
    case 'point':
      return (
        <ol className="flex flex-col gap-1">
          {STEPS.slice(0, (stepIndex(step) ?? 0) + 1).map(({ id, n }) => (
            <li key={id} className="flex gap-2 tabular-nums">
              <span className="text-muted-foreground">{n}</span> {STEP_WORDS[id].title}
            </li>
          ))}
        </ol>
      )
  }
}

/** A tool request as a card shows it: the name and the arguments. */
function requestText(name: string, args: object): string {
  return JSON.stringify({ name, arguments: args }, null, 2)
}

/** A small heading over a real text. */
function Label({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <p className="text-xs font-semibold text-muted-foreground">{children}</p>
}
