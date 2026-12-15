import type { HarnessVersion, StartingValues } from '@/features/harness-versions'

const budget = {
  max_model_calls: 15,
  max_output_tokens: 8000,
  max_illegal_move_attempts: 3,
  max_malformed_tool_calls: 3,
  max_note_chars: 500,
}

export const v1: HarnessVersion = {
  id: '00000000-0000-4000-8000-000000000101',
  name: 'native-bare-v1',
  system_prompt: 'You are playing chess.\nThree illegal moves lose the game.',
  turn_message_template: 'Position (FEN): {fen}\nYou play {side_to_move}.',
  no_tool_call_reminder: 'Call the submit_move tool.',
  tool_set: 'bare',
  tools: ['submit_move'],
  tool_call_protocol: 'native',
  temperature: 1,
  reasoning_effort: null,
  turn_budget: budget,
  explanation_sentence_version: null,
  based_on_id: null,
  change_note: 'The first Harness version (Slice 1).',
  created_at: '2026-12-04T00:00:00Z',
}

export const v2: HarnessVersion = {
  ...v1,
  id: '00000000-0000-4000-8000-000000000102',
  name: 'native-bare-v2',
  system_prompt: 'You are playing chess.\nFive illegal moves lose the game.',
  turn_budget: { ...budget, max_illegal_move_attempts: 5 },
  based_on_id: v1.id,
  change_note: 'Raised the Illegal move attempt limit from 3 to 5.',
  created_at: '2026-12-06T09:30:00Z',
}

/** The starting values of a setup built from zero (`GET /api/harness-versions/starting-values`). */
export const startingValues: StartingValues = {
  name: 'new-setup-v1',
  system_prompt: 'You are playing a game of chess.\nChoose one legal move and submit it.',
  turn_message_template: 'Position (FEN): {fen}\nYou play {side_to_move}.',
  no_tool_call_reminder: 'You did not call a tool.',
  tools: ['submit_move'],
  tool_call_protocol: 'text',
  temperature: null,
  reasoning_effort: null,
  turn_budget: budget,
  explanation_sentence_version: null,
}
