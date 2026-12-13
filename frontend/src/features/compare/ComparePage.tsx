import { useState, type ReactElement } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useExperiments, type Experiment } from '@/features/experiments'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { useResultsOf, type ResultsByExperiment } from './api.ts'
import { AgentPicker } from './components/AgentPicker.tsx'
import { PlayTable } from './components/PlayTable.tsx'
import { SetupTable } from './components/SetupTable.tsx'
import { playedChoices } from './play.ts'
import { CHOICE_PARAM, MAX_CHOICES, MIN_CHOICES, readChoices, type Choice } from './selection.ts'
import { compareTitle, NEUTRAL_TITLE } from './title.ts'

/**
 * Compare (#223, research design §26): 2 to 4 Agents from any Experiments, what differs in their
 * setup, then how they played.
 */
export function ComparePage(): ReactElement {
  const experiments = useExperiments()

  if (experiments.isPending) {
    return (
      <Page title="Compare">
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Experiments…
        </p>
      </Page>
    )
  }
  if (experiments.isError) {
    return (
      <Page title="Compare">
        <LoadError what="The Experiments" reason={experiments.error.message} />
      </Page>
    )
  }
  const played = experiments.data.filter(({ games }) => games.finished > 0)
  if (played.length === 0) return <NoResults />
  return <Comparison experiments={played} />
}

function Comparison({ experiments }: Readonly<{ experiments: readonly Experiment[] }>) {
  const [params, setParams] = useSearchParams()
  const keys = params.getAll(CHOICE_PARAM)
  const found = readChoices(keys, experiments)
  const choices = found.choices.slice(0, MAX_CHOICES)
  const problems = [
    found.unknown.length > 0 && unknownText(found.unknown.length),
    found.choices.length > MAX_CHOICES &&
      `The address names ${String(found.choices.length)} Agents; only the first ${String(MAX_CHOICES)} are compared.`,
  ].filter((problem) => problem !== false)
  const chosen = new Set(choices.map(({ key }) => key))
  const enough = choices.length >= MIN_CHOICES
  const results = useResultsOf(enough ? experimentsOf(choices) : [])
  const played =
    enough && results.status === 'success' ? playedChoices(choices, results.results) : null
  // A fifth choice is refused with a reason, never silently (#223).
  const [refused, setRefused] = useState(false)

  const toggle = (key: string) => {
    const adding = !chosen.has(key)
    if (adding && choices.length >= MAX_CHOICES) {
      setRefused(true)
      return
    }
    setRefused(false)
    const next = adding
      ? [...choices.map((choice) => choice.key), key]
      : choices.filter((choice) => choice.key !== key).map((choice) => choice.key)
    setParams(new URLSearchParams(next.map((value) => [CHOICE_PARAM, value])))
  }

  return (
    <Page title={played ? compareTitle(played) : NEUTRAL_TITLE}>
      {problems.length > 0 && (
        <p role="alert" className="text-sm">
          {problems.join(' ')}
        </p>
      )}
      <AgentPicker experiments={experiments} chosen={chosen} onToggle={toggle} />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {refused
          ? `You can compare at most ${String(MAX_CHOICES)} Agents. Remove one before you add another.`
          : guidance(choices.length)}
      </p>
      {enough && <SetupTable choices={choices} />}
      {played && <PlayTable played={played} />}
      {enough && !played && <ResultsState results={results} />}
    </Page>
  )
}

/** Why "How they played" is not shown yet: its results are loading or could not be read. */
function ResultsState({ results }: Readonly<{ results: ResultsByExperiment }>): ReactElement {
  switch (results.status) {
    case 'pending':
    case 'success':
      return (
        <p role="status" className="text-sm text-muted-foreground">
          Loading how they played…
        </p>
      )
    case 'error':
      return <LoadError what="The results" reason={results.message} />
    default:
      return unreachable(results)
  }
}

/** Each choice's Experiment, once each, in the choices' order. */
function experimentsOf(choices: readonly Choice[]): Experiment[] {
  return [...new Map(choices.map(({ experiment }) => [experiment.id, experiment])).values()]
}

/** What to do next while too few Agents are chosen; nothing once there are enough. */
function guidance(chosen: number): string {
  if (chosen === 0) return 'Choose 2 to 4 Agents to compare.'
  if (chosen < MIN_CHOICES) return 'Choose at least one more Agent to compare.'
  return ''
}

/** That the address names Agents not found, which are left out rather than dropped unsaid. */
function unknownText(count: number): string {
  return count === 1
    ? 'The address names 1 Agent that is in no Experiment with results, so it is left out.'
    : `The address names ${String(count)} Agents that are in no Experiment with results, so they are left out.`
}

function NoResults(): ReactElement {
  return (
    <Page title="Compare">
      <section aria-labelledby="no-results" className="flex flex-col gap-2">
        <h2 id="no-results" className="text-lg font-semibold">
          No results yet
        </h2>
        <p className="text-muted-foreground">
          Compare needs Agents with finished Games. Create an Experiment, play its Games, then come
          back to compare its Agents with each other or with Agents of other Experiments.
        </p>
        <p>
          <Link to="/experiments/new" className="font-medium underline underline-offset-4">
            New Experiment
          </Link>
        </p>
      </section>
    </Page>
  )
}
