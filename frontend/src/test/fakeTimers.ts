import { onTestFinished, vi } from 'vitest'

/**
 * Fakes the timer the polls run on until the test ends. `setTimeout` stays real, so `findBy…` and
 * `userEvent` still work.
 */
export function fakePollTimers(): void {
  fake(['setInterval', 'clearInterval', 'Date'])
}

/**
 * Fakes the timers of the polls and of playback until the test ends. Testing Library's async helpers
 * then hang: use `fireEvent` and `vi.waitFor` with a short interval.
 */
export function fakePlaybackTimers(): void {
  fake(['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'])
}

type Timer = 'setTimeout' | 'clearTimeout' | 'setInterval' | 'clearInterval' | 'Date'

function fake(toFake: Timer[]): void {
  vi.useFakeTimers({ toFake })
  onTestFinished(() => {
    vi.useRealTimers()
  })
}
