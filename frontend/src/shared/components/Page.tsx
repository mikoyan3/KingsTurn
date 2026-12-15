import type { ReactElement, ReactNode } from 'react'

/**
 * Standard page frame: one h1 per screen, then the screen's blocks straight on the page's glows,
 * 20px apart. Each block that needs glass is its own `glass-panel`; nothing wraps the whole page
 * (research design §33, Final mix). `action` (the screen's main button) sits at the right of the title;
 * `subtitle` is one muted line under it saying what the page is for (§33.18).
 */
export function Page({
  title,
  subtitle,
  action,
  children,
}: Readonly<{
  title: string
  subtitle?: string
  action?: ReactNode
  children?: ReactNode
}>): ReactElement {
  const h1 = <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
  const heading =
    subtitle === undefined ? (
      h1
    ) : (
      <div className="flex min-w-0 flex-col gap-1">
        {h1}
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
    )
  return (
    <section className="flex min-w-0 flex-col gap-5">
      {action === undefined ? (
        heading
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {heading}
          <div className="ml-auto">{action}</div>
        </div>
      )}
      {children}
    </section>
  )
}
