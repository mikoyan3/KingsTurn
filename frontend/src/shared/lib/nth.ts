/**
 * Item `index` (0-based) of `list`, where the item is expected to exist: throws rather than return
 * `undefined`, so no caller needs a cast (CODING_STANDARDS TS-3) or shows a made-up value.
 */
export function nth<T>(list: ArrayLike<T>, index: number): T {
  const item: T | undefined = index >= 0 ? list[index] : undefined
  if (item === undefined) throw new RangeError(`No item ${index} in a list of ${list.length}`)
  return item
}
