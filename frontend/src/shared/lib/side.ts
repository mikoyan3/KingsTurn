/** The colour a player has in a Game, as a Turn names it in `color`. */
export type Side = 'white' | 'black'

export function otherSide(side: Side): Side {
  return side === 'white' ? 'black' : 'white'
}
