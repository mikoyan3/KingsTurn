import { QueryClient } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import '../index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// One retry instead of TanStack's default three, so an unreachable API is reported within seconds.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })

createRoot(root).render(
  <StrictMode>
    <App queryClient={queryClient} />
  </StrictMode>,
)
