// Splits the "How it works" page's example Turn into GPT-4.1 mini's tokens (design 16.3, #292).
//
//   node scripts/example-tokens.ts
//
// Reads src/features/how-it-works/facts/example-turn.json, which the backend's generator wrote
// (`python -m kingsturn.example_turn`), and writes example-tokens.json beside it. `npm run
// generate:facts` runs both. The tokenizer is `o200k_base`, the encoding of GPT-4.1 mini.
import { readFileSync, writeFileSync } from 'node:fs'
import { decode, encode } from 'gpt-tokenizer/encoding/o200k_base'
import { z } from 'zod'

import type { ExampleTokens } from '../src/features/how-it-works/facts/types.ts'

const folder = new URL('../src/features/how-it-works/facts/', import.meta.url)
// Only what is counted here; facts.test.ts holds the whole file to its shape.
const turnSchema = z.object({
  position: z.object({ turnMessage: z.string() }),
  setup: z.object({
    instructions: z.string(),
    asking: z.string(),
    toolsText: z.string(),
    systemMessage: z.string(),
  }),
  model: z.object({ answers: z.tuple([z.string(), z.string(), z.string()]) }),
  calls: z.array(z.object({ messages: z.array(z.object({ content: z.string() })) })),
})
const turn = turnSchema.parse(
  JSON.parse(readFileSync(new URL('example-turn.json', folder), 'utf8')),
)

const count = (text: string): number => encode(text).length
const pieces = (text: string): string[] => encode(text).map((token) => decode([token]))
const [first, second, third] = turn.model.answers

const exampleTokens: ExampleTokens = {
  tokenizer: 'o200k_base',
  turnMessage: pieces(turn.position.turnMessage),
  answers: [pieces(first), pieces(second), pieces(third)],
  counts: {
    instructions: count(turn.setup.instructions),
    asking: count(turn.setup.asking),
    tools: count(turn.setup.toolsText),
    systemMessage: count(turn.setup.systemMessage),
    turnMessage: count(turn.position.turnMessage),
    calls: turn.calls.map((call) => {
      const messages = call.messages.map((message) => count(message.content))
      return { messages, total: messages.reduce((sum, tokens) => sum + tokens, 0) }
    }),
  },
}

writeFileSync(new URL('example-tokens.json', folder), JSON.stringify(exampleTokens, null, 2) + '\n')
