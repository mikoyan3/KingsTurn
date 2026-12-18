// REFERENCE: a working draft of the token script of the "How it works" page
// (docs/thesis/how-it-works-page.md, section 16). Splits the example Turn's real texts into GPT-4.1
// mini's tokens (o200k_base). Reads data/real-turn.json and writes data/tokens.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { encode, decode } from 'gpt-tokenizer/encoding/o200k_base';

const real = JSON.parse(readFileSync(new URL('./data/real-turn.json', import.meta.url), 'utf8'));
const h = real.harness;

const pieces = (text) => encode(text).map((id) => ({ id, text: decode([id]) }));
const count = (text) => encode(text).length;

const out = {
  tokenizer: 'o200k_base (GPT-4.1 mini), read with gpt-tokenizer',
  turnMessage: pieces(h.turn_message),
  fen: pieces(real.pawn.situation.fen),
  systemPromptCount: count(h.system_prompt_sent),
  turnMessageCount: count(h.turn_message),
  instructionsCount: count(h.system_prompt_stored),
  protocolCount: count(h.instructions),
  toolsCount: count(h.system_prompt_sent.slice(h.system_prompt_sent.indexOf('Available tools:'))),
  replies: Object.fromEntries(Object.entries(h.steps).map(([key, step]) => [key, pieces(step.reply)])),
  results: Object.fromEntries(
    Object.entries(h.steps)
      .filter(([, step]) => step.result_message)
      .map(([key, step]) => [key, count(step.result_message)]),
  ),
  // What each model call of the Turn sends, counted over the messages' text (the Provider adds a
  // few tokens per message for the chat format, so these are slightly low).
  calls: real.loop.calls.map((c) => ({ sequence: c.sequence, messages: c.messages.length, tokens: c.messages.reduce((a, m) => a + count(m.content), 0) })),
};
writeFileSync(new URL('./data/tokens.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('system', out.systemPromptCount, 'turn', out.turnMessageCount, 'instructions', out.instructionsCount, 'protocol', out.protocolCount);
console.log('calls', out.calls);
console.log('fen', out.fen.map((t) => JSON.stringify(t.text)).join(' '));
