// @vitest-environment node
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: import.meta.dirname })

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
