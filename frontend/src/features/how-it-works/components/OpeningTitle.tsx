// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, Ref } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { OpeningPhase } from '../sceneContract.ts'
import { UI } from '../words.ts'

/**
 * What lies over the picture during the opening sequence (design 15): the empty window the picture fades in
 * from, the letterbox bars, and the title card. It covers the page under the top bar, so a click on it
 * reaches nothing else. The scene's clock says when a phase comes; the fades within one are CSS. The bars take
 * as long to open as the last phase lasts (`scene/opening.ts`), and `arrive-in` in `index.css` ends with them.
 */
export function OpeningTitle({
  ref,
  phase,
}: Readonly<{ ref: Ref<HTMLDivElement>; phase: OpeningPhase }>): ReactElement {
  const isTitle = phase === 'title'
  const isArrival = phase === 'arrival'
  const bar = 'absolute inset-x-0 h-[12vh] bg-(--letterbox) transition-transform duration-1400'
  return (
    <div ref={ref} className="fixed inset-0 z-30 overflow-hidden">
      <div
        className={cn(
          'absolute inset-0 bg-background transition-opacity delay-600 duration-700',
          !isTitle && 'opacity-0',
        )}
      />
      {/* The upper bar begins under the app's top bar (56px), whose glass would show it through its links. */}
      <div className="absolute inset-x-0 top-14 bottom-0 overflow-hidden">
        <div className={cn(bar, 'top-0', isArrival && '-translate-y-full')} />
        <div
          className={cn(bar, 'bottom-0 grid place-items-center', isArrival && 'translate-y-full')}
        >
          <p className="text-[13px] tracking-[0.08em] text-(--letterbox-text)">{UI.opening.skip}</p>
        </div>
        <div
          className={cn(
            'absolute inset-0 grid place-content-center justify-items-center gap-3 px-7 text-center transition-opacity duration-600',
            !isTitle && 'opacity-0',
          )}
        >
          <p className="title-in text-[13px] font-bold tracking-[0.32em] text-muted-foreground uppercase">
            {UI.opening.kicker}
          </p>
          <p className="title-in font-heading text-[clamp(44px,6vw,84px)] leading-none font-bold tracking-[-0.03em] [--title-in-delay:0.15s]">
            {UI.opening.title}
          </p>
          <p className="title-in text-lg text-balance text-muted-foreground [--title-in-delay:0.3s]">
            {UI.opening.sub}
          </p>
        </div>
      </div>
    </div>
  )
}
