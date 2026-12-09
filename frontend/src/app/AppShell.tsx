import type { ReactElement } from 'react'
import { NavLink, Outlet } from 'react-router'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { ApiStatus } from './ApiStatus.tsx'
import { QueueStatusLine } from '@/features/queue'

/** Top-level screens (product design §2), in navigation order. */
const SCREENS = [
  { to: '/', label: 'Experiments' },
  { to: '/harnesses', label: 'Harnesses' },
  { to: '/models', label: 'Models' },
  { to: '/spending', label: 'Spending' },
  { to: '/compare', label: 'Compare' },
] as const

/**
 * App frame: header with the main navigation and API status, the Game queue's status line, then the
 * current screen.
 */
export function AppShell(): ReactElement {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-6 px-6 py-3">
          <span className="font-heading text-lg font-semibold tracking-tight">KingsTurn</span>
          <nav aria-label="Main">
            <ul className="flex items-center gap-1">
              {SCREENS.map(({ to, label }) => (
                <li key={to}>
                  {/* The current screen gets the primary glass look; NavLink sets aria-current. */}
                  <NavLink
                    to={to}
                    end
                    className={({ isActive }) =>
                      buttonVariants({ variant: isActive ? 'default' : 'ghost' })
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto">
            <ApiStatus />
          </div>
        </div>
        <div className="mx-auto w-full max-w-7xl px-6 pb-2">
          <QueueStatusLine />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
