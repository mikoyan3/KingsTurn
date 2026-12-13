import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Range } from './Range.tsx'

function renderRange(onChange = vi.fn()) {
  render(
    <Range
      label="Randomness"
      min={0}
      max={2}
      step={0.1}
      value={1}
      low="Predictable"
      high="Surprising"
      onChange={onChange}
    />,
  )
  return onChange
}

describe('range', () => {
  it('is a slider named by its label, with its value', () => {
    renderRange()

    expect(screen.getByRole('slider', { name: 'Randomness' })).toHaveValue('1')
  })

  it('names both ends', () => {
    renderRange()

    expect(screen.getByText('Predictable')).toBeInTheDocument()
    expect(screen.getByText('Surprising')).toBeInTheDocument()
  })

  it('reports the new value as a number', () => {
    const onChange = renderRange()

    fireEvent.change(screen.getByRole('slider', { name: 'Randomness' }), {
      target: { value: '1.2' },
    })

    expect(onChange).toHaveBeenCalledWith(1.2)
  })
})
