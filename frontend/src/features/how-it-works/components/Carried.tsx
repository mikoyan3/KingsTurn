import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { exampleTokens, exampleTurn } from '../facts'
import type { Colour, StepId } from '../tour.ts'
import { UI } from '../words.ts'
import { Chips } from './Chips.tsx'
import { COLOUR } from './colours.ts'

/**
 * What the point carries at a step (design 4.1, 6.1, 6.4), built from the blocks of design 6.1. Every
 * real text comes from the facts, never from the words.
 */
export function Carried({ step }: Readonly<{ step: StepId }>): ReactElement {
  const [firstAnswer] = exampleTokens.answers
  switch (step) {
    case 'model-arrive':
      return (
        <>
          <Message role={UI.carries.system} colour="blue">
            <pre className="whitespace-pre-wrap">{exampleTurn.setup.instructions}</pre>
            <p className="mt-1 text-muted-foreground italic">{UI.carries.systemRest}</p>
          </Message>
          <Message role={UI.carries.user} colour="blue">
            <pre className="whitespace-pre-wrap">{exampleTurn.position.turnMessage}</pre>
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
                {exampleTurn.setup.stop}
              </span>
            </New>
            <span className="text-xs text-muted-foreground">{UI.carries.stopped}</span>
          </div>
        </Message>
      )
  }
}

/** A message block: its role in the data's colour, then the real text (design 6.1). */
function Message({
  role,
  colour,
  isNew = false,
  children,
}: Readonly<{ role: string; colour: Colour; isNew?: boolean; children: ReactNode }>): ReactElement {
  return (
    <div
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

/** The part a step added: a 3px line in the data's colour on its left (design 6.1). */
function New({
  colour,
  inline = false,
  children,
}: Readonly<{ colour: Colour; inline?: boolean; children: ReactNode }>): ReactElement {
  const Tag = inline ? 'span' : 'div'
  return <Tag className={cn('border-l-3 pl-2', COLOUR[colour].line)}>{children}</Tag>
}
