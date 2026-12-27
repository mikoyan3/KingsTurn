import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { ToastProvider } from './Toast.tsx'
import { TOAST_MS, useToast } from './useToast.ts'

function Refuser({ forMs }: Readonly<{ forMs?: number }>): ReactElement {
  const toast = useToast()
  return (
    <button
      type="button"
      onClick={() => {
        toast('Keep at least 2 to compare', forMs)
      }}
    >
      Remove
    </button>
  )
}

function renderWithToasts(props: { forMs?: number } = {}) {
  return render(
    <ToastProvider>
      <Refuser {...props} />
    </ToastProvider>,
  )
}

describe('toast', () => {
  it('announces its words as a status', async () => {
    renderWithToasts()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Keep at least 2 to compare')
  })

  it('stays as long as its words need', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const forMs = 6000
    renderWithToasts({ forMs })
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    await act(() => vi.advanceTimersByTimeAsync(forMs - 1))
    expect(screen.getByRole('status')).toHaveTextContent('Keep at least 2 to compare')
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('goes away by itself', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    renderWithToasts()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    await act(() => vi.advanceTimersByTimeAsync(TOAST_MS))

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})
