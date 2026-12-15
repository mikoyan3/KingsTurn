import type { ReactElement } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { type HarnessVersion, useHarnessVersions, useStartingValues } from './api.ts'
import { draftFrom, draftFromStart } from './draft.ts'
import { HarnessVersionForm } from './components/HarnessVersionForm.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { useToast } from '@/shared/components/useToast.ts'

/**
 * The AI setup form at `/harnesses/new` (research design §33.10, §33.20): Final mix's three panes.
 * With `?from=<id>` it starts from the version the address names; without it, the setup is built
 * from zero, starting from the values the API serves. Saving or Cancel returns to the list; a save
 * says so in a toast.
 */
export function HarnessFormPage(): ReactElement {
  const [params] = useSearchParams()
  const from = params.get('from')
  return (
    <Page title="New AI setup">
      <p className="text-sm text-muted-foreground">
        A{' '}
        <Term exact="Harness version" note="An agent is a model playing with one of them.">
          setup
        </Term>{' '}
        is everything a model is given: its prompt, its tools and its limits.
      </p>
      {from === null ? <FromZero /> : <FromSource id={from} />}
    </Page>
  )
}

/** Where both forms go when they are done: back to the list, saying what was saved. */
function useLeaveForm() {
  const navigate = useNavigate()
  const showToast = useToast()
  return {
    onCancel: () => {
      void navigate('/harnesses')
    },
    onSaved: (version: HarnessVersion) => {
      showToast(`Saved ${version.name}.`)
      void navigate('/harnesses')
    },
  }
}

/** A setup built from zero (§33.20): the form filled with the starting values. */
function FromZero() {
  const start = useStartingValues()
  const leave = useLeaveForm()
  // A failed refetch keeps the data, and the form with what is typed in it.
  if (!start.data) return start.isError ? <LoadError what="The starting values" /> : <Loading />
  return <HarnessVersionForm start={draftFromStart(start.data)} source={null} {...leave} />
}

/** A new version from the one `id` names. */
function FromSource({ id }: Readonly<{ id: string }>) {
  const versions = useHarnessVersions()
  const leave = useLeaveForm()
  if (!versions.data) return versions.isError ? <LoadError what="The AI setups" /> : <Loading />
  const source = versions.data.find((version) => version.id === id)
  if (!source) {
    return (
      <p role="status" className="text-sm">
        No AI setup has this address.{' '}
        <Link to="/harnesses" className="underline underline-offset-4">
          Back to AI setups
        </Link>
      </p>
    )
  }
  return <HarnessVersionForm key={source.id} start={draftFrom(source)} source={source} {...leave} />
}

function Loading() {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Loading the AI setup…
    </p>
  )
}
