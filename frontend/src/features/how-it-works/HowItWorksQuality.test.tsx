// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The two qualities of the picture (design 4.4, 14.1, #308), through the whole App with a fake scene.
// jsdom has no graphics adapter to judge by, so here the page starts in full quality; the browser
// tests start in the lighter mode.
import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { setWindowSize } from '@/test/matchMedia.ts'
import { fakeFactory, LARGE, openWithScene } from './fakeScene.ts'
import { loadScene } from './loadScene.ts'
import { renderAt } from './testHelpers.tsx'

vi.mock('./loadScene.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./loadScene.ts')>()
  return { loadScene: vi.fn(actual.loadScene) }
})

beforeAll(() => import('.'))

const SLOW = 'Lighter mode is on: full quality was too slow on this graphics card.'

function pill(name: 'Full quality' | 'Lighter mode') {
  return within(screen.getByRole('group', { name: 'Settings' })).getByRole('button', { name })
}

describe('the quality pill', () => {
  it('shows the quality, switches it both ways, and tells the scene', async () => {
    const { user, options, scene } = await openWithScene('/how-it-works')
    expect(options.quality).toBe('full')

    await user.click(pill('Full quality'))
    expect(pill('Lighter mode')).toHaveFocus()
    expect(scene.setQuality).toHaveBeenLastCalledWith('light')

    await user.click(pill('Lighter mode'))
    expect(pill('Full quality')).toBeInTheDocument()
    expect(scene.setQuality).toHaveBeenLastCalledWith('full')
  })

  it('decides over the scene’s report until the page is left', async () => {
    const { user, options, scene } = await openWithScene('/how-it-works')
    await user.click(pill('Full quality'))
    await user.click(pill('Lighter mode'))

    act(() => {
      options.on.slow()
    })

    expect(pill('Full quality')).toBeInTheDocument()
    expect(scene.setQuality).toHaveBeenLastCalledWith('full')
    expect(screen.queryByText(SLOW)).toBeNull()
  })
})

describe('a scene that is too slow', () => {
  it('switches to the lighter mode and says so', async () => {
    const { options, scene } = await openWithScene('/how-it-works')

    act(() => {
      options.on.slow()
    })

    expect(pill('Lighter mode')).toBeInTheDocument()
    expect(scene.setQuality).toHaveBeenLastCalledWith('light')
    expect(screen.getByText(SLOW).closest('[role="status"]')).not.toBeNull()
  })

  it('stays in the lighter mode when the window was too small for a while', async () => {
    setWindowSize(LARGE.width, LARGE.height)
    const fake = fakeFactory()
    renderAt('/how-it-works')
    await waitFor(() => {
      expect(fake.create).toHaveBeenCalledTimes(1)
    })
    act(() => {
      fake.latest().options.on.slow()
    })

    act(() => {
      setWindowSize(1000, LARGE.height)
    })
    expect(screen.queryByRole('group', { name: 'Settings' })).toBeNull()
    act(() => {
      setWindowSize(LARGE.width, LARGE.height)
    })

    await waitFor(() => {
      expect(fake.create).toHaveBeenCalledTimes(2)
    })
    expect(fake.latest().options.quality).toBe('light')
    expect(pill('Lighter mode')).toBeInTheDocument()
  })
})

describe('a scene that is not there yet', () => {
  it('has no quality to show', async () => {
    vi.mocked(loadScene).mockReturnValue(new Promise(() => {}))
    setWindowSize(LARGE.width, LARGE.height)
    renderAt('/how-it-works')

    const settings = await screen.findByRole('group', { name: 'Settings' })
    expect(within(settings).getAllByRole('button')).toHaveLength(1)
  })
})
