import type { ReactElement } from 'react'

/** A top-bar icon: drawn for the eye only, its page's name says what it is. */
export type NavIcon = (props: Readonly<{ className?: string }>) => ReactElement

/**
 * Final mix's line icons for the pages (research design §33.4, Final mix comparison S8): its own
 * 24-unit paths with a 1.8 stroke, drawn at the app's 16px.
 */
function lineIcon(path: string): NavIcon {
  return function LineIcon({ className }) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d={path} />
      </svg>
    )
  }
}

export const HomeIcon = lineIcon('M4 11l8-7 8 7v9h-5v-6H9v6H4z')
export const ExperimentsIcon = lineIcon(
  'M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.4 2h12.2a1.5 1.5 0 0 0 1.4-2L14 9V3M7.5 15h9',
)
export const CompareIcon = lineIcon('M5 20V11M12 20V4M19 20v-6M3 20h18')
export const SetupsIcon = lineIcon('M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5')
export const ModelsIcon = lineIcon('M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5')
export const SpendingIcon = lineIcon('M3 6h18v13H3zM3 10h18M16 15h2')
/** A pawn cut into slices (How it works, design 3.2). */
export const HowItWorksIcon = lineIcon(
  'M12 3a3.2 3.2 0 1 1 0 6.4a3.2 3.2 0 0 1 0-6.4M8.5 12.4h7M10.4 15.2h3.2l1.2 2.6H9.2zM6.5 21h11',
)
