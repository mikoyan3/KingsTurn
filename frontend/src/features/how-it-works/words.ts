// Every word of the "How it works" page (design 17.1), copied exactly from the reference words
// (docs/thesis/prototypes/how-it-works/reference/content.mjs; design 4 to 7). A Serbian version can
// be added beside this file. Numbers typed here are compared with the facts by a test (design 16.4:
// "the words agree with the facts" in HowItWorksPage.test.tsx); a number that the facts hold and the
// words do not type is filled in from them.
import type { CardId, StepId, WholeId } from './tour.ts'

/**
 * One of the six pieces (design 4.5): its piece and the whole's name, as the map names it. The lines
 * that say where it runs come with the labels in the picture.
 */
export interface WholeWords {
  piece: string
  name: string
}

export const WHOLES: Readonly<Record<WholeId, WholeWords>> = {
  position: { piece: 'Pawn', name: 'The position' },
  setup: { piece: 'Bishop', name: 'The AI setup' },
  model: { piece: 'Queen', name: 'The model' },
  tools: { piece: 'Knight', name: 'The tools' },
  rules: { piece: 'Rook', name: 'The rules and the record' },
  referee: { piece: 'King', name: 'The referee' },
}

/** A step's words (design 6). */
export interface StepWords {
  title: string
  caption: string
  changed: string
}

export const STEP_WORDS: Readonly<Record<StepId, StepWords>> = {
  'model-arrive': {
    title: 'The prompt arrives',
    caption:
      'The AI setup has sent two messages: its instructions with the tools on offer, and the turn message with the position. For the model they are one text.',
    changed: 'Nothing yet. This is exactly what the AI setup sends.',
  },
  'model-tokens': {
    title: 'Cut into tokens',
    caption:
      'The model does not read letters. A tokenizer cuts the text into tokens, pieces from a fixed list. The position falls apart into odd pieces: rn · 1 · q · k · bn.',
    changed:
      'The same text, now 711 tokens: 628 for the instructions and tools, 83 for the turn message.',
  },
  'model-weights': {
    title: 'Weighed in layers',
    caption:
      'Each token becomes a list of numbers. A layer multiplies them by its weights, numbers learned in training, and adds them up: new numbers. The next layer does the same with its own weights. This is how such models work in general: KingsTurn cannot see inside.',
    changed:
      'Nothing KingsTurn can read. Inside, every token is now a list of numbers, changed by each layer’s weights.',
  },
  'model-writing': {
    title: 'Written piece by piece',
    caption:
      'The answer is written one token at a time. Each new token is chosen from everything before it, and then becomes part of it.',
    changed: 'New text, written by the model: 26 tokens.',
  },
  'model-request': {
    title: 'A request, not a move',
    caption:
      'Its first answer asks for a tool: get_legal_moves. Writing stops at </tool_call>, because KingsTurn asked the provider to stop there.',
    changed: 'The answer is complete. It ends where the stop sequence </tool_call> begins.',
  },
}

/** The explanation of a part (design 4.3, 7.3). `tech` is said in `TECHNICAL` and built from the facts. */
export interface CardWords {
  eyebrow: string
  title: string
  runs: string
  what: string
  why: string
  how: string
}

export const CARDS: Readonly<Record<CardId, CardWords>> = {
  model: {
    eyebrow: 'Queen · the strongest piece',
    title: 'The model',
    runs: 'Microsoft Foundry, as the deployment gpt-4.1-mini. It is outside KingsTurn, which calls it over HTTPS.',
    what: 'A large language model: it reads text and writes text. Here it is GPT-4.1 mini, one of the models this app compares.',
    why: 'It is what the thesis compares: which models, with which AI setups, play legal and good chess.',
    how: 'KingsTurn sends every turn as a fresh conversation and reads only what comes back. It never looks inside the model, so everything the thesis says is about what goes in and what comes out.',
  },
  tokens: {
    eyebrow: 'Inside the Queen · 3.1',
    title: 'Cut into tokens',
    runs: 'Microsoft Foundry, with the model.',
    what: 'A tokenizer cuts the text into tokens: common pieces of text, each a number from a fixed list of about 200,000.',
    why: 'A model works on numbers. Tokens are how text becomes numbers.',
    how: 'The list was fixed before the model was trained, from ordinary text and not from chess. So the FEN is cut into pieces like rn · 1 · q · k · bn, and a single chess piece is often not a piece of its own.',
  },
  weights: {
    eyebrow: 'Inside the Queen · 3.2',
    title: 'Weighed in layers',
    runs: 'Microsoft Foundry, inside the model.',
    what: 'Each token becomes a list of numbers. A layer holds a table of weights: numbers fixed in training, the same for every game. Each new number is the token’s numbers multiplied by one column of weights and added up. The next layer does the same with its own weights, and in each layer every token also takes in the tokens before it.',
    why: 'The weights are what the model learned. Weighing the numbers layer after layer turns the text it was given into scores for what to write next.',
    how: 'This is how such models work in general. KingsTurn cannot see GPT-4.1 mini’s weights or how many layers it has, so the picture shows shades instead of numbers: 6 tokens and 8 numbers stand for many more.',
  },
  writing: {
    eyebrow: 'Inside the Queen · 3.3',
    title: 'Written piece by piece',
    runs: 'Microsoft Foundry, inside the model.',
    what: 'The model writes one token at a time. Each is chosen by its score, added to the text, and the next one is chosen with it included.',
    why: 'That is how such a model produces text. Nothing else comes out that KingsTurn could read.',
    how: 'KingsTurn asks the provider to stop at </tool_call>, so the answer ends with the request and the model cannot invent what the tool would say.',
  },
}

/** The words around the real texts in "Technical details" (design 7.3). */
export const TECHNICAL = {
  model: {
    /** What stands in the request for the system message, which the card does not repeat. */
    systemShortened: (characters: string, tokens: string) =>
      `… ${characters} characters, ${tokens} tokens …`,
    seed: '<the game’s seed>',
    temperature: 'No temperature is sent: this AI setup leaves it to the provider’s default.',
  },
  tokens: {
    sizes: (tokenizer: string, system: string, turn: string) =>
      `Tokenizer ${tokenizer}. System message ${system} tokens, turn message ${turn}. The provider adds a few more for the chat format.`,
  },
  weights: {
    general:
      'In general: token embeddings, then many blocks of self-attention and feed-forward layers, then a score for every token in the list. GPT-4.1 mini writes no reasoning before its answer. Its size and number of layers are not published.',
  },
  writing: {
    note: 'The words are invented for this page; the format and the token boundaries are real. Writing stops at </tool_call>, which the provider leaves out. KingsTurn adds it back, because the answer stopped there.',
  },
} as const

/** Words of the page itself: controls, headings, notes and messages. */
export const UI = {
  page: 'How it works',
  note: 'Illustrative turn. The model’s words are invented; every prompt, tool answer, limit and number is KingsTurn’s own.',
  panel: {
    carries: 'The point carries',
    changed: 'What this step changed',
    about: 'About this part',
  },
  controls: {
    previous: 'Previous',
    next: 'Next',
    reset: 'Reset',
    map: 'The six pieces',
    keys: '← → move the point · Esc closes',
    /** A bar of the map (design 4.2): "Pawn: the position, steps 1.0 to 1.3". */
    bar: (piece: string, name: string, first: string, last: string) =>
      `${piece}: ${name.charAt(0).toLowerCase()}${name.slice(1)}, steps ${first} to ${last}`,
  },
  card: {
    runs: 'Runs in',
    what: 'What it is',
    why: 'Why it exists',
    how: 'Why it is built this way',
    technical: 'Technical details',
    close: 'Close',
  },
  carries: {
    system: 'system message',
    user: 'turn message',
    model: 'the model’s answer',
    systemRest: '… then how to ask for a tool and the seven tools on offer: 628 tokens in all.',
    tokensBefore: '+ 628 tokens of instructions and tools before these',
    stopped: 'stopped here',
    /** The name of a row of token chips, for screen readers. */
    tokens: (count: number) => `${String(count)} tokens`,
  },
} as const
