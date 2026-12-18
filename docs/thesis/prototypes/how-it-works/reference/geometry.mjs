// REFERENCE for the "How it works" page (docs/thesis/how-it-works-page.md, section 8): the six pieces,
// where they stand, and the channels between them. Scene units; y is up; heights from the floor of
// the piece. A profile is drawn from bottom to top with: foot(radius, height), line to (r, y), curve (cubic
// Bezier, four points) and arc (centre r, centre y, radius, from angle, to angle in degrees).

/**
 * The foot every piece stands on, drawn for radius 1.6 and height 0.9 with the same line and arc as a
 * profile. foot(radius, height) in a profile is this one with every point scaled: r by radius / 1.6, y
 * by height / 0.9 (so the arcs become slightly elliptical).
 */
export const FOOT = {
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
}

export const PIECES = {
  position: {
    name: 'Pawn',
    pos: [-13.5, 2],
    height: 3.7,
    exit: 3.7,
    cuts: [0.78, 1.9, 2.35],
    gap: 2.0,
    profile: [
      ['foot', 1.35, 0.78],
      ['curve', [0.92, 0.78], [0.66, 0.92], [0.46, 1.5], [0.42, 2.12]],
      ['curve', [0.42, 2.12], [0.5, 2.2], [0.74, 2.22], [0.8, 2.27]],
      ['arc', 0.8, 2.31, 0.04, -90, 90],
      ['line', 0.5, 2.36],
      ['line', 0.4, 2.42],
      ['arc', 0, 3.0, 0.7, -55, 90],
    ],
  },
  setup: {
    name: 'Bishop',
    pos: [-8.1, 0.7],
    height: 5.12,
    exit: 5.12,
    cuts: [0.8, 2.2, 3.4, 4.25],
    gap: 2.0,
    profile: [
      ['foot', 1.45, 0.8],
      ['curve', [0.98, 0.8], [0.7, 0.98], [0.47, 1.9], [0.43, 3.0]],
      ['curve', [0.43, 3.0], [0.5, 3.1], [0.76, 3.12], [0.84, 3.18]],
      ['arc', 0.84, 3.23, 0.05, -90, 90],
      ['line', 0.55, 3.3],
      ['line', 0.42, 3.4],
      ['curve', [0.42, 3.42], [0.86, 3.6], [0.82, 4.3], [0.36, 4.68]],
      ['line', 0.16, 4.76],
      ['line', 0.12, 4.8],
      ['arc', 0, 4.95, 0.17, -62, 90],
    ],
  },
  model: {
    name: 'Queen',
    pos: [-2.7, 0],
    height: 5.83,
    exit: 5.825,
    cuts: [0.92, 3.5, 4.12],
    gap: 1.9,
    profile: [
      ['foot', 1.6, 0.9],
      ['curve', [1.06, 0.89], [0.78, 1.05], [0.52, 1.8], [0.46, 3.28]],
      ['line', 0.47, 3.42],
      ['curve', [0.47, 3.42], [0.5, 3.58], [0.7, 3.64], [0.86, 3.68]],
      ['arc', 0.86, 3.74, 0.06, -90, 90],
      ['line', 0.68, 3.83],
      ['arc', 0.64, 3.9, 0.07, -90, 90],
      ['line', 0.54, 4.02],
      ['line', 0.5, 4.1],
      ['curve', [0.5, 4.12], [0.5, 4.42], [0.8, 4.82], [1.02, 5.16]],
      ['line', 1.05, 5.21],
      ['line', 1.05, 5.26],
      ['line', 1.01, 5.3],
      ['line', 0.8, 5.29],
      ['line', 0.52, 5.255],
      ['line', 0.3, 5.245],
      ['line', 0.19, 5.26],
      ['line', 0.14, 5.31],
      ['line', 0.13, 5.34],
      ['arc', 0, 5.58, 0.245, -62, 90],
    ],
  },
  tools: {
    name: 'Knight',
    pos: [2.7, 0],
    height: 4.75,
    exit: 4.27,
    cuts: [0.5, 0.85, 1.3],
    gap: 2.0,
    profile: [
      ['foot', 1.5, 0.8],
      ['curve', [1.02, 0.8], [0.86, 0.9], [0.8, 1.1], [0.84, 1.22]],
      ['line', 0.84, 1.3],
      ['curve', [0.84, 1.3], [0.86, 1.38], [0.94, 1.42], [1.05, 1.42]],
      ['line', 1.08, 1.47],
      ['line', 1.04, 1.53],
      ['line', 0.6, 1.55],
      ['line', 0, 1.55],
    ],
  },
  rules: {
    name: 'Rook',
    pos: [8.1, 0.7],
    height: 4.5,
    exit: 3.9,
    cuts: [0.75, 1.9, 3.0, 3.55],
    gap: 2.0,
    profile: [
      ['foot', 1.5, 0.75],
      ['curve', [1.03, 0.75], [0.96, 0.95], [0.9, 2.2], [0.9, 3.28]],
      ['curve', [0.9, 3.28], [0.96, 3.34], [1.08, 3.36], [1.12, 3.42]],
      ['arc', 1.1, 3.47, 0.05, -90, 90],
      ['line', 1.06, 3.55],
      ['line', 1.08, 3.62],
      ['line', 1.14, 4.0],
      ['line', 1.12, 4.06],
      ['line', 0.8, 4.06],
      ['line', 0.78, 3.9],
      ['line', 0, 3.9],
    ],
  },
  referee: {
    name: 'King',
    pos: [13.5, 2],
    height: 6.62,
    cuts: [0.95, 3.7, 4.15],
    gap: 2.0,
    profile: [
      ['foot', 1.65, 0.95],
      ['curve', [1.1, 0.95], [0.82, 1.12], [0.55, 2.1], [0.5, 3.6]],
      ['curve', [0.5, 3.6], [0.55, 3.72], [0.9, 3.76], [0.98, 3.82]],
      ['arc', 0.98, 3.88, 0.06, -90, 90],
      ['line', 0.74, 3.96],
      ['arc', 0.72, 4.03, 0.07, -90, 90],
      ['line', 0.58, 4.12],
      ['line', 0.54, 4.2],
      ['curve', [0.54, 4.2], [0.56, 4.6], [0.9, 5.0], [1.02, 5.3]],
      ['line', 1.04, 5.36],
      ['line', 0.98, 5.42],
      ['curve', [0.98, 5.42], [0.8, 5.66], [0.4, 5.72], [0.2, 5.74]],
      ['line', 0, 5.76],
    ],
  },
}

// The Knight's head: a closed outline in the piece's x-y plane (it looks toward the Queen, -x),
// y counted from the top of the collar. `depth` is extruded evenly to both sides of the x-y plane; the
// bevel starts inside the outline (bevelOffset), so the finished head is no wider than the outline.
export const KNIGHT_HEAD = {
  base: 1.5,
  depth: 0.5,
  bevel: 0.24,
  bevelSize: 0.14,
  bevelOffset: -0.14,
  bevelSegments: 8,
  path: [
    ['M', 0.78, 0],
    ['L', -0.7, 0],
    ['C', -0.84, 0.36, -0.7, 0.82, -0.42, 1.12],
    ['C', -0.28, 1.28, -0.36, 1.44, -0.54, 1.46],
    ['C', -0.78, 1.5, -0.96, 1.36, -1.12, 1.3],
    ['C', -1.3, 1.24, -1.44, 1.38, -1.42, 1.56],
    ['C', -1.4, 1.76, -1.26, 1.9, -1.12, 2.06],
    ['C', -0.94, 2.28, -0.84, 2.5, -0.6, 2.7],
    ['L', -0.5, 3.1],
    ['L', -0.22, 2.82],
    ['C', 0.28, 2.76, 0.72, 2.34, 0.88, 1.72],
    ['C', 1.02, 1.18, 0.96, 0.58, 0.78, 0],
  ],
}

export const CHANNELS = [
  {
    id: 'position-setup',
    from: 'position',
    to: 'setup',
    colour: 'blue',
    lift: 0.9,
    drop: 1.15,
    side: 0,
  },
  { id: 'setup-model', from: 'setup', to: 'model', colour: 'blue', lift: 0.9, drop: 1.1, side: 0 },
  {
    id: 'model-tools',
    from: 'model',
    to: 'tools',
    colour: 'orange',
    lift: 0.9,
    drop: 0.75,
    side: 0.9,
  },
  {
    id: 'tools-model',
    from: 'tools',
    to: 'model',
    colour: 'blue',
    lift: -0.3,
    drop: 0.75,
    side: -0.9,
  },
  {
    id: 'tools-rules',
    from: 'tools',
    to: 'rules',
    colour: 'orange',
    lift: 0.9,
    drop: 1.15,
    side: 0,
  },
  {
    id: 'rules-referee',
    from: 'rules',
    to: 'referee',
    colour: 'green',
    lift: 0.9,
    drop: 1.1,
    side: 0,
  },
]

// Parts that are not turned on the lathe. They ride on the piece's top slice.
/** The Queen's crown: balls on the rim. */
export const CROWN = { count: 8, ball: 0.105, radius: 0.97, y: 5.36, firstAngle: 22.5 }
/** The Rook's battlements: ring sectors standing on the rim, bevelled by 0.03 with an offset of -0.03. */
export const MERLONS = {
  count: 6,
  inner: 0.8,
  outer: 1.1,
  width: 36,
  firstAngle: 12,
  y: 4.07,
  height: 0.4,
}
/** The King's cross: an outline in the x-y plane, y counted from the crown, bevelled outward. */
export const CROSS = {
  y: 5.74,
  depth: 0.12,
  bevel: 0.04,
  bevelSize: 0.03,
  outline: [
    [-0.13, 0],
    [-0.09, 0.3],
    [-0.3, 0.3],
    [-0.3, 0.5],
    [-0.09, 0.5],
    [-0.09, 0.8],
    [0.09, 0.8],
    [0.09, 0.5],
    [0.3, 0.5],
    [0.3, 0.3],
    [0.09, 0.3],
    [0.13, 0],
  ],
}

/**
 * The points a channel runs through (a centripetal Catmull-Rom curve, tube radius 0.035). `a` and
 * `b` are the pieces' axes on the floor, `d` the unit vector from b to a.
 */
export function channelPoints(channel) {
  const A = PIECES[channel.from],
    B = PIECES[channel.to]
  const a = { x: A.pos[0], z: A.pos[1] },
    b = { x: B.pos[0], z: B.pos[1] }
  const length = Math.hypot(a.x - b.x, a.z - b.z)
  const d = { x: (a.x - b.x) / length, z: (a.z - b.z) / length }
  const foot = B.profile[0][1]
  const gate = { x: b.x + d.x * (foot + 0.02), z: b.z + d.z * (foot + 0.02) }
  const from = (distance) => ({ x: gate.x + d.x * distance, z: gate.z + d.z * distance })
  const drop = from(channel.drop),
    turn = from(channel.drop * 0.55)
  const apex = Math.max(A.height, B.height) + channel.lift
  const s = channel.side
  return [
    [a.x, A.exit + 0.02, a.z],
    [a.x, A.exit + 0.57, a.z],
    [(a.x + drop.x) / 2, apex, (a.z + drop.z) / 2 + s * 0.5],
    [drop.x, apex * 0.72, drop.z + s],
    [drop.x, apex * 0.3, drop.z + s],
    [turn.x, 0.28, turn.z + s * 0.4],
    [gate.x, 0.155, gate.z],
  ]
}
