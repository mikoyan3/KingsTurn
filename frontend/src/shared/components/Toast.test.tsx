import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { ToastProvider } from './Toast.tsx'
import { TOAST_MS, useToast } from './useToast.ts'

function Refuser(): ReactElement {
  const toast = useToast()
  return (
    <button
      type="button"
      onClick={() => {
        toast('Keep at least 2 to compare')
      }}
    >
      Remove
    </button>
  )
}

function renderWithToasts() {
  return render(
    <ToastProvider>
      <Refuser />
    </ToastProvider>,
  )
}

describe('toast', () => {
  it('announces its words as a status', async () => {
    renderWithToasts()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Keep at least 2 to compare')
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
