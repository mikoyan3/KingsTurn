import { useState, type ReactElement } from 'react'
import { Link } from 'react-router'
import { ExperimentTiles } from '@/features/experiments'
import { useQueueStatus } from '@/features/queue'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { cn } from '@/shared/lib/utils.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { CurrentGame } from './components/CurrentGame.tsx'

/**
 * The first screen (product design §11, #214), in Final mix's look (#256): the running Game, or else
 * the latest result, on the background, above the Experiments. Each part reads its own data and
 * shows its own error, so one failure leaves the rest usable.
 */
export function HomePage(): ReactElement {
  const queue = useQueueStatus()
  const running = queue.data?.running?.id ?? null
  // Remembered once it is over: what it changed is read again, and it stays shown until then.
  const [lastRunning, setLastRunning] = useState(running)
  if (running !== null && running !== lastRunning) setLastRunning(running)
  const riseIn = useMotionClass('rise-in-children')

  return (
    // The game and the Experiments rise in one after the other (#263).
    <div className={cn('flex flex-col gap-5', riseIn)}>
      <CurrentGame queue={queue} running={running} lastRunning={lastRunning} />
      <section aria-labelledby="your-experiments" className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="your-experiments" className="text-2xl font-bold tracking-tight">
            Your experiments
          </h2>
          <Link to="/experiments/new" className={buttonVariants({ variant: 'outline' })}>
            New experiment
          </Link>
        </div>
        <ExperimentTiles running={running} lastRunning={lastRunning} />
      </section>
    </div>
  )
}
