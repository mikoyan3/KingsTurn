import type { ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { Colour } from '../tour.ts'
import { UI } from '../words.ts'
import { COLOUR } from './colours.ts'

/**
 * Tokens as pills: a space is shown as `·`, a line break as `↵` (design 6.1). Blue or orange edge,
 * plain text, no glow. What the point carries names its list by the count for screen readers; a
 * card's copy of the same tokens stays unnamed (`named={false}`), so the two are not confused.
 */
export function Chips({
  tokens,
  colour,
  dim = false,
  named = true,
}: Readonly<{
  tokens: readonly string[]
  colour: Colour
  dim?: boolean
  named?: boolean
}>): ReactElement {
  return (
    <ol
      aria-label={named ? UI.carries.tokens(tokens.length) : undefined}
      className={cn('flex flex-wrap gap-1', dim && 'opacity-45')}
    >
      {tokens.map((token, index) => (
        <li
          // A token's text repeats; its place in the text does not, and the list never reorders.
          key={index}
          className={cn(
            'rounded-md border px-1.5 py-0.5 font-mono text-xs whitespace-pre text-foreground',
            COLOUR[colour].chip,
          )}
        >
          {token.replaceAll(' ', '·').replaceAll('\n', '↵')}
        </li>
      ))}
    </ol>
  )
}
