// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The one thing the page's tests replace (design 19.1): the scene's factory, by a fake that records
// what the page asks of it and can call back. A test file that uses it mocks `./loadScene.ts` itself,
// because Vitest hoists `vi.mock` per file.
import { waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { expect, vi, type Mock } from 'vitest'
import { setPrefersReducedMotion, setWindowSize } from '@/test/matchMedia.ts'
import { loadScene } from './loadScene.ts'
import type { CreateScene, HowItWorksScene, SceneOptions } from './sceneContract.ts'
import { renderAt } from './testHelpers.tsx'

/** A window large enough for the picture (design 3.5). */
export const LARGE = { width: 1440, height: 900 }

/** A scene whose every method records its calls. */
export type FakeScene = { [Method in keyof HowItWorksScene]: Mock<HowItWorksScene[Method]> }

/** One scene the page made, with the options it was made with. */
interface MadeScene {
  options: SceneOptions
  scene: FakeScene
  /** What the scene gives the page to skip the opening sequence with. */
  skip: Mock<() => void>
}

/** A fake scene factory: every scene it makes, and the options each was made with. */
export function fakeFactory(): {
  create: Mock<CreateScene>
  scenes: MadeScene[]
  /** The latest scene, once the page has made it. */
  latest: () => MadeScene
} {
  const scenes: MadeScene[] = []
  const create = vi.fn<CreateScene>((options) => {
    const skip = vi.fn<() => void>()
    const scene: FakeScene = {
      show: vi.fn(),
      open: vi.fn(() => skip),
      setTheme: vi.fn(),
      setQuality: vi.fn(),
      setReducedMotion: vi.fn(),
      setInsets: vi.fn(),
      dispose: vi.fn(),
    }
    scenes.push({ options, scene, skip })
    return scene
  })
  vi.mocked(loadScene).mockResolvedValue(create)
  const latest = () => {
    const last = scenes.at(-1)
    if (last === undefined) throw new Error('No scene was made')
    return last
  }
  return { create, scenes, latest }
}

/** The page at `path` in a large window, with a fake scene, and motion unless `reduced`. */
export async function openWithScene(
  path: string,
  { reduced = false } = {},
): Promise<MadeScene & { user: UserEvent }> {
  setPrefersReducedMotion(reduced)
  setWindowSize(LARGE.width, LARGE.height)
  const fake = fakeFactory()
  const user = userEvent.setup()
  renderAt(path)
  await waitFor(() => {
    expect(fake.create).toHaveBeenCalledTimes(1)
  })
  return { user, ...fake.latest() }
}

/** The view the scene was last asked for, and how to get there: `[step id, mode, how]`. */
export function lastShown(scene: FakeScene): string[] {
  const last = scene.show.mock.lastCall
  if (last === undefined) throw new Error('The scene was asked for nothing')
  const [view, how] = last
  return [view.step, view.mode, how]
}
