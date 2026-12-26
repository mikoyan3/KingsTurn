// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table.tsx'
import type { Colour } from '../tour.ts'
import { COLOUR } from './colours.ts'

// The blocks of what the point carries (design 6.1). Each shows real text from the facts; none of
// them knows which step it is in.

/** A message: its role in the data's colour, then the real text. */
export function Message({
  role,
  colour,
  isNew = false,
  children,
}: Readonly<{ role: string; colour: Colour; isNew?: boolean; children: ReactNode }>): ReactElement {
  return (
    <div
      data-new={isNew || undefined}
      className={cn(
        'rounded-xl border border-glass-border bg-glass p-3 font-mono text-[12.5px] leading-relaxed',
        isNew && ['border-l-3', COLOUR[colour].line],
      )}
    >
      <p className={cn('mb-1.5 text-[11px]', COLOUR[colour].text)}>{role}</p>
      {children}
    </div>
  )
}

/** A real text inside a message, wrapped as it was written; a FEN has no space to wrap at, so it breaks. */
export function Text({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <pre className="font-mono wrap-anywhere whitespace-pre-wrap">{children}</pre>
}

/**
 * The part a step added: a 3px line in the data's colour on its left. Every added part carries
 * `data-new`, so the mark can be found whatever block it is on.
 */
export function New({
  colour,
  inline = false,
  children,
}: Readonly<{ colour: Colour; inline?: boolean; children: ReactNode }>): ReactElement {
  const Tag = inline ? 'span' : 'div'
  return (
    <Tag data-new className={cn('border-l-3 pl-2', COLOUR[colour].line)}>
      {children}
    </Tag>
  )
}

/** How many words of a folded message are shown before the ellipsis. */
const FIRST_WORDS = 5

/**
 * A folded message: one line with its role, the first words, and its number of tokens at the right.
 * In a conversation it is one item of a list (`as="li"`).
 */
export function Folded({
  role,
  text,
  tokens,
  colour,
  isNew = false,
  as: Tag = 'div',
}: Readonly<{
  role: string
  text: string
  tokens: string
  colour: Colour
  isNew?: boolean
  as?: 'div' | 'li'
}>): ReactElement {
  const words = text.split(/\s+/).filter((word) => word !== '')
  const first =
    words.length > FIRST_WORDS ? `${words.slice(0, FIRST_WORDS).join(' ')} …` : words.join(' ')
  return (
    <Tag
      data-new={isNew || undefined}
      className={cn(
        'flex items-baseline gap-2 rounded-lg border border-glass-border bg-glass px-3 py-1.5 font-mono text-[12px]',
        isNew && ['border-l-3', COLOUR[colour].line],
      )}
    >
      <span className={cn('shrink-0 text-[11px]', COLOUR[colour].text)}>{role}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{first}</span>
      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{tokens}</span>
    </Tag>
  )
}

/**
 * Numbered moves, one full move per line. `moves` starts with a White move numbered `from` (1 by
 * default). Lines from `newFrom` on are the ones the step added, in orange: the model wrote them.
 */
export function Moves({
  moves,
  from = 1,
  newFrom,
}: Readonly<{
  moves: readonly string[]
  from?: number
  newFrom?: number
}>): ReactElement {
  const lines: string[] = []
  for (let index = 0; index < moves.length; index += 2) {
    lines.push(`${String(from + index / 2)}. ${moves.slice(index, index + 2).join(' ')}`)
  }
  return (
    <ol className="font-mono text-[12.5px] leading-relaxed">
      {lines.map((line, index) => {
        const isNew = newFrom !== undefined && index * 2 >= newFrom
        return (
          <li
            // A line's move number is its key: a line grows when its Black move appears.
            key={from + index}
            data-new={isNew || undefined}
            className={cn(isNew && ['border-l-3 pl-2', COLOUR.orange.line, COLOUR.orange.text])}
          >
            {line}
          </li>
        )
      })}
    </ol>
  )
}

/** Rows of a name and a value. */
export function Pairs({
  rows,
}: Readonly<{ rows: readonly (readonly [string, ReactNode])[] }>): ReactElement {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-glass-border bg-glass p-3 text-[12.5px]">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 font-mono break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A table of facts in the app's plain table look, 12.5px. */
export function FactsTable({
  head,
  rows,
}: Readonly<{
  head: readonly string[]
  rows: readonly (readonly ReactNode[])[]
}>): ReactElement {
  return (
    <Table className="text-[12.5px]">
      <TableHeader>
        <TableRow>
          {head.map((cell) => (
            <TableHead key={cell}>{cell}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, index) => (
          // The rows are fixed facts and never reorder.
          <TableRow key={index}>
            {row.map((cell, column) => (
              <TableCell key={column} className="whitespace-normal">
                {cell}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** A short value that must not break inside a narrow table cell: "1... e5". */
export function NoWrap({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <span className="whitespace-nowrap">{children}</span>
}

/** A real text in a card's technical details. */
export function Code({ text }: Readonly<{ text: string }>): ReactElement {
  return (
    <pre className="rounded-xl border border-glass-border bg-glass p-3 font-mono text-xs wrap-anywhere whitespace-pre-wrap">
      {text}
    </pre>
  )
}
