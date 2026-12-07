import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button.tsx'

/**
 * Catches a screen that fails to render, above all a screen loaded on demand whose chunk cannot be
 * downloaded (a tab left open across a deploy asks for a file that no longer exists). Without it React
 * unmounts the whole app; with it the header stays and a reload fetches the current build.
 */
export class ScreenErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-start gap-3 text-sm">
        <p>Could not load this screen.</p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    )
  }
}
