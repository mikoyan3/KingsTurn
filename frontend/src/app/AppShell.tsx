import type { ReactElement } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { QueueMenu } from '@/features/queue'
import { GlowsProvider } from '@/shared/components/Glows.tsx'
import { cn } from '@/shared/lib/utils.ts'
import { ApiStatus } from './ApiStatus.tsx'
import {
  CompareIcon,
  ExperimentsIcon,
  HomeIcon,
  HowItWorksIcon,
  ModelsIcon,
  SetupsIcon,
  SpendingIcon,
  type NavIcon,
} from './navIcons.tsx'
import { ThemeSwitch } from './theme/ThemeSwitch.tsx'

interface Screen {
  to: string
  label: string
  Icon: NavIcon
  /** Whether this screen's link is the current one for `path`. */
  current: (path: string) => boolean
}

/** Top-level screens (product design §2, §11), in the top bar's order. */
const SCREENS: readonly Screen[] = [
  { to: '/', label: 'Home', Icon: HomeIcon, current: (path) => path === '/' },
  {
    to: '/experiments',
    label: 'Experiments',
    Icon: ExperimentsIcon,
    // An Experiment and its Games live under Experiments.
    current: (path) => /^\/(experiments|games)(\/|$)/.test(path),
  },
  { to: '/compare', label: 'Compare', Icon: CompareIcon, current: under('/compare') },
  { to: '/harnesses', label: 'AI setups', Icon: SetupsIcon, current: under('/harnesses') },
  { to: '/models', label: 'Models', Icon: ModelsIcon, current: under('/models') },
  { to: '/spending', label: 'Spending', Icon: SpendingIcon, current: under('/spending') },
  {
    to: '/how-it-works',
    label: 'How it works',
    Icon: HowItWorksIcon,
    current: under('/how-it-works'),
  },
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
    <header className="glass-bar sticky shrink-0 top-0 z-40 w-full">
      <div className="flex h-14 items-center gap-2 overflow-x-auto px-4 lg:gap-4 lg:px-7">
        <Link
          to="/"
          className="mr-2 shrink-0 rounded-md font-heading text-xl font-bold tracking-tight outline-none focus-outline lg:mr-6"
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
                      'flex items-center gap-2 rounded-[10px] px-3 py-1.5 text-sm transition-colors outline-none focus-outline',
                      active
                        ? 'nav-current text-foreground'
                        : 'text-muted-foreground hover:bg-nav-hover hover:text-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {/* Seven links with names need up to 1,255px (with the queue's widest status),
                      and a scrolling page's bar 15px more, so the names hide below 1280px (How it
                      works, design 3.2): the bar never scrolls sideways in a window that shows
                      them. */}
                    <span className="max-[80rem]:sr-only">{label}</span>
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

/**
 * App frame: the page's glows behind everything (#263), the top bar, the current screen, and the
 * API's health at the foot of the page. A screen that marks itself `data-fit-screen` gets the
 * window's exact height and width instead of a centred page, when the window is large enough (the
 * `fit` variant in index.css), so nothing scrolls but the screen's own parts. A screen that marks
 * itself `data-full-window` gets the whole window under the top bar: no width limit, no padding, no
 * footer, no glows, and nothing scrolls (How it works, design 3.3).
 */
export function AppShell(): ReactElement {
  return (
    <GlowsProvider>
      <div className="group/shell flex min-h-svh flex-col overflow-x-clip fit:has-data-fit-screen:h-svh has-data-full-window:h-svh has-data-full-window:overflow-hidden">
        <TopBar />
        {/* Final mix's page (research design §33): up to 1520px with 28px each side, so 1384px of
          content at 1440px; 14px each side in a narrow window. A full-bleed scoreboard sits right
          under the bar, so the page has no top padding then; the shell clips its overflow, as
          `100vw` includes the scrollbar. */}
        <main className="mx-auto w-full max-w-380 flex-1 px-7 py-6 max-lg:px-3.5 max-lg:group-has-data-fit-screen/shell:py-4 fit:group-has-data-fit-screen/shell:min-h-0 fit:group-has-data-fit-screen/shell:py-3 has-data-full-bleed:pt-0! has-data-full-window:max-w-none has-data-full-window:p-0!">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-380 px-7 pb-4 max-lg:px-3.5 fit:group-has-data-fit-screen/shell:pb-2 group-has-data-full-window/shell:hidden">
          <ApiStatus />
        </footer>
      </div>
    </GlowsProvider>
  )
}
