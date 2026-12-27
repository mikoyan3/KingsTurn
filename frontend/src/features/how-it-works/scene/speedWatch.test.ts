// @vitest-environment node
// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// When full quality counts as too slow (design 14.1): two windows of 3 s in a row under 40 frames per
// second.
import { beforeEach, describe, expect, it } from 'vitest'
import { SpeedWatch } from './speedWatch.ts'

describe('the watch on the speed', () => {
  let watch: SpeedWatch
  let now: number

  beforeEach(() => {
    watch = new SpeedWatch()
    now = 5000
  })

  /** Frames for `seconds` at a steady rate; whether any of them was the one that says "too slow". */
  function run(seconds: number, framesPerSecond: number): boolean {
    let isSlow = false
    for (let i = 0; i < seconds * framesPerSecond; i++) {
      now += 1000 / framesPerSecond
      if (watch.countFrame(now)) isSlow = true
    }
    return isSlow
  }

  it('says so after two slow windows, not after one', () => {
    expect(run(5, 25)).toBe(false)
    expect(run(2, 25)).toBe(true)
  })

  it('is content with 50 frames per second', () => {
    expect(run(30, 50)).toBe(false)
  })

  it('forgets a slow window once a fast one follows', () => {
    expect(run(3.2, 25)).toBe(false)
    expect(run(4, 60)).toBe(false)
    expect(run(3.2, 25)).toBe(false)
  })

  it('starts anew after a pause, whose length does not count', () => {
    expect(run(5, 25)).toBe(false)
    watch.startAnew()
    now += 60_000
    expect(run(5, 25)).toBe(false)
    expect(run(2, 25)).toBe(true)
  })
})
