// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Where a turned piece is cut into slices (design 8.2, #304). Pure numbers: nothing is drawn.
import { describe, expect, it } from 'vitest'
import { profilePoints, sliceBounds } from './lathe.ts'
import { builtShape } from './profiles.ts'

describe('the slices of a piece', () => {
  it('reach up to the Rook’s rim, although his profile ends lower, on the floor inside it', () => {
    const { profile, cuts } = builtShape('rules')

    expect(sliceBounds(profilePoints(profile), cuts)).toEqual([0, 0.75, 1.9, 3, 3.55, 4.06])
  })
})
