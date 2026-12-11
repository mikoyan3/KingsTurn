import {
  ChartColumn,
  Cpu,
  FlaskConical,
  SlidersHorizontal,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { QueueMenu } from '@/features/queue'
import { cn } from '@/shared/lib/utils.ts'
import { ApiStatus } from './ApiStatus.tsx'
import { ThemeSwitch } from './theme/ThemeSwitch.tsx'

interface Screen {
  to: string
  label: string
  Icon: LucideIcon
  /** Whether this screen's link is the current one for `path`. */
  current: (path: string) => boolean
}

/** Top-level screens (product design §2, §11), in the top bar's order. */
const SCREENS: readonly Screen[] = [
  {
    to: '/',
    label: 'Experiments',
    Icon: FlaskConical,
    // An Experiment and its Games live under Experiments.
    current: (path) => path === '/' || /^\/(experiments|games)(\/|$)/.test(path),
  },
  { to: '/compare', label: 'Compare', Icon: ChartColumn, current: under('/compare') },
  { to: '/harnesses', label: 'Harnesses', Icon: SlidersHorizontal, current: under('/harnesses') },
  { to: '/models', label: 'Models', Icon: Cpu, current: under('/models') },
  { to: '/spending', label: 'Spending', Icon: Wallet, current: under('/spending') },
]

function under(prefix: string): (path: string) => boolean {
  return (path) => path === prefix || path.startsWith(`${prefix}/`)
}

/**
 * The top bar (#208, product design §11): a slim full-width glass bar with the app's name, an icon
 * and a name for each page, then the Game queue and the theme switch. In a narrow window the
 * page names hide (they stay the links' names for screen readers) and the bar scrolls sideways.
 */
function TopBar(): ReactElement {
  const { pathname } = useLocation()

  return (
    <header className="glass-bar sticky top-0 z-40 w-full">
      <div className="flex h-14 items-center gap-2 overflow-x-auto px-4 lg:gap-4 lg:px-7">
        <Link
          to="/"
          className="mr-2 shrink-0 rounded-md font-heading text-xl font-bold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:mr-6"
        >
          KingsTurn
        </Link>
        <nav aria-label="Main" className="shrink-0">
          <ul className="flex items-center gap-1">
            {SCREENS.map(({ to, label, Icon, current }) => {
              const active = current(pathname)
              return (
                <li key={to}>
                  <Link
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    title={label}
                    className={cn(
                      'flex items-center gap-2 rounded-full border border-transparent px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                      active && 'glass-primary text-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="max-lg:sr-only">{label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <QueueMenu />
          <ThemeSwitch />
        </div>
      </div>
    </header>
  )
}

/** App frame: the top bar, the current screen, and the API's health at the foot of the page. */
export function AppShell(): ReactElement {
  return (
    <div className="flex min-h-svh flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <Outlet />
      </main>
      <footer className="mx-auto w-full max-w-7xl px-6 pb-4">
        <ApiStatus />
      </footer>
    </div>
  )
}
