/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// In docker compose the API is reachable as http://api:8000; on the host as http://localhost:8000.
const apiProxyTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // React and what both the main screens and Recharts use: claimed first, so the charts
            // group below does not drag them out of the entry's reach.
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|clsx|use-sync-external-store)[\\/]/,
              priority: 2,
            },
            // Recharts and the libraries only it uses: their own chunk, so the lazily loaded
            // Game viewer stays under the 500 kB warning (issue #129). Only the viewer imports it.
            {
              name: 'charts',
              test: /node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+|internmap|@reduxjs|redux|react-redux|redux-thunk|reselect|immer|decimal\.js-light|es-toolkit|eventemitter3)[\\/]/,
              priority: 1,
            },
            // The How it works scene: three.js and everything that uses it, a second chunk the page
            // loads after its words are on screen (How it works design 3.4). CI holds it to its
            // budget of 220 KB gzipped and checks that the start page does not name it.
            {
              name: 'how-it-works-scene',
              test: /node_modules[\\/]three[\\/]|src[\\/]features[\\/]how-it-works[\\/]scene[\\/]/,
              priority: 1,
              // The scene imports the page's tour and its interface; pulled in here, they would make
              // the page import the whole scene up front.
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: apiProxyTarget, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Stylesheets are blanked in tests, but a `?raw` import is read as text: the chart export
    // reads the light theme from `index.css?raw` (#32).
    css: { include: [/\.css\?raw$/] },
    restoreMocks: true,
    // Above the 5 s `findBy…` budget (src/test/setup.ts), so a missing element fails with Testing
    // Library's message naming it, not with a bare test timeout.
    testTimeout: 15_000,
    // `beforeAll` hooks that preload a lazy feature transform its whole module graph, which takes
    // well over the default 10 s on a busy machine; no hook waits on behaviour.
    hookTimeout: 30_000,
  },
})
