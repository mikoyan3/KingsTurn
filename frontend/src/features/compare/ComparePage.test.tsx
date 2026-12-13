import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { compareExperiments, toolsTrial, toolsTrialResults } from '@/test/fixtures/compare.ts'
import { fresh } from '@/test/fixtures/experiments.ts'
import { server } from '@/test/server.ts'

function open(path: string) {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** Serves `toolsTrial` beside the default Experiments, with its results. */
function serveTwoExperiments(): void {
  server.use(
    http.get('/api/experiments', () => HttpResponse.json(compareExperiments)),
    http.get(`/api/experiments/${toolsTrial.id}/results`, () =>
      HttpResponse.json(toolsTrialResults),
    ),
  )
}

/** The button that chooses the Agent called `name` in the Experiment called `experiment`. */
async function choice(experiment: string, name: string): Promise<HTMLElement> {
  const picker = await screen.findByRole('group', { name: 'Choose Agents' })
  return within(within(picker).getByRole('group', { name: experiment })).getByRole('button', {
    name,
  })
}

describe('Compare', () => {
  it('says how to get results when no Experiment has a finished Game', async () => {
    server.use(http.get('/api/experiments', () => HttpResponse.json([fresh])))
    open('/compare')

    const empty = await screen.findByRole('region', { name: 'No results yet' })
    expect(empty).toHaveTextContent(/play its Games/)
    expect(within(empty).getByRole('link', { name: 'New Experiment' })).toHaveAttribute(
      'href',
      '/experiments/new',
    )
  })

  it('keeps the chosen Agents in the address, so a reload shows them again', async () => {
    serveTwoExperiments()
    const user = userEvent.setup()
    const { unmount } = open('/compare')

    await user.click(await choice('Baseline', 'gpt-test, baseline v1'))
    await user.click(await choice('Tools trial', 'gpt-test, tools v2'))
    const address = window.location.pathname + window.location.search
    unmount()
    open(address)

    const pressed = async (experiment: string, name: string) =>
      (await choice(experiment, name)).getAttribute('aria-pressed')
    expect(await pressed('Baseline', 'gpt-test, baseline v1')).toBe('true')
    expect(await pressed('Tools trial', 'gpt-test, tools v2')).toBe('true')
    expect(await pressed('Tools trial', 'claude-test, baseline v1')).toBe('false')
    const setup = await screen.findByRole('table', { name: 'What differs' })
    const headers = within(setup)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(headers).toEqual([
      'Setting',
      'gpt-test, baseline v1in Baseline',
      'gpt-test, tools v2in Tools trial',
    ])
  })
})
