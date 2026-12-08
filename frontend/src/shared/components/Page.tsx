import type { ReactNode } from 'react'

/** Standard page frame: one h1 per screen, then the screen's content. */
export function Page({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </section>
  )
}
