import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { http } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { App } from '@/app/App.tsx'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { server } from '@/test/server.ts'

// The words of the AI setups page (#224, product design §11): plain words on screen, the exact
// term of CONTEXT.md one focus or tap away. The default handlers serve `v1` and `v2`.
function openSetups() {
  window.history.pushState({}, '', '/harnesses')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** Presses Tab until `element` has the focus, as a keyboard user reaches it. */
async function tabTo(user: UserEvent, element: HTMLElement) {
  for (let i = 0; i < 50 && document.activeElement !== element; i++) await user.tab()
  expect(element).toHaveFocus()
}

describe('AI setups words', () => {
  it('says what to do next when the AI setups cannot be loaded', async () => {
    server.use(http.get('/api/harness-versions', () => problem(503, 'no_database', 'No database.')))
    openSetups()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The AI setups could not be loaded. Check that the API is running, then reload the page.',
    )
  })

  it('asks for two AI setups to compare, and says what the comparison shows', async () => {
    openSetups()

    const compare = await screen.findByRole('region', { name: 'Compare two AI setups' })
    expect(within(compare).getByLabelText('Compare')).toHaveDisplayValue('Choose an AI setup')
    expect(within(compare).getByLabelText('with')).toHaveDisplayValue('Choose an AI setup')
    expect(compare).toHaveTextContent(
      'Choose two AI setups to see what differs: their prompts, tools and settings.',
    )
  })

  it('says what to do next when the comparison cannot be loaded', async () => {
    server.use(
      http.get('/api/harness-versions/:left/diff/:right', () =>
        problem(503, 'no_database', 'No database.'),
      ),
    )
    const user = userEvent.setup()
    openSetups()

    await user.selectOptions(await screen.findByLabelText('Compare'), v1.id)
    await user.selectOptions(screen.getByLabelText('with'), v2.id)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The comparison could not be loaded: The API has no database')
    expect(alert).toHaveTextContent('Check that the API is running, then reload the page.')
  })

  it('shows the exact term of "AI setup" when it is reached by keyboard', async () => {
    const user = userEvent.setup()
    openSetups()
    const term = await screen.findByRole('button', { name: 'AI setup' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await tabTo(user, term)

    expect(screen.getByRole('tooltip')).toHaveTextContent('Harness version')
    expect(term).toHaveAccessibleDescription(/Harness version/)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('shows the exact term of "AI setup" on a tap, and hides it on a second tap', async () => {
    const user = userEvent.setup()
    openSetups()
    const term = await screen.findByRole('button', { name: 'AI setup' })

    await user.pointer({ keys: '[TouchA]', target: term })
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')

    await user.pointer({ keys: '[TouchA]', target: term })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('keeps the exact term of "AI setup" open on a mouse click or a key press', async () => {
    const user = userEvent.setup()
    openSetups()
    const term = await screen.findByRole('button', { name: 'AI setup' })

    // A mouse user points at the word, which opens it, then clicks it.
    await user.hover(term)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')
    await user.click(term)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')
    await user.unhover(term)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    // A keyboard user reaches the word, which opens it, then presses Enter and Space.
    await user.tab()
    await tabTo(user, term)
    await user.keyboard('{Enter}')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')
    await user.keyboard(' ')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')
  })
})
