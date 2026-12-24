import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Page } from './Page.tsx'

describe('page', () => {
  it('has one h1 named by its title', () => {
    render(<Page title="Spending" />)

    expect(screen.getByRole('heading', { level: 1, name: 'Spending' })).toBeInTheDocument()
  })

  // Research design §33, Final mix comparison S2: each block stands on the background as its own
  // panel.
  it('puts its content straight on the page, with no panel around the whole page', () => {
    const { container } = render(
      <Page title="Spending">
        <p>Spent so far</p>
      </Page>,
    )

    expect(screen.getByText('Spent so far').closest('.glass-panel')).toBeNull()
    expect(container.querySelector('.glass-panel')).toBeNull()
  })
})
