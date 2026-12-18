import type { ReactElement } from 'react'
import { exampleTokens, exampleTurn } from '../facts'
import type { CardId } from '../tour.ts'
import { TECHNICAL } from '../words.ts'
import { Chips } from './Chips.tsx'

const grouped = new Intl.NumberFormat('en')

/** What "Technical details" holds for a card (design 7.3): real texts from the facts. */
export function Technical({ card }: Readonly<{ card: CardId }>): ReactElement {
  const { setup, position, model } = exampleTurn
  switch (card) {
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
  }
}

function Code({ text }: Readonly<{ text: string }>): ReactElement {
  return (
    <pre className="overflow-x-auto rounded-xl border border-glass-border bg-glass p-3 font-mono text-xs whitespace-pre-wrap">
      {text}
    </pre>
  )
}
