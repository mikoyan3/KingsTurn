// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The scene's interface (design 17.2): what the page knows of the picture. Everything three.js lives
// behind it, in the scene's own chunk (`scene/`), which the page loads through `loadScene.ts`. This
// file holds no three.js object, so the page can import it up front. It is the whole interface of
// design 17.2 (ADR-0038), agreed before the scene was built: today's scene does not read or call all
// of it yet (`slow`, `lost`), and `setQuality` changes the plates only. The tickets of
// design 20 fill it in.
import type { ExampleTokens, ExampleTurn } from './facts'
import type { MoveClass } from '@/shared/api/contract.ts'
import type { Theme } from '@/shared/lib/theme.ts'
import type { CardId, How, Mode, StepId, WholeId } from './tour.ts'

/** The free area of design 10.1: what the panel, the card and the transport leave of the window. */
export interface Insets {
  left: number
  right: number
  top: number
  bottom: number
}

export interface SceneView {
  step: StepId
  mode: Mode
}

/**
 * The Queen's three stations (design 12.2), each named as the card that explains it. They have small
 * pills beside them: a label element in the scene's layer names its station with `data-station`, as
 * `data-whole` names a piece. A piece's label stands beside it, or centred under its foot where the
 * element also has `data-under-foot` (design 4.5).
 */
export const QUEEN_STATION_IDS = ['tokens', 'weights', 'writing'] as const
export type QueenStationId = (typeof QUEEN_STATION_IDS)[number]

/** Every other station is a plate, which carries its own title (design 12.3). */
export const PLATE_IDS = [
  'board',
  'fen',
  'message',
  'instructions',
  'asking',
  'toolsOffered',
  'prompt',
  'readable',
  'which',
  'facts',
  'legal',
  'refused',
  'moves',
  'recorded',
  'positions',
  'costs',
  'accuracy',
] as const
export type PlateId = (typeof PLATE_IDS)[number]

/** The work shown in the gaps of an opened piece. */
export type StationId = QueenStationId | PlateId

type Quality = 'full' | 'light'

/**
 * How far the opening sequence is (design 15), for what the page shows over the picture: the title card,
 * the picture without words, and the coming of the panel, the transport and the settings.
 */
export type OpeningPhase = 'title' | 'picture' | 'arrival'

/** A title and the note under it, on a plate. */
interface PlateWords {
  title: string
  note: string
}

/** The words on plates and stations; each piece brings its own (design 12, 17.1). */
export interface SceneWords {
  /** The Queen's weights station (design 12.2). */
  weights: {
    numbers: PlateWords
    /** `layer` counts up as the new numbers become the next layer's input. */
    weights: { title: (layer: number) => string; note: string }
    result: PlateWords
    /** The line under the three plates, and the muted one below it. */
    footer: PlateWords
  }
  /** The plates (design 12.3). Real texts on them come from the facts. */
  plates: {
    board: PlateWords & { movesLabel: string; toMove: string; foot: string }
    /** `fields`: what the five parts of the FEN after the pieces mean, in their order. */
    fen: PlateWords & { fields: readonly [string, string, string, string, string] }
    message: PlateWords & { foot: string }
    instructions: PlateWords & { foot: string }
    asking: PlateWords
    /** `describe` says in plain words what a tool does. */
    toolsOffered: PlateWords & { describe: (tool: string) => string }
    prompt: PlateWords & {
      system: string
      user: string
      /** The three parts of the system message, and what the turn message brings. */
      parts: { instructions: string; asking: string; tools: string }
      position: string
      tokens: (count: number) => string
      sum: string
      foot: string
    }
    readable: PlateWords & { checks: readonly [string, string, string]; foot: string }
    /** `describe` says in plain words what a tool does. */
    which: PlateWords & { describe: (tool: string) => string; foot: string }
    /** The two sources, the one that is never asked, and what comes out. */
    facts: PlateWords & {
      board: string
      rules: string
      engine: string
      never: string
      answer: string
    }
    legal: PlateWords & { checks: readonly [string, string, string] }
    /** `count` says how many of the tries that `limit` allows are used up. */
    refused: PlateWords & {
      tries: string
      counter: string
      count: (tries: number, limit: number) => string
      foot: string
    }
    moves: PlateWords & { movesLabel: string; status: string }
    /** `rows`: what the record holds, from the top down. */
    recorded: PlateWords & {
      rows: {
        move: string
        modelCalls: string
        toolCalls: string
        illegalTries: string
        unreadable: string
      }
      foot: string
    }
    /** `mate` names the top line of the evaluation. */
    positions: PlateWords & { mate: string }
    /** `classes`: the word on the badge of each class. */
    costs: PlateWords & {
      white: string
      black: string
      classes: Readonly<Record<MoveClass, string>>
    }
    accuracy: PlateWords & { white: string; black: string; foot: string }
  }
}

export interface SceneOptions {
  canvas: HTMLCanvasElement
  /** Holds one element per label; the page writes them, the scene only places and fades them. */
  labels: HTMLElement
  facts: ExampleTurn
  tokens: ExampleTokens
  words: SceneWords
  theme: Theme
  quality: Quality
  reducedMotion: boolean
  insets: Insets
  on: {
    /** A click on a part, or on nothing. */
    pick(card: CardId | null): void
    /** A click on a piece in the view of all six. */
    enter(whole: WholeId): void
    /** The part under the pointer and the pointer's place in the window, or `null` once it left. */
    hover(card: CardId | null, x: number, y: number): void
    /** Step 3.3: how many tokens are on the ribbon now. */
    written(tokens: number): void
    /** The picture has come to rest. */
    rest(view: SceneView): void
    /** Full quality is too slow on this machine. */
    slow(): void
    /** The graphics context went away and did not come back. */
    lost(): void
  }
}

export interface HowItWorksScene {
  /** travel: the point goes there (Next). settle: ease to the final state (Previous, map, views). jump: at once (address). */
  show(view: SceneView, how: How): void
  /**
   * Plays the opening sequence, which ends at rest on the first step. It begins with the title and tells
   * `report` each later phase, and `null` once it is over. Returns a function that skips it: the first step
   * shows at once and nothing more is reported. Reduced motion, once switched on, does the same.
   * `titleShownFor`: how many seconds the reader has seen the title already, while the scene was made.
   */
  open(report: (phase: OpeningPhase | null) => void, titleShownFor: number): () => void
  setTheme(theme: Theme): void
  setQuality(quality: Quality): void
  setReducedMotion(on: boolean): void
  setInsets(insets: Insets): void
  dispose(): void
}

export type CreateScene = (options: SceneOptions) => HowItWorksScene

/**
 * What the factory throws when the browser cannot draw the picture at all (no WebGL 2): the page
 * then says so, instead of "stopped working" (design 3.5). The check lives behind the factory, so
 * a fake factory in a test draws a picture where jsdom could not (#296).
 */
export class SceneUnsupportedError extends Error {
  constructor() {
    super('This browser has no WebGL 2.')
    this.name = 'SceneUnsupportedError'
  }
}
