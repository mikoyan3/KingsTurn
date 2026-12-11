import type { ReactElement, ReactNode } from 'react'

/**
 * Standard page frame: one h1 per screen, then the screen's content on a glass panel over the
 * page's glows (product design §11).
 */
export function Page({
  title,
  children,
}: Readonly<{ title: string; children?: ReactNode }>): ReactElement {
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
      {children !== undefined && (
        <div className="glass-panel flex min-w-0 flex-col gap-4 p-6">{children}</div>
      )}
    </section>
  )
}
