/**
 * Item `index` (0-based) of `list`. Throws rather than return `undefined`, so a test reads an item
 * it expects to exist without a cast (CODING_STANDARDS TS-3).
 */
export function nth<T>(list: ArrayLike<T>, index: number): T {
  const item: T | undefined = index >= 0 ? list[index] : undefined
  if (item === undefined) throw new RangeError(`No item ${index} in a list of ${list.length}`)
  return item
}
