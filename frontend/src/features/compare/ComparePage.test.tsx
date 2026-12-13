import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { fresh } from '@/test/fixtures/experiments.ts'
import { server } from '@/test/server.ts'

function open(path: string) {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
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
})
