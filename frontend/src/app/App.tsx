import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactElement } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { ExperimentDetailPage, ExperimentsPage, NewExperimentPage } from '@/features/experiments'
import { HarnessesPage } from '@/features/harness-versions'
import { ModelsPage } from '@/features/models'
import { AppShell } from './AppShell.tsx'
import { ComparePage } from './placeholders/ComparePage.tsx'
import { SpendingPage } from './placeholders/SpendingPage.tsx'
import { ScreenErrorBoundary } from './ScreenErrorBoundary.tsx'

// The Game viewer brings Recharts, react-chessboard and chess.js: load it only when a Game is opened,
// so the other screens do not download them (issue #129). Only this dynamic import may load the games
// feature's code; other features import its types only (`import type`), which leave no runtime edge.
const GameViewerPage = lazy(() =>
  import('@/features/games').then((module) => ({ default: module.GameViewerPage })),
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
export function App({ queryClient }: Readonly<{ queryClient: QueryClient }>): ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ExperimentsPage />} />
            <Route path="experiments/new" element={<NewExperimentPage />} />
            <Route path="experiments/:experimentId" element={<ExperimentDetailPage />} />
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
