import { isKnownTool, SUBMIT_MOVE, toolName } from '@/shared/lib/toolNames.ts'

/**
 * One Turn's tool calls as a sentence: "Check a square, then test a move 2 times, then play". A
 * legal move ends the Turn, so a submitted move with a call after it was rejected.
 */
export function routineText(calls: readonly string[]): string {
  const steps: { text: string; times: number }[] = []
  calls.forEach((tool, index) => {
    const text = stepText(tool, index === calls.length - 1)
    const last = steps.at(-1)
    if (last?.text === text) last.times += 1
    else steps.push({ text, times: 1 })
  })
  if (steps.length === 0) return 'Answer without a tool call'
  const sentence = steps
    .map(({ text, times }) => (times > 1 ? `${text} ${String(times)} times` : text))
    .join(', then ')
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

function stepText(tool: string, isLast: boolean): string {
  if (tool === SUBMIT_MOVE) return isLast ? 'play' : 'have a move rejected'
  if (!isKnownTool(tool)) return `call ${tool}`
  const name = toolName(tool)
  return name.charAt(0).toLowerCase() + name.slice(1)
}
