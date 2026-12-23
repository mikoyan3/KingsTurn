import { Component, type ReactNode } from 'react'
import { Button } from '@/shared/ui/button.tsx'

/**
 * Catches a screen, or a part of one, that fails to render, above all code loaded on demand whose
 * chunk cannot be downloaded (a tab left open across a deploy asks for a file that no longer
 * exists). Without it React unmounts the whole app; with it the rest stays and a reload fetches the
 * current build. `what` names the part in the message; `heading` stands in for a heading the part
 * would have shown, such as Home's h1 (#256).
 */
export class ScreenErrorBoundary extends Component<
  { children: ReactNode; what?: string; heading?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        {this.props.heading}
        <p>{`Could not load ${this.props.what ?? 'this screen'}.`}</p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    )
  }
}
