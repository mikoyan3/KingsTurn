// @vitest-environment node
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

// The linted snippets are not files on disk, so the TypeScript project service would not find them
// in a tsconfig. The override lets it type them with the app's tsconfig instead; the rules are the
// real config's.
const eslint = new ESLint({
  cwd: import.meta.dirname,
  overrideConfig: {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['src/features/*/Example.ts', 'src/features/*/components/Example.*'],
          defaultProject: 'tsconfig.app.json',
        },
      },
    },
  },
})

/** The rule ids ESLint reports for `code`, linted as if it were the file at `filePath`. */
async function lintAt(filePath: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result?.messages.map((message) => message.ruleId) ?? []
}

// The first lint loads the config and its plugins, which takes seconds while the suite runs in parallel.
describe('feature entry points (ARCH-1, ARCH-6)', { timeout: 30_000 }, () => {
  it("rejects an import into another feature's internals", async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      "export { useHarnessVersions } from '@/features/harness-versions/api.ts'\n",
    )

    expect(rules).toContain('no-restricted-imports')
  })

  it("rejects a relative import into another feature's internals", async () => {
    const rules = await lintAt(
      'src/features/games/components/Example.ts',
      "export { useQueueStatus } from '../../queue/api.ts'\n",
    )

    expect(rules).toContain('no-restricted-imports')
  })

  it("accepts an import of another feature's entry point", async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      "export { useHarnessVersions } from '@/features/harness-versions'\n",
    )

    expect(rules).not.toContain('no-restricted-imports')
  })

  it("accepts a relative import of the feature's own internals", async () => {
    const rules = await lintAt(
      'src/features/games/components/Example.ts',
      "export { replayGame } from '../replay.ts'\n",
    )

    expect(rules).not.toContain('no-restricted-imports')
  })
})

describe('accessibility (R-14)', { timeout: 30_000 }, () => {
  it('rejects a clickable element that is not a control', async () => {
    const rules = await lintAt(
      'src/features/games/components/Example.tsx',
      'export function Example({ onOpen }: { onOpen: () => void }) {\n' +
        '  return <div onClick={onOpen}>Open</div>\n' +
        '}\n',
    )

    expect(rules).toContain('jsx-a11y-x/click-events-have-key-events')
  })
})

describe('type-aware lint (TS-13)', { timeout: 30_000 }, () => {
  it('rejects a promise that is neither awaited nor handled', async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      'export function refresh(load: () => Promise<void>) {\n  load()\n}\n',
    )

    expect(rules).toContain('@typescript-eslint/no-floating-promises')
  })
})

describe('rules the standards leave to the linter', { timeout: 30_000 }, () => {
  it('rejects a switch that forgets a member of its union (TS-6)', async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      "export function isOver(status: 'running' | 'finished'): boolean | undefined {\n" +
        '  switch (status) {\n' +
        "    case 'finished':\n" +
        '      return true\n' +
        '  }\n' +
        '  return undefined\n' +
        '}\n',
    )

    expect(rules).toContain('@typescript-eslint/switch-exhaustiveness-check')
  })

  it('rejects a default export (TS-12)', async () => {
    const rules = await lintAt('src/features/games/Example.ts', 'export default 1\n')

    expect(rules).toContain('no-restricted-exports')
  })

  it('rejects a fetch outside the API client (R-4)', async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      "export const games = (): Promise<Response> => fetch('/api/games')\n",
    )

    expect(rules).toContain('no-restricted-globals')
  })

  it('rejects a fetch through the global object (R-4)', async () => {
    const rules = await lintAt(
      'src/features/games/Example.ts',
      "export const games = (): Promise<Response> => window.fetch('/api/games')\n",
    )

    expect(rules).toContain('no-restricted-globals')
  })

  it('rejects dangerouslySetInnerHTML (R-15)', async () => {
    const rules = await lintAt(
      'src/features/games/components/Example.tsx',
      'export function Example({ html }: { html: string }) {\n' +
        '  return <p dangerouslySetInnerHTML={{ __html: html }} />\n' +
        '}\n',
    )

    expect(rules).toContain('no-restricted-syntax')
  })

  it('rejects debug output left behind (GEN-7)', async () => {
    const rules = await lintAt('src/features/games/Example.ts', "console.log('here')\n")

    expect(rules).toContain('no-console')
  })
})
