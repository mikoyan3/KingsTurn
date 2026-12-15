import type { ReactElement, ReactNode } from 'react'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'

/**
 * Standard page frame: one h1 per screen, then the screen's blocks straight on the page's glows,
 * 20px apart. Each block that needs glass is its own `glass-panel`; nothing wraps the whole page
 * (research design §33, Final mix). `action` (the screen's main button) sits at the right of the title;
 * `subtitle` is one muted line under it saying what the page is for (§33.18). The title and the
 * blocks rise in one after another (#263), unless the reader asks for reduced motion.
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
  const riseIn = useMotionClass('rise-in-children')
  const h1 = <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
  const heading =
    subtitle === undefined ? (
      h1
    ) : (
      // Final mix's subtitle: 6px under the title and 16px over the first block (#264).
      <div className="-mb-1 flex min-w-0 flex-col gap-1.5">
        {h1}
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
    )
  return (
    <section className={cn('flex min-w-0 flex-col gap-5', riseIn)}>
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
