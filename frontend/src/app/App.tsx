import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ReactElement } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ComparePage } from '@/features/compare'
import { ExperimentDetailPage, ExperimentsPage, NewExperimentPage } from '@/features/experiments'
import { HarnessesPage, HarnessFormPage } from '@/features/harness-versions'
import { HomePage } from '@/features/home'
import { ModelsPage } from '@/features/models'
import { SpendingPage } from '@/features/spending'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { ToastProvider } from '@/shared/components/Toast.tsx'
import { AppShell } from './AppShell.tsx'

// The Game viewer brings Recharts, react-chessboard and chess.js: load it only when a Game is opened,
// so the other screens do not download them (issue #129). Only a dynamic import, here and on Home, may
// load the games feature's code; a static one imports its types only (`import type`), which leave no
// runtime edge.
const GameViewerPage = lazy(() =>
  import('@/features/games').then((module) => ({ default: module.GameViewerPage })),
)

// "How it works" is loaded on demand too (How it works design 3.4), so no other screen downloads it.
const HowItWorksPage = lazy(() =>
  import('@/features/how-it-works').then((module) => ({ default: module.HowItWorksPage })),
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
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="experiments" element={<ExperimentsPage />} />
              <Route path="experiments/new" element={<NewExperimentPage />} />
              <Route path="experiments/:experimentId/:tile?" element={<ExperimentDetailPage />} />
              <Route path="harnesses" element={<HarnessesPage />} />
              <Route path="harnesses/new" element={<HarnessFormPage />} />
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
              {/* One route for the page and its steps' addresses (How it works design 3.1). */}
              <Route
                path="how-it-works/:step?"
                element={
                  <ScreenErrorBoundary>
                    <Suspense fallback={<ScreenLoading />}>
                      <HowItWorksPage />
                    </Suspense>
                  </ScreenErrorBoundary>
                }
              />
              {/* Any deeper address under the page opens its first step, by that step's own name: only who
                enters at `/how-it-works` itself sees the opening sequence (How it works design 3.1). */}
              <Route
                path="how-it-works/*"
                element={<Navigate to="/how-it-works/position-start" replace />}
              />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
