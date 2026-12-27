import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { installMatchMedia } from './matchMedia.ts'
import { server } from './server.ts'

// `findBy…` waits for the DOM, never for a timer (#161), so a longer budget cannot let a wrong
// screen pass; it only stops a loaded machine from failing the first render of a heavy page
// (the Game viewer with its board and charts) at Testing Library's default 1 s.
configure({ asyncUtilTimeout: 5_000 })

beforeAll(() => {
  // A request no handler answers fails the test instead of reaching the real network (MSW 3 calls
  // requests and WebSocket connections "frames").
  server.listen({ onUnhandledFrame: 'error' })
})

// Tests in the node environment (`@vitest-environment node`) have no page to reset.
const hasPage = typeof window !== 'undefined'

// Every test starts as a first visit on a system with a light theme: no stored theme choice.
beforeEach(() => {
  if (!hasPage) return
  installMatchMedia()
  // jsdom runs no CSS animation and lacks the call that lists them: there is never one to wait for.
  Element.prototype.getAnimations = () => []
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  if (!hasPage) return
  localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
})

afterAll(() => {
  server.close()
})
