import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { openAt } from '@/test/openAt.tsx'
import { estimate, fresh } from '@/test/fixtures/experiments.ts'
import { v1, v2 } from '@/test/fixtures/harnessVersions.ts'
import { problem } from '@/test/fixtures/problems.ts'
import { server } from '@/test/server.ts'

// The default handlers (`@/test/server.ts`) serve the lineup (`gpt-4.1-mini`, `gpt-oss-120b`) and
// the Harness versions `v1` and `v2` the Agents are picked from.
function openNewExperiment() {
  openAt('/experiments/new')
}

/** Answers `POST /api/experiments` with `fresh` and keeps every body it was sent. */
function acceptCreation(): unknown[] {
  const bodies: unknown[] = []
  server.use(
    http.post('/api/experiments', async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json(fresh, { status: 201 })
    }),
  )
  return bodies
}

/** Answers `POST /api/experiments/estimate` with `estimate` and keeps every body it was sent. */
function answerEstimates(): unknown[] {
  const bodies: unknown[] = []
  server.use(
    http.post('/api/experiments/estimate', async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json(estimate)
    }),
  )
  return bodies
}

async function fillTwoAgents() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), 'Harness v1 vs v2')
  await user.selectOptions(await screen.findByLabelText('Model of agent 1'), 'gpt-4.1-mini')
  await user.selectOptions(screen.getByLabelText('AI setup of agent 1'), v1.name)
  await user.click(screen.getByRole('button', { name: 'Add agent' }))
  await user.selectOptions(screen.getByLabelText('Model of agent 2'), 'gpt-oss-120b')
  await user.selectOptions(screen.getByLabelText('AI setup of agent 2'), v2.name)
  const cap = screen.getByLabelText('Spending cap (USD)')
  await user.clear(cap)
  await user.type(cap, '5')
  return user
}

describe('New experiment', () => {
  it('is titled in sentence case, with the agents picked in words of the other screens', async () => {
    openNewExperiment()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'New experiment' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: 'Agents: each is a model playing with an AI setup' }),
    ).toBeInTheDocument()
  })

  it('removes an agent it no longer needs', async () => {
    const user = userEvent.setup()
    openNewExperiment()

    await user.click(await screen.findByRole('button', { name: 'Add agent' }))
    await user.click(screen.getByRole('button', { name: 'Remove agent 2' }))

    expect(screen.queryByLabelText('Model of agent 2')).not.toBeInTheDocument()
  })

  it('creates the Experiment through the API and opens it', async () => {
    answerEstimates()
    const created = acceptCreation()
    openNewExperiment()

    const user = await fillTwoAgents()
    await user.click(screen.getByRole('button', { name: 'Create experiment' }))

    expect(await screen.findByRole('heading', { level: 1, name: fresh.name })).toBeInTheDocument()
    expect(created).toEqual([
      {
        name: 'Harness v1 vs v2',
        opening_suite: 'v1',
        spending_cap_usd: '5',
        agents: [
          { model: 'gpt-4.1-mini', harness_version_id: v1.id },
          { model: 'gpt-oss-120b', harness_version_id: v2.id },
        ],
      },
    ])
  })

  it('shows the pre-start estimate of the round-robin against the Spending caps', async () => {
    const asked = answerEstimates()
    openNewExperiment()

    await fillTwoAgents()

    const shown = await screen.findByRole('status', { name: 'Pre-start estimate' })
    expect(shown).toHaveTextContent('2 games: about $1.23')
    expect(shown).toHaveTextContent(
      'Within the experiment’s spending cap ($5.00, $0.0000 spent so far) ' +
        'and the global spending cap ($60.00, $3.50 spent so far)',
    )
    expect(asked.at(-1)).toMatchObject({ pairs: 1, spending_cap_usd: '5' })
  })

  it('says what is missing while the Experiment cannot be created', async () => {
    openNewExperiment()

    const create = await screen.findByRole('button', { name: 'Create experiment' })

    expect(create).toBeDisabled()
    expect(create).toHaveAccessibleDescription(
      'Still needed: a name, a model and an AI setup for every agent.',
    )
  })

  it('keeps Create off while an Agent has an AI setup but no Model', async () => {
    answerEstimates()
    openNewExperiment()

    const user = await fillTwoAgents()
    await user.selectOptions(screen.getByLabelText('Model of agent 2'), 'Choose a model')

    const create = screen.getByRole('button', { name: 'Create experiment' })
    expect(create).toBeDisabled()
    expect(create).toHaveAccessibleDescription(
      'Still needed: a model and an AI setup for every agent.',
    )
  })

  it('keeps Create off while the Opening suite is empty', async () => {
    answerEstimates()
    openNewExperiment()

    const user = await fillTwoAgents()
    await user.clear(screen.getByLabelText('Opening suite'))

    const create = screen.getByRole('button', { name: 'Create experiment' })
    expect(create).toBeDisabled()
    expect(create).toHaveAccessibleDescription('Still needed: an opening suite.')
  })

  it('takes no more of an Opening suite than the API accepts', async () => {
    openNewExperiment()

    expect(await screen.findByLabelText('Opening suite')).toHaveAttribute('maxlength', '200')
  })

  it('picks each Agent as a Model and an AI setup, with the exact term one focus away', async () => {
    const user = userEvent.setup()
    openNewExperiment()

    const agents = await screen.findByRole('group', { name: /^Agents/ })
    expect(within(agents).getByLabelText('AI setup of agent 1')).toHaveDisplayValue(
      'Choose an AI setup',
    )
    await user.click(screen.getByLabelText('Name'))
    await user.tab()

    expect(within(agents).getByRole('button', { name: 'AI setup' })).toHaveFocus()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exact term: Harness version.')
  })

  it('offers each Model of the Lineup by its display name', async () => {
    openNewExperiment()

    const model = await screen.findByLabelText('Model of agent 1')
    await screen.findByRole('option', { name: 'GPT-4.1 mini' })

    expect(
      within(model)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a model', 'GPT-4.1 mini', 'GPT-OSS 120B'])
  })

  it('says what is wrong with the Spending cap and the Game pairs next to each field', async () => {
    const user = userEvent.setup()
    openNewExperiment()
    const cap = await screen.findByLabelText('Spending cap (USD)')
    const pairs = screen.getByLabelText('Game pairs per pairing (estimate)')
    expect(cap).toHaveAccessibleDescription('More than $0, at most $1000.')
    expect(pairs).not.toHaveAccessibleDescription()

    await user.clear(cap)
    await user.type(cap, '2000')
    await user.clear(pairs)
    await user.type(pairs, '0')

    expect(cap).toBeInvalid()
    expect(cap).toHaveAccessibleDescription(
      'More than $0, at most $1000. Enter an amount above $0 and at most $1000.',
    )
    expect(pairs).toBeInvalid()
    expect(pairs).toHaveAccessibleDescription(
      'No estimate until this is a whole number from 1 to 50.',
    )
  })

  it('says that the models and AI setups are loading', async () => {
    server.use(http.get('/api/models', () => delay('infinite')))
    openNewExperiment()

    expect(await screen.findByText('Loading the models and AI setups…')).toHaveRole('status')
  })

  it('no longer says so once both have loaded', async () => {
    openNewExperiment()

    await screen.findByRole('option', { name: 'GPT-4.1 mini' })
    await screen.findByRole('option', { name: v1.name })

    expect(screen.queryByText('Loading the models and AI setups…')).not.toBeInTheDocument()
  })

  it('says where to make an AI setup when there is none', async () => {
    server.use(http.get('/api/harness-versions', () => HttpResponse.json([])))
    openNewExperiment()

    expect(await screen.findByText(/^There are no AI setups yet\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New AI setup' })).toHaveAttribute(
      'href',
      '/harnesses/new',
    )
  })

  it('says so when there is no model to pick', async () => {
    server.use(http.get('/api/models', () => HttpResponse.json([])))
    openNewExperiment()

    expect(
      await screen.findByText(/^The model lineup is empty, so no agent can be picked\./),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'How to add a model' })).toHaveAttribute(
      'href',
      '/models',
    )
  })

  it.each([
    ['/api/models', 'The models could not be loaded: '],
    ['/api/harness-versions', 'The AI setups could not be loaded: '],
  ])('names what could not be loaded when %s fails', async (path, words) => {
    server.use(http.get(path, () => problem(500, 'internal_error', 'Unexpected error')))
    openNewExperiment()

    expect(await screen.findByRole('alert')).toHaveTextContent(words)
  })

  it('creates the Experiment while the Game pairs are wrong, since they only feed the estimate', async () => {
    answerEstimates()
    const created = acceptCreation()
    openNewExperiment()

    const user = await fillTwoAgents()
    const pairs = screen.getByLabelText('Game pairs per pairing (estimate)')
    await user.clear(pairs)
    await user.type(pairs, '0')

    expect(pairs).toHaveAccessibleDescription(
      'No estimate until this is a whole number from 1 to 50.',
    )
    await user.click(screen.getByRole('button', { name: 'Create experiment' }))
    expect(await screen.findByRole('heading', { level: 1, name: fresh.name })).toBeInTheDocument()
    expect(created).toHaveLength(1)
    expect(created[0]).not.toHaveProperty('pairs')
  })

  it('says why the API refused the Experiment', async () => {
    answerEstimates()
    server.use(
      http.post('/api/experiments', () =>
        problem(409, 'experiment_name_taken', 'An Experiment named … already exists'),
      ),
    )
    openNewExperiment()

    const user = await fillTwoAgents()
    await user.click(screen.getByRole('button', { name: 'Create experiment' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Another experiment already has this name. Choose another name.',
    )
  })
})
