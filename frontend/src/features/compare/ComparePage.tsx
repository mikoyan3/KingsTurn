import { useState, type ReactElement } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useExperiments, type Experiment } from '@/features/experiments'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { useToast } from '@/shared/components/useToast.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { useResultsOf, type ResultsByExperiment } from './api.ts'
import { cautions } from './cautions.ts'
import { AgentPicker } from './components/AgentPicker.tsx'
import { PlayBars } from './components/PlayBars.tsx'
import { SetupTable } from './components/SetupTable.tsx'
import { playedChoices } from './play.ts'
import { CHOICE_PARAM, MAX_CHOICES, MIN_CHOICES, readChoices, type Choice } from './selection.ts'
import { compareTitle, NEUTRAL_TITLE } from './title.ts'

/** Final mix's refusal when a removal would leave fewer than two to compare (§33.12). */
const KEEP_MINIMUM = `Keep at least ${String(MIN_CHOICES)} to compare`

/**
 * Compare (#223, research design §26, §33.12, §33.21): 2 to 4 Agents from any Experiments, in
 * Final mix's look: the choices, then how they played beside what differs in their setups.
 */
export function ComparePage(): ReactElement {
  const experiments = useExperiments()

  if (experiments.isPending) {
    return (
      <Page title={NEUTRAL_TITLE}>
        <p role="status" className="text-sm text-muted-foreground">
          Loading the experiments…
        </p>
      </Page>
    )
  }
  // A failed re-read keeps the list it had.
  if (!experiments.data) {
    return (
      <Page title={NEUTRAL_TITLE}>
        <LoadError what="The experiments" reason={experiments.error.message} />
      </Page>
    )
  }
  const withResults = experiments.data.filter(({ games }) => games.finished > 0)
  if (withResults.length === 0) return <NoResults />
  return <Comparison experiments={withResults} />
}

function Comparison({ experiments }: Readonly<{ experiments: readonly Experiment[] }>) {
  const [params, setParams] = useSearchParams()
  const showToast = useToast()
  const keys = params.getAll(CHOICE_PARAM)
  const found = readChoices(keys, experiments)
  const choices = found.choices.slice(0, MAX_CHOICES)
  const problems = [
    found.unknown.length > 0 && unknownText(found.unknown.length),
    found.choices.length > MAX_CHOICES &&
      `The address names ${String(found.choices.length)} agents; only the first ${String(MAX_CHOICES)} are compared.`,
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
    // A comparison on screen stays one: the second-to-last choice is not removed (§33.12).
    if (!adding && choices.length === MIN_CHOICES) {
      showToast(KEEP_MINIMUM)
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
      <AgentPicker experiments={experiments} choices={choices} onToggle={toggle} />
      {problems.length > 0 && (
        <p role="alert" className="text-sm">
          {problems.join(' ')}
        </p>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {refused
          ? `You can compare at most ${String(MAX_CHOICES)}. Remove one before you add another.`
          : guidance(choices.length)}
      </p>
      {enough && (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          {played ? <PlayBars played={played} /> : <ResultsState results={results} />}
          <SetupTable choices={choices} cautions={played ? cautions(played) : []} />
        </div>
      )}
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

/** What to do next while too few are chosen; nothing once there are enough. */
function guidance(chosen: number): string {
  if (chosen === 0) return 'Nothing is chosen yet.'
  if (chosen < MIN_CHOICES) return 'Choose at least one more to compare.'
  return ''
}

/** That the address names Agents not found, which are left out rather than dropped unsaid. */
function unknownText(count: number): string {
  return count === 1
    ? 'The address names 1 agent that is in no experiment with results, so it is left out.'
    : `The address names ${String(count)} agents that are in no experiment with results, so they are left out.`
}

function NoResults(): ReactElement {
  return (
    <Page title={NEUTRAL_TITLE}>
      <section aria-labelledby="no-results" className="flex flex-col gap-2">
        <h2 id="no-results" className="text-lg font-semibold">
          No results yet
        </h2>
        <p className="text-muted-foreground">
          Compare needs finished games. Create an experiment, play its games, then come back to
          compare its AI setups with each other or with those of other experiments.
        </p>
        <p>
          <Link to="/experiments/new" className="font-medium underline underline-offset-4">
            New experiment
          </Link>
        </p>
      </section>
    </Page>
  )
}
