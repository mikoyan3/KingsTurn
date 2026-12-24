import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { inToolOrder, isKnownTool, SUBMIT_MOVE, TOOL_COUNT } from './toolNames.ts'

// `toolNames.ts` lists the Tools and their order by hand. The backend's golden file records what a
// Model is offered under each preset, and a backend test compares it with what is offered today
// (`backend/tests/test_tool_presets.py`), so its largest preset is the list to agree with. It is
// found by a glob, not imported: the web image is built from `frontend/` alone, and type-checking
// an import of a backend file would fail there.
const GOLDEN = import.meta.glob(
  '../../../../backend/tests/fixtures/golden/tool_sets_before_220.json',
  { eager: true, import: 'default' },
)

/** Every Tool a Model can be offered, in the order it is offered them. */
function offeredTools(): string[] {
  const goldenFile = z.object({
    'calculate+memory+book': z.object({ functions: z.array(z.object({ name: z.string() })) }),
  })
  const [recorded] = Object.values(GOLDEN)
  return goldenFile.parse(recorded)['calculate+memory+book'].functions.map(({ name }) => name)
}

describe('the Tools listed by hand', () => {
  it('are the Tools a Model is offered, all of them and no other', () => {
    const offered = offeredTools()

    expect(offered.filter((tool) => !isKnownTool(tool))).toEqual([])
    expect(TOOL_COUNT).toBe(offered.length)
    expect(offered).toContain(SUBMIT_MOVE)
  })

  it('stand in the order a Model is offered them', () => {
    const offered = offeredTools()

    expect(inToolOrder(offered.toReversed())).toEqual(offered)
  })
})
