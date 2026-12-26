// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { shownToken } from '../shownToken.ts'
import { UI } from '../words.ts'
import { CHIP, type TokenColour } from './colours.ts'

/**
 * Tokens as pills: a space is shown as `·`, a line break as `↵` (design 6.1). Blue or orange edge,
 * plain text, no glow. What the point carries names its list by the count for screen readers; a
 * card's copy of the same tokens stays unnamed (`named={false}`), so the two are not confused.
 * With `inline` the chips lie in the line of the box around them, so that what follows the last one
 * stands right after it.
 */
export function Chips({
  tokens,
  colour,
  dim = false,
  named = true,
  inline = false,
}: Readonly<{
  tokens: readonly string[]
  colour: TokenColour
  dim?: boolean
  named?: boolean
  inline?: boolean
}>): ReactElement {
  return (
    <ol
      aria-label={named ? UI.carries.tokens(tokens.length) : undefined}
      className={cn(inline ? 'contents' : 'flex flex-wrap gap-1', dim && 'opacity-45')}
    >
      {tokens.map((token, index) => (
        <li
          // A token's text repeats; its place in the text does not, and the list never reorders.
          key={index}
          className={cn(
            'rounded-md border px-1.5 py-0.5 font-mono text-xs whitespace-pre text-foreground',
            CHIP[colour],
          )}
        >
          {shownToken(token)}
        </li>
      ))}
    </ol>
  )
}
