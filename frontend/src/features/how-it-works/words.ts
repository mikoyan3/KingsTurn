// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// Every word of the "How it works" page (design 17.1), copied exactly from the reference words
// (docs/thesis/prototypes/how-it-works/reference/content.mjs; design 4 to 7). It is one file, however
// long, so that a Serbian version can be added beside it. Numbers typed here are compared with the
// facts by a test (design 16.4: "the words agree with the facts" in words.test.ts); a number that the
// facts hold and the words do not type is filled in from them.
import { SUBMIT_MOVE, toolName } from '@/shared/lib/toolNames.ts'
import type { SceneWords } from './sceneContract.ts'
import type { CardId, StepId, WholeId } from './tour.ts'

/**
 * One of the six pieces (design 4.5): its piece and the whole's name, as the map names it, and the
 * two lines of its label in the picture that say where it runs.
 */
export interface WholeWords {
  piece: string
  name: string
  runs: readonly [string, string]
}

export const WHOLES: Readonly<Record<WholeId, WholeWords>> = {
  position: {
    piece: 'Pawn',
    name: 'The position',
    runs: ['Runs in the game runner,', 'with python-chess'],
  },
  setup: {
    piece: 'Bishop',
    name: 'The AI setup',
    runs: ['Runs in the agent loop,', 'inside the game runner'],
  },
  model: {
    piece: 'Queen',
    name: 'The model',
    runs: ['Runs in Microsoft Foundry,', 'deployment gpt-4.1-mini'],
  },
  tools: {
    piece: 'Knight',
    name: 'The tools',
    runs: ['Runs in KingsTurn’s MCP server,', 'inside the game runner'],
  },
  rules: {
    piece: 'Rook',
    name: 'The rules and the record',
    runs: ['Runs in the game runner,', 'stored in PostgreSQL'],
  },
  referee: {
    piece: 'King',
    name: 'The referee',
    runs: ['Runs in Stockfish 15.1,', 'started after the game'],
  },
}

/** A step's words (design 6). */
export interface StepWords {
  title: string
  caption: string
  changed: string
}

export const STEP_WORDS: Readonly<Record<StepId, StepWords>> = {
  'position-start': {
    title: 'A turn begins',
    caption:
      'It is White’s fifth move. KingsTurn’s game runner, the program that plays the games, asks White’s player for a move: GPT-4.1 mini with one AI setup.',
    changed: 'Nothing is written yet. The point starts here.',
  },
  'position-board': {
    title: 'The board',
    caption:
      'The game is a board in the program’s memory, with every move played so far. The model never sees this board: KingsTurn gives it text only.',
    changed: 'Nothing: this is the position as the game runner holds it.',
  },
  'position-fen': {
    title: 'One line of text',
    caption:
      'So the board becomes one line, called a FEN: the eight ranks from Black’s side down, then whose move it is, castling, en passant and two counters.',
    changed: 'The board is now one line of 70 characters.',
  },
  'position-message': {
    title: 'The turn message',
    caption:
      'The AI setup has a template with four blanks: the FEN, the side, the move number and the opponent’s last move. Filled in, it is all the model is told about the position before it asks for anything.',
    changed: 'Four blanks are filled. The turn message is ready.',
  },
  'setup-arrive': {
    title: 'The message reaches the AI setup',
    caption:
      'An AI setup is everything around the model that shapes how it plays: what it is told, which tools it may use, and its limits. The thesis calls it the harness.',
    changed: 'Nothing: the turn message has only moved.',
  },
  'setup-instructions': {
    title: 'Instructions',
    caption:
      'First come the instructions: what the game is and what to do. This setup uses KingsTurn’s neutral starting text, with no chess advice in it.',
    changed: 'The prompt now begins with three sentences of instructions.',
  },
  'setup-asking': {
    title: 'How to ask for a tool',
    caption:
      'A model can only write. To act, it writes a request in a fixed form, between <tool_call> tags, and KingsTurn reads it. These words teach it that form.',
    changed: 'The prompt now says how to ask.',
  },
  'setup-tools': {
    title: 'The tools on offer',
    caption:
      'Then the tools this setup offers, each with what it does and what it needs. This one offers seven: six to look and to test, and one that plays a move.',
    changed: 'Seven tools are described. The system message is complete.',
  },
  'setup-prompt': {
    title: 'One prompt',
    caption:
      'Instructions, the way to ask, the tools and the turn message go out together as one prompt. A prompt is everything a model gets: what is not in it does not exist for the model.',
    changed: 'Two messages became one prompt of 711 tokens, the pieces a model reads (step 3.1).',
  },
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
  'tools-arrive': {
    title: 'The answer reaches the tools',
    caption:
      'The model’s answer comes back to KingsTurn as text. It asks for something, so before anything happens the request has to be read.',
    changed: 'Nothing: the answer arrives exactly as the model wrote it.',
  },
  'tools-readable': {
    title: 'Is it readable?',
    caption:
      'KingsTurn looks for one request between the tags and reads it strictly: a name and its arguments, nothing else. It never guesses what the model may have meant.',
    changed: 'The text became a request: get_legal_moves, with no arguments.',
  },
  'tools-which': {
    title: 'Which tool?',
    caption:
      'The name must be one of the tools this setup offers. It is, so that tool runs. Any other name is refused, with the list of tools on offer.',
    changed: 'The request is now in the hands of one tool.',
  },
  'tools-facts': {
    title: 'Where the facts come from',
    caption:
      'The tool answers from two things only: the rules of chess and the board of this game. It never asks a chess engine, so it can say which moves are legal but not which one is good.',
    changed: 'A new text, written by KingsTurn: the 35 legal moves, sorted by name.',
  },
  'tools-answer': {
    title: 'The answer goes back',
    caption:
      'The tool’s answer is added to the conversation, and the whole conversation goes to the model again. It is blue once more: text on its way to the model.',
    changed: 'The conversation grew from 2 messages to 4.',
  },
  'tools-again': {
    title: 'The model again',
    caption:
      'The model keeps nothing between two answers. It reads everything from the start, the 35 moves included, and writes its next request: to test one move, Nxe5.',
    changed: 'The model read 4 messages, 867 tokens, and wrote a second request.',
  },
  'tools-try': {
    title: 'Testing a move',
    caption:
      'try_move plays Nxe5 on a copy of the board and says what follows: the new position, that Black is not in check, and Black’s 38 legal replies. Facts again, no opinion.',
    changed: 'Facts about the position after Nxe5. The game’s own board has not changed.',
  },
  'tools-decision': {
    title: 'The decision',
    caption:
      'The model reads everything once more and decides. It asks for submit_move with Nxe5: the tool that plays a move.',
    changed: 'The model read 6 messages, 1,121 tokens, and wrote its move.',
  },
  'rules-arrive': {
    title: 'Still only text',
    caption:
      'Nxe5 is four characters the model wrote. No piece has moved. Submitting a move is a tool too, and that tool hands the text to the rules.',
    changed: 'Nothing: the text arrives as the model wrote it.',
  },
  'rules-legal': {
    title: 'Is it legal?',
    caption:
      'The rules read the text as a move and look for it among the legal ones. A knight takes on e5: that is one of White’s 35 legal moves, so it is accepted.',
    changed: 'The text became a move: from f3 to e5.',
  },
  'rules-refused': {
    title: 'If it is not legal',
    caption:
      'An illegal try is refused, and the reason goes back to the model, which may try again. The third illegal try in one turn loses the game.',
    changed: 'Nothing here: Nxe5 was legal. The example is Black’s, later in the same game.',
  },
  'rules-moves': {
    title: 'The piece moves',
    caption:
      'Only now does the board change: the knight lands on e5 and the pawn there is gone. The game runner checks whether the game is over. It is not.',
    changed: 'The board. It is now Black’s move.',
  },
  'rules-recorded': {
    title: 'Everything is recorded',
    caption:
      'The whole turn is stored: every message, every request and answer, and the move. This record is what the thesis studies. Then Black’s turn begins, at the Pawn again.',
    changed: 'One turn is stored: 3 model calls, 3 tool calls, 1 move.',
  },
  'referee-asleep': {
    title: 'Asleep until the game is over',
    caption:
      'While the game is played, the referee does nothing. Turn after turn goes by until the game ends, here by checkmate on move 7. Only then does it wake.',
    changed: 'The game is over: White won. The referee wakes.',
  },
  'referee-positions': {
    title: 'Every position is checked',
    caption:
      'Stockfish, a chess engine far stronger than any model here, looks at each position of the game. It says who stands better, by how much, and which move is best.',
    changed: 'Every position has an evaluation.',
  },
  'referee-costs': {
    title: 'What each move cost',
    caption:
      'A move’s cost is how much of its side’s winning chances it gave away. From that comes its class, from great to blunder: Nxe5 was the best move, Bxd1 a blunder.',
    changed: 'Every move has a cost and a class.',
  },
  'referee-accuracy': {
    title: 'Accuracy, which no player hears',
    caption:
      'Each side’s accuracy is the average over its moves. It is stored for the thesis. The players are never told, so it cannot change how they play.',
    changed: 'The evaluation is stored. This is where the journey of one decision ends.',
  },
}

/** The explanation of a part (design 4.3, 7.3); its technical details are `TECHNICAL` and the facts. */
export interface CardWords {
  eyebrow: string
  title: string
  runs: string
  what: string
  why: string
  how: string
}

export const CARDS: Readonly<Record<CardId, CardWords>> = {
  position: {
    eyebrow: 'Pawn · every turn starts small',
    title: 'The position',
    runs: 'The game runner, with python-chess (a library that knows the rules of chess).',
    what: 'The start of every turn: the program takes the board, turns it into one line of text and puts that line into the turn message.',
    why: 'KingsTurn speaks to its models in text only. Whatever a model should know about the game has to be written down for it.',
    how: 'The message is short on purpose. If it already held the legal moves and the whole history, there would be no reason to use a tool, and no tool use to study.',
  },
  board: {
    eyebrow: 'Inside the Pawn · 1.1',
    title: 'The board',
    runs: 'The game runner, with python-chess.',
    what: 'The game as KingsTurn holds it: the position and every move that led to it.',
    why: 'The tools, the rules and the game runner all work on this one board, so they can never disagree.',
    how: 'KingsTurn builds it by playing the stored moves in order, so any game can be replayed exactly.',
  },
  fen: {
    eyebrow: 'Inside the Pawn · 1.2',
    title: 'One line of text',
    runs: 'The game runner, with python-chess.',
    what: 'A FEN, the usual way to write a chess position as text. Capital letters are White’s pieces, small letters Black’s, and a digit counts empty squares.',
    why: 'It says everything about the position in 70 characters.',
    how: 'Every chess program reads it, and models have seen it in their training texts. For a model it is still only characters, as step 3.1 shows.',
  },
  message: {
    eyebrow: 'Inside the Pawn · 1.3',
    title: 'The turn message',
    runs: 'The game runner, with the template of the AI setup.',
    what: 'The message that opens a turn. It gives the position, the side to play, the move number and the opponent’s last move.',
    why: 'Every turn starts a new conversation, so the model has to be told where the game stands.',
    how: 'The template belongs to the AI setup, so two setups can describe the same position in different words and the difference can be measured.',
  },
  setup: {
    eyebrow: 'Bishop · the adviser',
    title: 'The AI setup',
    runs: 'The agent loop, inside the game runner. The setup itself is stored in PostgreSQL.',
    what: 'Everything around a model that shapes how it plays: its instructions, the way it asks for tools, the tools, its settings and its limits. The thesis calls it the harness.',
    why: 'The same model plays differently with a different setup. That difference is one of the questions of the thesis.',
    how: 'A setup never changes once a game has used it. A change makes a new version, so every result can be traced to the exact words the model was given.',
  },
  instructions: {
    eyebrow: 'Inside the Bishop · 2.1',
    title: 'Instructions',
    runs: 'The agent loop, from the stored AI setup.',
    what: 'The first text the model reads in every call. It says what the game is and what to do.',
    why: 'Without it the model would see a position and not know what is wanted.',
    how: 'This is KingsTurn’s neutral starting text. It holds no strategy, so the model’s own chess is measured and not the advice.',
  },
  asking: {
    eyebrow: 'Inside the Bishop · 2.2',
    title: 'How to ask for a tool',
    runs: 'The agent loop, which adds it after the instructions.',
    what: 'The rule for asking: one request per answer, written between <tool_call> tags, with nothing after it.',
    why: 'A model can only write text. The form turns some of that text into a request a program can act on.',
    how: 'Providers have their own ways to call tools, and not every model offers them equally. One written rule treats all models alike.',
  },
  toolsOffered: {
    eyebrow: 'Inside the Bishop · 2.3',
    title: 'The tools on offer',
    runs: 'The agent loop; the descriptions come from KingsTurn’s MCP server.',
    what: 'A list of the tools this setup offers. Each has a name, a description and the arguments it needs.',
    why: 'A model can only ask for what it knows about.',
    how: 'The list is read from the same server that runs the tools, so what the model is told is always what will happen.',
  },
  prompt: {
    eyebrow: 'Inside the Bishop · 2.4',
    title: 'One prompt',
    runs: 'The agent loop.',
    what: 'All the text a model gets: here a system message with the instructions, the way to ask and the tools, and the turn message.',
    why: 'It is the only thing that tells a model what to do. A model has no other memory of this game.',
    how: 'Every turn starts from a fresh prompt. That keeps long games from costing more and more, and any turn can be repeated on its own.',
  },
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
  tools: {
    eyebrow: 'Knight · it jumps out and comes back',
    title: 'The tools',
    runs: 'KingsTurn’s MCP server, started for each turn inside the game runner.',
    what: 'What a model can ask for during its turn: see the board, list legal moves, test a move, and at the end play one.',
    why: 'A model cannot check anything by itself. Tools let it ask, and the thesis studies whether and how it does.',
    how: 'One rule holds for all of them: a tool may say only what follows from the rules of chess and this game. If a tool could say which move is good, the thesis would measure the chess engine and not the model.',
  },
  readable: {
    eyebrow: 'Inside the Knight · 4.1',
    title: 'Is it readable?',
    runs: 'The agent loop, inside the game runner.',
    what: 'The check that the answer holds one request in exactly the right form.',
    why: 'A program can only act on a request it can read without doubt.',
    how: 'It is strict on purpose. Repairing a broken request would quietly help weaker models. A request that cannot be read is answered with the reason, and the third one in a turn loses the game.',
  },
  which: {
    eyebrow: 'Inside the Knight · 4.2',
    title: 'Which tool?',
    runs: 'KingsTurn’s MCP server, inside the game runner.',
    what: 'The name in the request is looked up among the tools this setup offers, and that tool is run.',
    why: 'A player may use only the tools of its own setup. Otherwise two setups could not be compared.',
    how: 'MCP is a common way to offer tools to models. KingsTurn runs it inside its own program, so the description a model reads and the code that answers it come from one place.',
  },
  facts: {
    eyebrow: 'Inside the Knight · 4.3',
    title: 'Where the facts come from',
    runs: 'KingsTurn’s MCP server, with python-chess.',
    what: 'The tool works its answer out from the board of this game and the rules of chess.',
    why: 'The model should get facts and do the thinking itself.',
    how: 'The moves are sorted by name, so their order gives nothing away. Stockfish is kept for the referee and is never a tool.',
  },
  loop: {
    eyebrow: 'Between the Queen and the Knight',
    title: 'Ask, answer, ask again',
    runs: 'The agent loop, inside the game runner.',
    what: 'The round that makes up a turn: the model answers, the tool it asked for runs, the result goes back, and the model answers again, until it submits a legal move.',
    why: 'One question is rarely enough. This round is also what the word “agent” means here: a model that can act and see what came of it.',
    how: 'The model remembers nothing between two answers, so the whole conversation is sent every time and grows with every round. A turn may use at most 15 model calls.',
  },
  rules: {
    eyebrow: 'Rook · a castle gate',
    title: 'The rules and the record',
    runs: 'The game runner, with python-chess. The record is stored in PostgreSQL.',
    what: 'Where a written move is checked, played on the board and stored with everything that led to it.',
    why: 'Only legal moves may pass, and what is not recorded cannot be studied.',
    how: 'The same rules answer the tools and guard the board, so a move that a tool calls legal is always accepted.',
  },
  legal: {
    eyebrow: 'Inside the Rook · 5.1',
    title: 'Is it legal?',
    runs: 'The rules, inside the game runner.',
    what: 'The text is read as a chess move, in either of the two usual ways to write one: Nxe5 or f3e5. It must name a legal move in this position.',
    why: 'This is where text becomes a move. Up to here the model has only written.',
    how: 'A move with a wrong capture or check sign is still played, because it is clear which move is meant, but the slip is recorded: it shows that the model misread the board.',
  },
  refused: {
    eyebrow: 'Inside the Rook · 5.2',
    title: 'If it is not legal',
    runs: 'The rules, and the limits of the AI setup.',
    what: 'The model is told why its move is not possible, and may try again.',
    why: 'How often a model tries something illegal shows how well it understands the position. The thesis counts every try.',
    how: 'The reason says what is wrong and never what would be right. The limit is part of the AI setup: three in this one. At the limit the turn ends without a move and the game is lost.',
  },
  moves: {
    eyebrow: 'Inside the Rook · 5.3',
    title: 'The piece moves',
    runs: 'The game runner.',
    what: 'The accepted move is played on the board, and the program checks whether the game has ended.',
    why: 'The next turn has to start from the new position.',
    how: 'A game ends by the rules: checkmate, stalemate, too few pieces to win, the same position three times, or fifty moves without a capture or a pawn move.',
  },
  recorded: {
    eyebrow: 'Inside the Rook · 5.4',
    title: 'Everything is recorded',
    runs: 'The game runner, writing to PostgreSQL.',
    what: 'One record per turn: every text sent to the model, every answer, every tool call with its result, the time it took, what it cost, and the move.',
    why: 'It is the data of the thesis. Every number in the app is worked out from these records.',
    how: 'A turn is stored as soon as it ends, so a game can be followed while it is still being played.',
  },
  referee: {
    eyebrow: 'King · it wakes when the game is over',
    title: 'The referee',
    runs: 'Stockfish 15.1, started by KingsTurn when a game has ended.',
    what: 'A chess engine that judges every move of a finished game.',
    why: 'Who won says little: a game can be won by playing badly against someone worse. The referee says how well each side played.',
    how: 'It is never a player and never a tool, and it starts only after the last move, so nothing it finds can reach the players.',
  },
  positions: {
    eyebrow: 'Inside the King · 6.1',
    title: 'Every position is checked',
    runs: 'Stockfish 15.1.',
    what: 'For each position the engine says who stands better and by how much, and names its two best moves.',
    why: 'A move can only be judged against what was possible.',
    how: 'It always looks at one million positions and starts fresh each time, so the same game gets the same judgement on any computer.',
  },
  costs: {
    eyebrow: 'Inside the King · 6.2',
    title: 'What each move cost',
    runs: 'KingsTurn, from the engine’s evaluations.',
    what: 'The evaluation before and after a move is turned into winning chances. What the move lost is its cost, and the cost gives its class.',
    why: 'Losing a pawn matters in an equal game and hardly at all in one that is already won. Winning chances take that into account.',
    how: 'The limits are those of Lichess: an inaccuracy from 0.10, a mistake from 0.20, a blunder from 0.30. The engine’s own first choice is always best, and great when every other move was clearly worse.',
  },
  accuracy: {
    eyebrow: 'Inside the King · 6.3',
    title: 'Accuracy, which no player hears',
    runs: 'KingsTurn. The result is stored in PostgreSQL.',
    what: 'One number per side, from 0 to 100: the average accuracy of its moves.',
    why: 'It makes games, models and AI setups comparable.',
    how: 'A judgement is stored with the engine’s name and settings and is never changed. Judging a game again adds a second one.',
  },
  channel: {
    eyebrow: 'Between the pieces',
    title: 'A channel',
    runs: 'Inside the game runner, or over HTTPS between KingsTurn and Microsoft Foundry.',
    what: 'The way a text takes from one part of the system to the next.',
    why: 'It shows the order in which things happen.',
    how: 'The colour says who wrote the text: blue is text on its way to the model, orange is text the model wrote, green belongs to the referee.',
  },
  point: {
    eyebrow: 'The point of light',
    title: 'One decision',
    runs: 'Wherever it is right now.',
    what: 'The text of this one turn, followed from the board to the referee.',
    why: 'Following one thing from start to finish is the simplest way to see how the parts work together.',
    how: 'What it carries is always shown as real text in the panel on the left.',
  },
}

/** The words around the real texts in "Technical details" (design 7.3). */
export const TECHNICAL = {
  board: {
    ply: (ply: number, side: string) => `Ply ${String(ply)}, ${side} to move`,
  },
  fen: {
    /** The table's two columns, and the meaning of each of the six fields, in order. */
    value: 'Value',
    meaning: 'Meaning',
    fields: [
      'pieces',
      'side to move',
      'castling',
      'en passant',
      'half-moves since a capture or pawn move',
      'move number',
    ],
  },
  setup: {
    protocol: 'Tool-call protocol',
    tools: 'Tools',
    modelCalls: 'Model calls per turn',
    outputTokens: 'Output tokens per call',
    illegalTries: 'Illegal tries',
    malformedCalls: 'Unreadable requests',
    temperature: 'Temperature',
    stop: 'Stop sequence',
    atMost: (limit: string) => `at most ${limit}`,
    noTemperature: 'none sent (the provider’s default)',
    thesis:
      'In the thesis: Harness version, Turn budget, Illegal move attempt, Malformed tool call.',
  },
  prompt: {
    characters: (characters: string) => `${characters} characters`,
  },
  tools: {
    modelCall: 'Model call',
    tool: 'Tool',
    arguments: 'Arguments',
    answer: 'First line of the answer',
  },
  readable: {
    broken: 'A broken request',
    answered: 'What it is answered',
    limit: 'Three unreadable requests in one turn lose the game.',
  },
  which: {
    request: 'The request',
    offered: 'The tools on offer',
    unknown: (name: string) => `A name that is not on offer, ${name}`,
  },
  facts: {
    note: 'No tool ever reports what a chess engine thinks (decision record 0009).',
  },
  loop: {
    modelCall: 'Model call',
    messages: 'Messages sent',
    sent: 'Tokens sent',
    written: 'Tokens written',
    asked: 'What it asked for',
  },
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
  legal: {
    written: 'Written as',
    coordinates: 'As coordinates',
    capture: 'Capture sign',
    check: 'Check sign',
    right: 'right',
    wrong: 'wrong',
    notNeeded: 'none needed',
  },
  refused: {
    request: 'The request',
    answered: 'What it is answered',
    kind: 'Its kind',
    only: (move: string) => `The only legal move there is ${move}.`,
    legalMoves: (moves: string) => `The legal moves there are ${moves}.`,
  },
  moves: {
    notOver: 'Game over: no',
  },
  recorded: {
    ply: 'Ply',
    side: 'Side',
    outcome: 'Outcome',
    move: 'move',
    moveName: 'Move',
    modelCalls: 'Model calls',
    toolCalls: 'Tool calls',
    allReadable: (count: string) => `${count}, all readable`,
    someUnreadable: (count: string, unreadable: string) => `${count}, ${unreadable} unreadable`,
    illegalTries: 'Illegal tries',
  },
  referee: {
    engine: 'Engine',
    nodes: 'Positions searched',
    memory: 'Memory',
    megabytes: (size: string) => `${size} MB`,
    threads: 'Threads',
    lines: 'Best lines',
  },
  /** The columns of the referee's tables (design 6.7, 7.3). */
  columns: {
    move: 'Move',
    evaluation: 'Evaluation before',
    best: 'Best move',
    second: 'Second best',
    cost: 'Cost',
    class: 'Class',
    chancesBefore: 'Chances before',
    chancesAfter: 'Chances after',
    accuracy: 'Accuracy',
  },
  costs: {
    limits: 'Inaccuracy from 0.10, mistake from 0.20, blunder from 0.30.',
  },
  accuracy: {
    loss: 'Average centipawn loss',
    lossOf: (white: string, black: string) => `${white} and ${black}`,
    engine: 'Engine',
    settings: 'Settings',
    settingsOf: (nodes: string, memory: string, threads: string, lines: string) =>
      `${nodes} positions, ${memory} MB, ${threads} thread${threads === '1' ? '' : 's'}, ${lines} best lines`,
  },
  /** What each colour of the data means. */
  channel: {
    blue: 'text on its way to the model',
    orange: 'text the model wrote',
    green: 'the referee',
  },
} as const

/** The three parts of the system message (design 6.3), in the panel and on the plate `prompt`. */
const SYSTEM_PARTS = {
  instructions: 'Instructions',
  asking: 'How to ask',
  tools: 'Seven tools',
} as const

/** A number of tokens, in the panel and on the plate `prompt`. */
const tokensOf = (count: number): string => `${String(count)} tokens`

/** The record of the turn (design 6.6, step 5.4), in the panel and on the plate `recorded`. */
const RECORD_ROWS = {
  move: 'Move',
  modelCalls: 'Model calls',
  toolCalls: 'Tool calls',
  illegalTries: 'Illegal tries',
  unreadable: 'Unreadable requests',
} as const

/** The words the scene draws on its plates and stations (design 12). */
export const SCENE_WORDS: SceneWords = {
  plates: {
    board: {
      title: 'The board',
      note: 'as the game runner holds it',
      movesLabel: 'Moves so far',
      toMove: 'White to move',
      foot: 'The model never sees this board. It gets text only.',
    },
    fen: {
      title: 'The board as one line of text',
      note: 'rank by rank, from Black’s side down',
      fields: [
        'White to move',
        'who may still castle',
        'no en passant',
        'moves since a capture or pawn move',
        'move number',
      ],
    },
    message: {
      title: 'The turn message',
      note: 'a template with four blanks, filled in',
      foot: 'Another AI setup may say the same thing in other words.',
    },
    instructions: {
      title: 'Instructions',
      note: 'the first text the model reads',
      foot: 'Neutral on purpose: no strategy and no advice.',
    },
    asking: {
      title: 'How to ask for a tool',
      note: 'added after the instructions, word for word',
    },
    toolsOffered: {
      title: 'The tools on offer',
      note: 'seven in this AI setup',
      describe: (tool) =>
        tool === SUBMIT_MOVE ? `${toolName(tool)}: this ends the turn` : toolName(tool),
    },
    prompt: {
      title: 'One prompt',
      note: 'two messages, sent together',
      system: 'System message',
      user: 'Turn message',
      parts: SYSTEM_PARTS,
      position: 'The position',
      tokens: tokensOf,
      sum: '711 tokens: everything the model gets',
      foot: 'What is not in the prompt does not exist for the model.',
    },
    readable: {
      title: 'Is the request readable?',
      note: 'read strictly: KingsTurn never guesses',
      checks: ['one request between the tags', 'valid JSON', 'a name and arguments, nothing else'],
      foot: 'If not, the model is told why. The third time in one turn loses the game.',
    },
    which: {
      title: 'Which tool?',
      note: 'it must be one of the seven on offer',
      describe: toolName,
      foot: 'Run by KingsTurn’s MCP server, started for this turn.',
    },
    facts: {
      title: 'Where the facts come from',
      note: 'two sources, and one that is never asked',
      board: 'this game’s board',
      rules: 'the rules of chess',
      engine: 'a chess engine',
      never: 'never asked',
      answer: 'The answer',
    },
    legal: {
      title: 'Is it legal?',
      note: 'the rules read the text as a move',
      checks: [
        'a knight that takes on e5',
        'one of White’s 35 legal moves',
        'the capture sign is right: a pawn stands there',
      ],
    },
    refused: {
      title: 'If it is not legal',
      note: 'Black’s 6th move, later in the same game',
      tries: 'Black tries',
      counter: 'Illegal tries in one turn',
      count: (tries, limit) => `${String(tries)} of ${String(limit)}`,
      foot: 'The third one loses the game.',
    },
    moves: {
      title: 'The piece moves',
      note: 'only now does the board change',
      movesLabel: 'Moves so far',
      status: 'Not over yet: Black to move',
    },
    recorded: {
      title: 'Everything is recorded',
      note: 'one record per turn',
      rows: RECORD_ROWS,
      foot: 'Also stored: every text sent and received, the time and the cost.',
    },
    positions: {
      title: 'Every position is checked',
      note: 'by Stockfish 15.1, one million positions each',
      mate: 'White mates',
    },
    costs: {
      title: 'What each move cost',
      note: 'winning chances lost, and the class of the move',
      white: 'White',
      black: 'Black',
      classes: {
        great: 'Great',
        best: 'Best',
        good: 'Good',
        inaccuracy: 'Inaccuracy',
        mistake: 'Mistake',
        blunder: 'Blunder',
      },
    },
    accuracy: {
      title: 'Accuracy',
      note: 'the average of each side’s moves, from 0 to 100',
      white: 'White',
      black: 'Black',
      foot: 'Stored for the thesis. No player ever hears it.',
    },
  },
  weights: {
    numbers: { title: 'Token numbers', note: 'the last 6 tokens, 8 numbers each' },
    weights: {
      title: (layer) => `Weights · layer ${String(layer)}`,
      note: 'learned in training, never changed',
    },
    result: { title: 'New numbers', note: 'numbers × weights, added up' },
    footer: {
      title: 'Then the next layer, with its own weights, and the next.',
      note: 'Shades, not real values: KingsTurn cannot see GPT-4.1 mini’s weights.',
    },
  },
}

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
    lookInside: 'Look inside',
    closeInside: 'Close the piece',
    all: 'All six pieces',
    back: 'Back to the tour',
    reset: 'Reset',
    map: 'The six pieces',
    keys: '← → move the point · Esc closes',
    /** A bar of the map (design 4.2): "Pawn: the position, steps 1.0 to 1.3". */
    bar: (piece: string, name: string, first: string, last: string) =>
      `${piece}: ${name.charAt(0).toLowerCase()}${name.slice(1)}, steps ${first} to ${last}`,
  },
  /** The settings' pills (design 4.4), and what is said when the page itself changes the quality (14.1). */
  settings: {
    name: 'Settings',
    full: 'Full quality',
    light: 'Lighter mode',
    slow: 'Lighter mode is on: full quality was too slow on this graphics card.',
    motionOff: 'Reduced motion: off',
    motionOn: 'Reduced motion: on',
  },
  /** The title card of the opening sequence (design 15). */
  opening: {
    kicker: 'KingsTurn · How it works',
    title: 'Follow one decision',
    sub: 'from a position on the board to a move, and to the engine that judges it.',
    skip: 'Any key to skip',
  },
  /** The line above the panel in the text-only layout, one per reason (design 3.5). */
  textOnly: {
    noWebgl: 'This browser cannot draw the 3D picture, so the page shows the text only.',
    small:
      'The 3D picture needs a window of at least 1024 × 640 pixels. The text tells the same story.',
    lost: 'The 3D picture stopped working. Reload the page to try again.',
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
    tool: 'the tool’s answer',
    fen: 'FEN',
    toMove: 'White to move, move 5',
    toolName: 'Tool',
    arguments: 'Arguments',
    none: 'none',
    parts: SYSTEM_PARTS,
    /** A message's role with its size: "system message · 628 tokens". */
    sized: (role: string, tokens: string) => `${role} · ${tokens} tokens`,
    /** The name of a conversation's list of folded messages, for screen readers: "4 messages". */
    messages: (count: number) => `${String(count)} messages`,
    /** What the messages of a model call add up to: "867 tokens". */
    total: (tokens: string) => `${tokens} tokens`,
    systemRest: '… then how to ask for a tool and the seven tools on offer: 628 tokens in all.',
    tokensBefore: '+ 628 tokens of instructions and tools before these',
    stopped: 'stopped here',
    /** The name of a row of token chips, for screen readers. */
    tokens: tokensOf,
    notSent: 'The turn ends here, so the model never reads this.',
    example: 'An example from Black’s 6th move',
    move: 'Move',
    result: '1-0, checkmate',
    judged: 'Judged by Stockfish 15.1, one million positions each',
    record: RECORD_ROWS,
    white: 'White',
    black: 'Black',
    /** An Evaluation that ends in mate, from White's side (design 6.7): "mate in 2". */
    mateIn: (moves: number) => `mate in ${String(moves)}`,
  },
} as const
