// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.

/**
 * A token as a chip shows it, in the panel and in the scene: a space as `·`, a line break as `↵`
 * (design 6.1).
 */
export function shownToken(token: string): string {
  return token.replaceAll(' ', '·').replaceAll('\n', '↵')
}
