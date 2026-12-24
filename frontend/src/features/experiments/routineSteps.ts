import { capitalised } from '@/shared/lib/format.ts'
import { isKnownTool, SUBMIT_MOVE, toolName } from '@/shared/lib/toolNames.ts'

/**
 * One Turn's tool calls as steps, each one a chip on screen joined by "then" (Final mix comparison
 * E11): "Check a square", "Test a move 2 times", "Play". A legal move ends the Turn, so a submitted
 * move with a call after it was rejected. A Turn without a call is one step that says so.
 */
export function routineSteps(calls: readonly string[]): readonly string[] {
  const steps: { text: string; times: number }[] = []
  calls.forEach((tool, index) => {
    const text = stepText(tool, index === calls.length - 1)
    const last = steps.at(-1)
    if (last?.text === text) last.times += 1
    else steps.push({ text, times: 1 })
  })
  if (steps.length === 0) return ['Answer without a tool call']
  return steps.map(({ text, times }) => {
    const step = times > 1 ? `${text} ${String(times)} times` : text
    return capitalised(step)
  })
}

function stepText(tool: string, isLast: boolean): string {
  if (tool === SUBMIT_MOVE) return isLast ? 'play' : 'have a move rejected'
  if (!isKnownTool(tool)) return `call ${tool}`
  const name = toolName(tool)
  return name.charAt(0).toLowerCase() + name.slice(1)
}
