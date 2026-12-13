import * as React from 'react'
import { cn } from 'cn'
import { Switch as SwitchPrimitive } from 'radix-ui'

/**
 * KingsTurn (research design §33): Final mix's switch, a 42×24 track with an 18px white knob that
 * slides with a small spring; on in the switch orange (`--switch-on`), off a faint track. With
 * reduced motion the knob moves at once.
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer group/switch relative inline-flex h-6 w-10.5 shrink-0 items-center rounded-full border-0 transition-colors duration-200 outline-none focus-outline after:absolute after:-inset-x-3 after:-inset-y-2 aria-invalid:ring-3 aria-invalid:ring-destructive/40 data-checked:bg-switch-on data-unchecked:bg-switch-off data-disabled:cursor-not-allowed data-disabled:opacity-40 motion-reduce:transition-none',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4.5 translate-x-0.75 rounded-full bg-switch-knob transition-transform duration-250 ease-[cubic-bezier(.3,1.5,.5,1)] data-checked:translate-x-5.25 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
