import { defineConfig, devices } from '@playwright/test'

// Browser end-to-end tests (#202). `scripts/e2e.sh` starts the stack they run against: Compose with
// the fake Model (compose.e2e.yaml), so no test spends tokens.
export default defineConfig({
  testDir: './e2e',
  // Not `.test.ts` / `.spec.ts`, which Vitest would collect.
  testMatch: '**/*.e2e.ts',
  // The tests share one Game queue, which plays one Game at a time.
  workers: 1,
  forbidOnly: !!process.env.CI,
  // A Game takes seconds, and the Game viewer asks for its Evaluation set every 10 s.
  timeout: 120_000,
  expect: { timeout: 45_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:15173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Software WebGL, so the How it works scene draws on a runner without a graphics card
        // (How it works design 19.2, #296).
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
  ],
})
