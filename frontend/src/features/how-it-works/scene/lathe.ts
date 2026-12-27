// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The lathe that turns a piece (design 8.2): a profile is radius against height, drawn in steps from
// the middle of the floor over the outside to the middle of the top, and becomes the points a piece is turned from. Plain numbers, no three.js.

/** One step of a profile: `foot(radius, height)`, a line to (r, y), a cubic Bézier, or an arc. */
export type ProfileStep =
  | readonly ['foot', number, number]
  | readonly ['line', number, number]
  | readonly [
      'curve',
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
    ]
  /** Centre r, centre y, radius, from and to angle in degrees. */
  | readonly ['arc', number, number, number, number, number]

/**
 * The foot every piece stands on, drawn for radius 1.6 and height 0.9. `foot(radius, height)` is this
 * one with every point scaled, so its arcs become slightly elliptical.
 */
const FOOT = {
  radius: 1.6,
  height: 0.9,
  profile: [
    ['line', 0, 0],
    ['line', 1.5, 0],
    ['arc', 1.5, 0.1, 0.1, -90, 0],
    ['line', 1.6, 0.2],
    ['arc', 1.5, 0.2, 0.1, 0, 90],
    ['line', 1.38, 0.3],
    ['arc', 1.38, 0.4, 0.1, 270, 90],
    ['arc', 1.38, 0.6, 0.1, -90, 90],
    ['line', 1.2, 0.71],
    ['arc', 1.12, 0.79, 0.08, -90, 90],
  ],
} as const satisfies { radius: number; height: number; profile: readonly ProfileStep[] }

/** A point of a profile: radius and height. */
export type ProfilePoint = readonly [number, number]

/** How many straight steps a Bézier curve becomes. */
const CURVE_STEPS = 24
/** An arc becomes one straight step for each so many degrees, and never fewer than the least. */
const ARC_DEGREES_PER_STEP = 10
const LEAST_ARC_STEPS = 6

/** The points of a profile, in the order it is drawn, without repeats and never inside the axis. */
export function profilePoints(profile: readonly ProfileStep[]): ProfilePoint[] {
  const points: ProfilePoint[] = []
  for (const step of profile) {
    switch (step[0]) {
      case 'foot': {
        const [, radius, height] = step
        for (const [r, y] of profilePoints(FOOT.profile))
          points.push([(r * radius) / FOOT.radius, (y * height) / FOOT.height])
        break
      }
      case 'line':
        points.push([step[1], step[2]])
        break
      case 'curve': {
        const [, p0, p1, p2, p3] = step
        for (let i = 0; i <= CURVE_STEPS; i++) {
          const t = i / CURVE_STEPS
          const u = 1 - t
          const a = u * u * u
          const b = 3 * u * u * t
          const c = 3 * u * t * t
          const d = t * t * t
          points.push([
            a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
            a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
          ])
        }
        break
      }
      case 'arc': {
        const [, cr, cy, radius, from, to] = step
        const steps = Math.max(
          LEAST_ARC_STEPS,
          Math.ceil(Math.abs(to - from) / ARC_DEGREES_PER_STEP),
        )
        for (let i = 0; i <= steps; i++) {
          const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180
          points.push([cr + radius * Math.cos(angle), cy + radius * Math.sin(angle)])
        }
        break
      }
    }
  }
  const out: ProfilePoint[] = []
  for (const [r, y] of points) {
    const last = out.at(-1)
    if (last === undefined || Math.hypot(r - last[0], y - last[1]) > 1e-4)
      out.push([Math.max(0, r), y])
  }
  return out
}

/** The radius where the profile first reaches height `y`. */
export function radiusAt(points: readonly ProfilePoint[], y: number): number {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a === undefined || b === undefined || a[1] === b[1]) continue
    if ((a[1] - y) * (b[1] - y) <= 0) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
  }
  return 0
}

/** Where the segment from `a` to `b` crosses each of the heights `cuts`, in their order. */
function crossings(a: ProfilePoint, b: ProfilePoint, cuts: readonly number[]): ProfilePoint[] {
  return cuts
    .filter((cut) => (a[1] - cut) * (b[1] - cut) < 0)
    .map((cut) => {
      const t = (cut - a[1]) / (b[1] - a[1])
      return [a[0] + (b[0] - a[0]) * t, cut]
    })
}

/** The heights a piece is cut at, with its floor and its top, which need not be where its profile ends. */
export function sliceBounds(points: readonly ProfilePoint[], cuts: readonly number[]): number[] {
  return [0, ...cuts, Math.max(...points.map(([, y]) => y))]
}

/** The part of the profile between two heights, with the points where it crosses them. */
export function clip(points: readonly ProfilePoint[], low: number, high: number): ProfilePoint[] {
  const out: ProfilePoint[] = []
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    if (point === undefined) continue
    const before = points[i - 1]
    if (before !== undefined) out.push(...crossings(before, point, [low, high]))
    if (point[1] >= low - 1e-6 && point[1] <= high + 1e-6) out.push(point)
  }
  return out
}
