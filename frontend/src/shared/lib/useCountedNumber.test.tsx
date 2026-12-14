import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { setPrefersReducedMotion } from '@/test/matchMedia.ts'
import { useCountedNumber } from './useCountedNumber.ts'

function Shown({ value }: Readonly<{ value: number }>) {
  return <p>{`Score ${String(useCountedNumber(value))}`}</p>
}

describe('a number that changes', () => {
  beforeEach(() => {
    // The test setup reduces motion; here the motion is the subject.
    setPrefersReducedMotion(false)
  })

  it('is shown at once the first time', () => {
    render(<Shown value={7} />)

    expect(screen.getByText('Score 7')).toBeInTheDocument()
  })

  it('counts from the old value to the new one, so the change is noticed', async () => {
    const { rerender } = render(<Shown value={0} />)

    rerender(<Shown value={10} />)

    // Not there in one jump: the old value stays until the count moves on.
    expect(screen.getByText('Score 0')).toBeInTheDocument()
    expect(await screen.findByText('Score 10')).toBeInTheDocument()
  })

  it('counts up from a given start when it is first shown (#254)', async () => {
    function FromZero({ value }: Readonly<{ value: number }>) {
      return <p>{`Accuracy ${String(useCountedNumber(value, 0))}`}</p>
    }
    render(<FromZero value={42} />)

    expect(screen.getByText('Accuracy 0')).toBeInTheDocument()
    expect(await screen.findByText('Accuracy 42')).toBeInTheDocument()
  })

  it('jumps to the new value when the system asks for reduced motion', () => {
    setPrefersReducedMotion(true)
    const { rerender } = render(<Shown value={0} />)

    rerender(<Shown value={10} />)

    expect(screen.getByText('Score 10')).toBeInTheDocument()
  })
})
