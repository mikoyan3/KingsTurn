import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { useHarnessVersions } from './api.ts'
import { HarnessComparison } from './components/HarnessComparison.tsx'
import { HarnessVersionList } from './components/HarnessVersionList.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'

/**
 * The AI setups page at `/harnesses` (product design §7, #28, research design §33.10): the list with
 * change notes, "New version from this" (the form at `/harnesses/new?from=<id>`), a side-by-side
 * comparison of two versions, and JSON export. "New AI setup" is the main button. Versions never change.
 */
export function HarnessesPage(): ReactElement {
  const versions = useHarnessVersions()

  return (
    <Page
      title="AI setups"
      action={
        <Link to="/harnesses/new" className={buttonVariants()}>
          New AI setup
        </Link>
      }
    >
      <p className="text-sm text-muted-foreground">
        An{' '}
        <Term exact="Harness version" note="An agent is a model playing with one of them.">
          AI setup
        </Term>{' '}
        is everything a model is given besides the position: its prompt, its tools and its limits. A
        saved setup never changes; make a new version from it instead.
      </p>
      {versions.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the AI setups…
        </p>
      )}
      {versions.isError && <LoadError what="The AI setups" />}
      {versions.data && versions.data.length > 1 && <HarnessComparison versions={versions.data} />}
      {versions.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          There are no AI setups yet. The API&apos;s database migrations add the first ones; run
          them, then reload the page. Every later setup is made from an existing one.
        </p>
      )}
      {versions.data && versions.data.length > 0 && <HarnessVersionList versions={versions.data} />}
    </Page>
  )
}
