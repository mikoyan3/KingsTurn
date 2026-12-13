import type { ReactElement, ReactNode } from 'react'

/**
 * Standard page frame: one h1 per screen, then the screen's blocks straight on the page's glows,
 * 20px apart. Each block that needs glass is its own `glass-panel`; nothing wraps the whole page
 * (research design §33, Final mix).
 */
export function Page({
  title,
  children,
}: Readonly<{ title: string; children?: ReactNode }>): ReactElement {
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </section>
  )
}
