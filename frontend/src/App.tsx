import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell.tsx'
import { ScreenErrorBoundary } from '@/components/layout/ScreenErrorBoundary.tsx'
import { ComparePage } from '@/pages/ComparePage.tsx'
import { ExperimentsPage } from '@/pages/ExperimentsPage.tsx'
import { HarnessesPage } from '@/pages/HarnessesPage.tsx'
import { ModelsPage } from '@/pages/ModelsPage.tsx'
import { SpendingPage } from '@/pages/SpendingPage.tsx'

// The Game viewer brings Recharts, react-chessboard and chess.js: load it only when a Game is opened,
// so the other screens do not download them (issue #129).
const GameViewerPage = lazy(() =>
  import('@/pages/GameViewerPage.tsx').then((module) => ({ default: module.GameViewerPage })),
)

/** Shown in the app frame while a screen loaded on demand is still downloading. */
function ScreenLoading() {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading…
    </p>
  )
}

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
            <Route
              path="games/:gameId"
              element={
                <ScreenErrorBoundary>
                  <Suspense fallback={<ScreenLoading />}>
                    <GameViewerPage />
                  </Suspense>
                </ScreenErrorBoundary>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
