import { useEffect, useState } from 'react'
import { fetchHealth, type Health } from './api.ts'

type ApiState = { kind: 'loading' } | { kind: 'up'; health: Health } | { kind: 'down'; error: string }

/** Walking-skeleton page: proves the SPA can reach the API. Replaced by the real UI in the UI phase. */
export function App() {
  const [api, setApi] = useState<ApiState>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetchHealth(controller.signal)
      .then((health) => setApi({ kind: 'up', health }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setApi({ kind: 'down', error: error instanceof Error ? error.message : String(error) })
      })
    return () => controller.abort()
  }, [])

  return (
    <main>
      <h1>KingsTurn</h1>
      <p>Comparing AI models through chess.</p>
      <p role="status">
        {api.kind === 'loading' && 'Checking API…'}
        {api.kind === 'up' && `API online — v${api.health.version} (${api.health.environment})`}
        {api.kind === 'down' && `API unreachable: ${api.error}`}
      </p>
    </main>
  )
}
