// PROTOTYPE helper: split the example Turn's real texts into GPT-4.1 mini's tokens (o200k_base),
// so the page shows true token boundaries and counts (research design 34.2). Writes data/tokens.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { encode, decode } from 'gpt-tokenizer/encoding/o200k_base';

const real = JSON.parse(readFileSync(new URL('./data/real-turn.json', import.meta.url), 'utf8'));
const h = real.harness;

const pieces = (text) => encode(text).map((id) => ({ id, text: decode([id]) }));

const out = {
  tokenizer: 'o200k_base (GPT-4.1 mini), read with gpt-tokenizer',
  turnMessage: pieces(h.turn_message),
  systemPromptCount: encode(h.system_prompt_sent).length,
  turnMessageCount: encode(h.turn_message).length,
  replies: Object.fromEntries(Object.entries(h.steps).map(([key, step]) => [key, pieces(step.reply)])),
  results: Object.fromEntries(
    Object.entries(h.steps)
      .filter(([, step]) => step.result_message)
      .map(([key, step]) => [key, encode(step.result_message).length]),
  ),
};
writeFileSync(new URL('./data/tokens.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('system prompt', out.systemPromptCount, 'turn message', out.turnMessageCount);
console.log(out.turnMessage.map((t) => JSON.stringify(t.text)).join(' '));
console.log(out.replies.list.map((t) => JSON.stringify(t.text)).join(' '));
console.log(out.results);
