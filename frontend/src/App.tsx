import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell.tsx'
import { ComparePage } from '@/pages/ComparePage.tsx'
import { ExperimentsPage } from '@/pages/ExperimentsPage.tsx'
import { GameViewerPage } from '@/pages/GameViewerPage.tsx'
import { HarnessesPage } from '@/pages/HarnessesPage.tsx'
import { ModelsPage } from '@/pages/ModelsPage.tsx'
import { SpendingPage } from '@/pages/SpendingPage.tsx'

/**
 * Root component: server-state provider, client-side routes, app shell.
 * The query client is passed in so tests can use one with retries switched off.
 */
export function App({ queryClient }: { queryClient: QueryClient }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ExperimentsPage />} />
            <Route path="harnesses" element={<HarnessesPage />} />
            <Route path="models" element={<ModelsPage />} />
            <Route path="spending" element={<SpendingPage />} />
            <Route path="compare" element={<ComparePage />} />
            <Route path="games/:gameId" element={<GameViewerPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
