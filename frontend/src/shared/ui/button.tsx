import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Slot } from 'radix-ui'

/** The neutral glass pill, shared by the variants screens use for secondary actions. */
const NEUTRAL_GLASS =
  'glass-secondary hover:bg-glass-secondary-hover aria-expanded:bg-glass-secondary-hover'

const buttonVariants = cva(
  // KingsTurn (research design §33): Final mix's 3px focus outline 2px away, a press to 96%, 40%
  // when disabled, and a selected choice (`aria-pressed`) in white, whatever its variant.
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all outline-none select-none focus-outline active:not-aria-[haspopup]:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-40 aria-pressed:glass-selected aria-pressed:hover:bg-glass-selected aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // KingsTurn: buttons are pills with one thin edge (product design §9, §11, §11.1).
        // `default` is the primary button (light: white; dark: Final mix's orange); `outline`
        // and `secondary` are the secondary one (light: orange-tinted glass; dark: plain glass),
        // so screens written for shadcn's variants get the look too. Text stays the foreground
        // colour on all of them, because white on the dark theme's orange fails WCAG AA. `ghost`
        // is a pill, clear until hovered. Tokens and measured contrast live in src/index.css.
        default: 'glass-primary hover:bg-glass-primary-hover',
        // The plain glass chip, for status controls such as the queue in the top bar.
        glass: 'glass text-foreground hover:bg-glass-hover aria-expanded:bg-glass-hover',
        outline: NEUTRAL_GLASS,
        secondary: NEUTRAL_GLASS,
        ghost:
          'text-foreground hover:border-glass-border hover:bg-glass-hover aria-expanded:border-glass-border aria-expanded:bg-glass-hover',
        destructive:
          'bg-destructive/10 text-destructive hover:bg-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        // Pills: every size stays fully rounded, with room either side of the text.
        default:
          'h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-3 text-[0.8rem] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-10 gap-1.5 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4',
        icon: 'size-9',
        'icon-xs': "size-6 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
