/**
 * Item `index` of a list from the facts. The facts' own checks guarantee the items the page reads,
 * so a missing one is a broken facts file and throws, rather than showing a made-up value.
 */
export function nth<T>(list: readonly T[], index: number): T {
  const item = list[index]
  if (item === undefined) throw new RangeError(`The facts have no item ${String(index)}`)
  return item
}
