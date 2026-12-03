import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'

function stubFetch(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
}

describe('App', () => {
  it('shows the API version when the health check succeeds', async () => {
    stubFetch(Response.json({ status: 'ok', version: '1.2.3', environment: 'test' }))

    render(<App />)

    expect(await screen.findByText('API online — v1.2.3 (test)')).toBeInTheDocument()
  })

  it('reports the API as unreachable when the health check fails', async () => {
    stubFetch(new Response(null, { status: 503 }))

    render(<App />)

    expect(await screen.findByText(/API unreachable: .*503/)).toBeInTheDocument()
  })
})
