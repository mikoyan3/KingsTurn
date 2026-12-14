import { ChevronRight } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import type { TurnBudget } from '@/features/harness-versions'
import type { InfrastructureEvent, ModelCall, ToolCall, Turn } from '../api/game.ts'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible.tsx'
import { formatNumber, formatTurnCost, formatWords } from '@/shared/lib/format.ts'
import { toolCallSummary } from '../toolCalls.ts'
import { Term } from '@/shared/components/Term.tsx'

/**
 * Everything recorded about one Turn: the Turn message the Agent saw, a timeline of its model calls
 * and tool calls (each expandable to the raw text), and its statistics against the Turn budget.
 * `budget` is `undefined` until the Agent's Harness version has loaded; counts then show alone.
 */
export function TurnTrace({
  turn,
  budget,
}: Readonly<{ turn: Turn; budget: TurnBudget | undefined }>): ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <TurnStatistics turn={turn} budget={budget} />
      <section aria-label="Turn trace" className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-semibold">Turn trace</h2>
        <div>
          <h3 className="text-sm font-medium text-muted-foreground">Turn message</h3>
          <RawText>{turn.turn_message}</RawText>
        </div>
        {turn.note_received !== null && (
          <NoteBlock title="Note received">{turn.note_received}</NoteBlock>
        )}
        <ol aria-label="Timeline" className="flex flex-col gap-1">
          {timeline(turn).map((entry) => (
            <li key={entry.key}>
              <TimelineEntry summary={entry.summary}>{entry.details}</TimelineEntry>
            </li>
          ))}
        </ol>
        {turn.note_written !== null && (
          <NoteBlock
            title="Note written"
            truncated={turn.note_truncated === true}
            limit={budget?.max_note_chars}
          >
            {turn.note_written}
          </NoteBlock>
        )}
      </section>
    </div>
  )
}

function TurnStatistics({
  turn,
  budget,
}: Readonly<{ turn: Turn; budget: TurnBudget | undefined }>) {
  const latency = turn.model_calls.reduce((total, call) => total + call.latency_ms, 0)
  const against = (used: number, limit: number | undefined) =>
    limit === undefined ? formatNumber(used) : `${formatNumber(used)} / ${formatNumber(limit)}`
  const rows: { key: string; term: ReactNode; value: string }[] = [
    {
      key: 'tokens',
      term: 'Tokens in / out',
      value: `${formatNumber(turn.input_tokens)} / ${formatNumber(turn.output_tokens)}`,
    },
    { key: 'reasoning', term: 'Reasoning tokens', value: formatNumber(turn.reasoning_tokens) },
    { key: 'latency', term: 'Latency', value: `${formatNumber(latency)} ms` },
    {
      key: 'cost',
      term: 'Cost',
      value: turn.cost_usd === null ? 'Unpriced' : formatTurnCost(Number(turn.cost_usd)),
    },
    {
      key: 'calls',
      term: 'Model calls',
      value: against(turn.model_call_count, budget?.max_model_calls),
    },
    {
      key: 'illegal',
      term: <Term exact="Illegal move attempt">Illegal tries</Term>,
      value: against(turn.illegal_move_attempts, budget?.max_illegal_move_attempts),
    },
    {
      key: 'malformed',
      term: 'Malformed tool calls',
      value: against(turn.malformed_tool_calls, budget?.max_malformed_tool_calls),
    },
  ]
  return (
    <section aria-label="Turn statistics">
      <h2 className="sr-only">Turn statistics</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {rows.map(({ key, term, value }) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

interface Entry {
  key: string
  summary: string
  details: ReactNode
}

/**
 * Model calls in order, each followed by the tool calls and Infrastructure events it led to. A model
 * call that failed has no record, but its transient failures carry its sequence: those, and the
 * events linked to no call, follow in their own order so that no event is left out.
 */
function timeline(turn: Turn): Entry[] {
  const entries: Entry[] = []
  const recorded = new Set(turn.model_calls.map((call) => call.sequence))
  for (const call of turn.model_calls) {
    entries.push(modelCallEntry(call))
    for (const tool of turn.tool_calls.filter((t) => t.model_call_sequence === call.sequence)) {
      entries.push(toolCallEntry(tool))
    }
    for (const event of turn.infrastructure_events.filter(
      (e) => e.model_call_sequence === call.sequence,
    )) {
      entries.push(infrastructureEntry(event))
    }
  }
  for (const event of turn.infrastructure_events.filter(
    (e) => e.model_call_sequence === null || !recorded.has(e.model_call_sequence),
  )) {
    entries.push(infrastructureEntry(event))
  }
  return entries
}

function modelCallEntry(call: ModelCall): Entry {
  return {
    key: `model-${call.sequence}`,
    summary: [
      `Model call ${call.sequence}`,
      `${formatNumber(call.input_tokens)} in`,
      `${formatNumber(call.output_tokens)} out`,
      `${formatNumber(call.latency_ms)} ms`,
    ].join(' · '),
    details: (
      <>
        <RawBlock label="Raw request">{call.raw_request}</RawBlock>
        <RawBlock label="Raw response">{call.raw_response}</RawBlock>
      </>
    ),
  }
}

function toolCallEntry(call: ToolCall): Entry {
  return {
    key: `tool-${call.sequence}`,
    summary: toolCallSummary(call),
    details: (
      <>
        <RawBlock label="Arguments">{call.arguments}</RawBlock>
        <RawBlock label="Result">{call.result}</RawBlock>
      </>
    ),
  }
}

function infrastructureEntry(event: InfrastructureEvent): Entry {
  return {
    key: `infrastructure-${event.sequence}`,
    summary: `Infrastructure event · ${formatWords(event.kind)}`,
    details: (
      <>
        <RawBlock label="Message">{event.message}</RawBlock>
        {event.raw_request !== null && <RawBlock label="Raw request">{event.raw_request}</RawBlock>}
        {event.raw_response !== null && (
          <RawBlock label="Raw response">{event.raw_response}</RawBlock>
        )}
      </>
    ),
  }
}

function TimelineEntry({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <Collapsible className="rounded-lg border">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none focus-outline">
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-90"
        />
        <span>{summary}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 px-3 pb-3">{children}</CollapsibleContent>
    </Collapsible>
  )
}

/**
 * A Note (#23, #136): the one this Turn received from the same Agent's previous Turn, or the one it
 * wrote for its next Turn. A Note the API cut to the Turn budget's length says so in words.
 */
function NoteBlock({
  title,
  truncated = false,
  limit,
  children,
}: {
  title: string
  truncated?: boolean
  /** The Turn budget's Note length; `undefined` until the Harness version has loaded. */
  limit?: number | undefined
  children: string
}) {
  const id = `note-${title.toLowerCase().replaceAll(' ', '-')}`
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="text-sm font-medium text-muted-foreground">
        {title}
      </h3>
      {truncated && (
        <p className="text-xs text-muted-foreground">
          {limit === undefined
            ? 'Cut to the note length'
            : `Cut to ${formatNumber(limit)} characters`}
        </p>
      )}
      <RawText>{children}</RawText>
    </section>
  )
}

function RawBlock({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <h4 className="text-xs font-medium text-muted-foreground">{label}</h4>
      <RawText>{children}</RawText>
    </div>
  )
}

function RawText({ children }: { children: string }) {
  return (
    <pre className="max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap break-words">
      {children}
    </pre>
  )
}
