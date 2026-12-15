import type { ReactElement } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { type HarnessVersion, useHarnessVersions } from './api.ts'
import { HarnessVersionForm } from './components/HarnessVersionForm.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { useToast } from '@/shared/components/useToast.ts'

/**
 * The AI setup form at `/harnesses/new?from=<id>` (research design §33.10): Final mix's three panes,
 * started from the version the address names. Saving or Cancel returns to the list; a save says so
 * in a toast. Without `from`, the page asks which setup to start from (building one from zero is
 * §33.20, a later ticket).
 */
export function HarnessFormPage(): ReactElement {
  const versions = useHarnessVersions()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const showToast = useToast()
  const from = params.get('from')
  const source = versions.data?.find((version) => version.id === from)

  return (
    <Page title="New AI setup">
      <p className="text-sm text-muted-foreground">
        A{' '}
        <Term exact="Harness version" note="An Agent is a Model playing with one of them.">
          setup
        </Term>{' '}
        is everything a model is given: its prompt, its tools and its limits.
      </p>
      {versions.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the AI setups…
        </p>
      )}
      {versions.isError && <LoadError what="The AI setups" />}
      {versions.data &&
        (source ? (
          <HarnessVersionForm
            key={source.id}
            source={source}
            onCancel={() => {
              void navigate('/harnesses')
            }}
            onSaved={(version) => {
              showToast(`Saved ${version.name}.`)
              void navigate('/harnesses')
            }}
          />
        ) : from === null ? (
          <StartFrom versions={versions.data} />
        ) : (
          <p role="status" className="text-sm">
            No AI setup has this address.{' '}
            <Link to="/harnesses" className="underline underline-offset-4">
              Back to AI setups
            </Link>
          </p>
        ))}
    </Page>
  )
}

/** The setups a new one can start from, newest first. */
function StartFrom({ versions }: Readonly<{ versions: readonly HarnessVersion[] }>) {
  return (
    <section className="glass-panel flex flex-col gap-3 p-5.5 text-sm">
      <h2 className="font-heading text-2xl font-semibold">Choose the AI setup to start from</h2>
      <ul aria-label="Start from" className="flex flex-col">
        {[...versions].reverse().map((version) => (
          <li key={version.id} className="border-t py-2">
            <Link to={`/harnesses/new?from=${version.id}`} className="underline underline-offset-4">
              {version.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
