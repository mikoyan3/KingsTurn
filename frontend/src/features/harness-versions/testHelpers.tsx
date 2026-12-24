// Shared by the AI setup tests: opening a screen, and reading and driving the form.
import { QueryClient } from '@tanstack/react-query'
import { render, screen, within, type RenderResult } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import type { JsonBodyType } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { vi } from 'vitest'
import { App } from '@/app/App.tsx'
import { v2 } from '@/test/fixtures/harnessVersions.ts'
import { server } from '@/test/server.ts'

export function openAt(address: string): RenderResult {
  window.history.pushState({}, '', address)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/**
 * For `beforeEach`: a Radix Switch in a form watches its size, which jsdom cannot. Not set for every
 * test: Recharts draws nothing when there is a ResizeObserver that never reports. Returns the undo.
 */
export function stubResizeObserver(): () => void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    },
  )
  return () => vi.unstubAllGlobals()
}

/** Opens the form made from `version` and waits for its Tools. */
export async function openForm(
  version: { readonly id: string } = v2,
): Promise<{ user: UserEvent; tools: HTMLElement }> {
  const user = userEvent.setup()
  openAt(`/harnesses/new?from=${version.id}`)
  const tools = await screen.findByRole('list', { name: 'Tools' })
  return { user, tools }
}

/** Opens "Technical details". */
export async function openTechnical(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Technical details' }))
}

/** The label of each of these switches. */
export const labels = (switches: readonly HTMLElement[]): (string | undefined)[] =>
  switches.map((control) =>
    control instanceof HTMLButtonElement ? control.labels[0]?.textContent : undefined,
  )

/** The Tools that are switched on, by name. */
export const switchedOn = (tools: HTMLElement): (string | undefined)[] =>
  labels(within(tools).queryAllByRole('switch', { checked: true }))

export const changesPane = (): HTMLElement =>
  screen.getByRole('region', { name: 'What you changed' })
export const save = (): HTMLElement => screen.getByRole('button', { name: 'Save AI setup' })
export const note = (): HTMLElement => screen.getByLabelText('Why this change?')
export const explanationSwitch = (): HTMLElement =>
  screen.getByRole('switch', { name: 'Ask for an explanation' })

/** The changes the side pane lists, as text. */
export const changesListed = (): string[] =>
  within(changesPane())
    .queryAllByRole('listitem')
    .map((item) => item.textContent)

/** Answers a save with `saved`; the returned function reads the body that was sent. */
export function captureSave(saved: JsonBodyType): () => unknown {
  let sent: unknown
  server.use(
    http.post('/api/harness-versions', async ({ request }) => {
      sent = await request.json()
      return HttpResponse.json(saved, { status: 201 })
    }),
  )
  return () => sent
}
