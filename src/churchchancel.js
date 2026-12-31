// Fixed fittings at the east end. Proportions and colours estimated from the Commons photographs
// “Tampere, cattedrale, int. 04.JPG”, “Tampereen tuomiokirkko 11.JPG” and “Interior Tampere Cathedral Finland 01.jpg”.
// For the stone courses and cloth see the diocesan gallery of 24.11.2024, tampereenhiippakunta.fi/ajankohtaista/34262/.
// Work in the same local metres as churchgeo. The piano and seat have their own collision footprints.
const stone = [0.255, 0.235, 0.212],
  marble = [0.41, 0.39, 0.35],
  wine = [0.105, 0.0045, 0.009],
  iron = [0.024, 0.02, 0.017],
  brass = [0.4, 0.245, 0.082],
  silver = [0.37, 0.36, 0.33],
  tau = 2 * Math.PI

export function chancel(geo) {
  altar(geo)
  pulpit(geo)
  globe(geo)
  boards(geo)
  piano(geo)
}

// The two vases stand inboard of the pairs of candles. Stems flare out from the neck.
// Both sides of the folded petals are visible from the gallery and the centre aisle.
function flowers({ lathe, rod, surf, K }, x, phase) {
  const z = 39.05,
    green = [0.034, 0.089, 0.019]
  lathe(
    x,
    z,
    [
      [0.065, 1.665],
      [0.076, 1.67],
      [0.076, 1.678],
      [0.071, 1.681],
      [0.061, 1.71],
      [0.057, 1.84],
      [0.073, 1.898],
      [0.079, 1.902],
      [0.079, 1.909],
      [0.076, 1.913],
      [0.069, 1.912],
      [0.055, 1.9],
      [0.003, 1.895]
    ],
    (_, i, j) => shade(silver, j >= 10 ? 0.23 : j === 3 ? 0.46 : 1 + 0.16 * Math.cos(i * 2.7)),
    K.METAL,
    { n: 24 }
  )
  // Cupped petals with a dark throat and a folded, lighter lip. Each
  // section describes radius, height, half-width, curl and brightness.
  const petal = [
      [0, 0, 0.004, 0, 0.36],
      [0.012, 0.014, 0.017, 0.007, 0.57],
      [0.024, 0.035, 0.022, 0.006, 0.98],
      [0.041, 0.045, 0.013, -0.004, 1.18]
    ],
    blade = [
      [0, 0, 0.002, 0, 0.36],
      [0.028, 0.02, 0.012, -0.005, 0.59],
      [0.069, 0.036, 0.014, -0.006, 0.94],
      [0.106, 0.033, 0.0006, 0, 0.75]
    ]
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + phase,
      d = 0.048 * Math.sqrt(i),
      cx = x + d * Math.cos(a),
      cz = z + d * Math.sin(a),
      y = 2.147 - 3.6 * d * d + 0.025 * Math.sin(7 * a)
    rod([x, 1.858, z], [cx, y, cz], 0.003, green, K.PLASTER, 4)
    for (let j = 0; j < 10; j++) {
      const leaf = j >= 8,
        inner = j >= 5 && !leaf,
        t = a + (leaf ? (j - 8) * 1.95 : inner ? 0.64 + ((j - 5) * tau) / 3 : (j * tau) / 5),
        c = leaf ? green : i % 4 === 0 ? [0.86, 0.57, 0.34] : j % 2 ? [0.49, 0.029, 0.055] : [0.32, 0.013, 0.027],
        f = leaf ? (j === 8 ? 0.35 : 0.59) : 0,
        profile = leaf ? blade : petal,
        size = 0.9 + 0.17 * Math.sin(a + 4 * j),
        P = profile.map(([r, h, w, curl]) =>
          [-1, 0, 1].map((side) => {
            const u = r * size * (inner ? 0.54 : 1),
              v = w * side * (inner ? 0.67 : 1)
            return [
              cx + (x - cx) * f + u * Math.cos(t) - v * Math.sin(t),
              y + (1.858 - y) * f + h * (inner ? 1.14 : size) + Math.abs(side) * curl + u * 0.36 * Math.sin(t + phase),
              cz + (z - cz) * f + u * Math.sin(t) + v * Math.cos(t)
            ]
          })
        )
      for (const sign of [-1, 1])
        surf(
          P,
          (_, row, col) => shade(c, profile[row][4] * (col === 1 ? 1.13 : 0.85) * (sign < 0 ? 0.84 : 1)),
          K.PLASTER,
          { ref: () => [-Math.cos(t) * sign, sign, -Math.sin(t) * sign] }
        )
    }
  }
}

const shade = (c, a) => c.map((v) => v * a)

// Horizontal sections of a moulding. Each row gives the inset, height and fraction
// of light reaching the surface. The narrow dark returns run all the way around the ends.
function course({ surf }, x0, x1, z0, z1, profile, colour, k, radius = 0.008) {
  if (x0 > x1) [x0, x1] = [x1, x0]
  const centre = [(x0 + x1) / 2, (profile[0][1] + profile.at(-1)[1]) / 2, (z0 + z1) / 2]
  const rings = profile.map(([d, y]) => {
    const front = []
    for (const x of [x0, x1]) {
      const s = x < centre[0] ? 1 : -1
      for (let i = 0; i <= 2; i++) {
        const a = ((s === 1 ? i : 2 - i) * Math.PI) / 4
        front.push([x + s * (d + radius * (1 - Math.cos(a))), y, z0 + d + radius * (1 - Math.sin(a))])
      }
    }
    const back = front.map(([x, y, z]) => [x, y, z0 + z1 - z])
    return [...front, ...back.reverse(), front[0]]
  })
  const colourAt = (_, i, j) => shade(colour, profile[j][2])
  surf(
    rings[0].map((_, i) => rings.map((r) => r[i])),
    colourAt,
    k,
    { ref: (p) => p.map((v, i) => v - centre[i]) }
  )
  for (const s of [-1, 1]) {
    const edge = rings.at(s === 1 ? -1 : 0)
    surf([edge.slice(0, 6), edge.slice(6, 12).reverse()], shade(colour, profile.at(s === 1 ? -1 : 0)[2]), k, {
      ref: () => [0, s, 0]
    })
  }
}

function edgeProfile(bottom, top, r) {
  return [
    [r, bottom, 0.46],
    [r * 0.24, bottom + r * 0.28, 0.68],
    [0, bottom + r, 0.89],
    [0, top - r, 0.98],
    [r * 0.24, top - r * 0.28, 1.08],
    [r, top, 1]
  ]
}

// Broad rolled cushion with a sewn welt, seam shadow and a dark base at the floor.
function cushion(geo, x0, x1, z0, z1, bottom, top, colour) {
  const r = Math.min(0.032, (top - bottom) * 0.32)
  course(
    geo,
    x0,
    x1,
    z0,
    z1,
    [
      [r * 0.75, bottom, 0.28],
      [r * 0.2, bottom + r * 0.4, 0.65],
      [r * 0.12, top - 1.42 * r, 0.81],
      [0, top - 1.26 * r, 1.1],
      [r * 0.12, top - 1.12 * r, 0.58],
      [r * 0.24, top - 0.9 * r, 0.74],
      [r * 0.42, top - 0.48 * r, 1.07],
      [r, top - 0.11 * r, 1.04],
      [2 * r, top, 1]
    ],
    colour,
    geo.K.CLOTH,
    r
  )
}

function communionRail(geo, s) {
  const { surf, K } = geo
  const side = (a, b, z0, z1, profile, c) => course(geo, s * a, s * b, z0, z1, profile, c, K.GRANITE)
  side(
    1.026,
    5.224,
    35.694,
    35.927,
    [
      [0.01, 0.506, 0.37],
      [0.003, 0.525, 0.58],
      [0, 0.656, 0.54],
      [0, 0.697, 0.96],
      [0, 0.891, 1],
      [0.005, 0.9, 0.52],
      [0, 0.906, 0.93],
      [0, 0.918, 0.97],
      [0.006, 0.923, 0.48],
      [0, 0.928, 0.74],
      [0, 0.944, 1.04],
      [0.006, 0.953, 1]
    ],
    marble
  )
  // Narrow, deeply cut flutes. A dark inner return on either side of each
  // reveal keeps the stone legible even with the lamps directly overhead.
  const path = [
    [1.03, 35.748, 0.61],
    [1.04, 35.703, 0.97]
  ]
  for (let i = 0; i < 15; i++) {
    const x = 1.323 + Math.floor(i / 5) * 1.31 + (i % 5) * 0.242
    for (const [dx, z, a] of [
      [-0.115, 0.703, 1],
      [-0.086, 0.703, 0.98],
      [-0.077, 0.708, 0.88],
      [-0.067, 0.726, 0.49],
      [-0.058, 0.731, 0.34],
      [0.058, 0.731, 0.34],
      [0.067, 0.726, 0.51],
      [0.077, 0.708, 0.88],
      [0.086, 0.703, 0.98],
      [0.115, 0.703, 1]
    ])
      path.push([x + dx, 35 + z, a])
  }
  path.push([5.213, 35.703, 1], [5.22, 35.748, 0.61])
  const levels = [
    [0.949, 0.54],
    [0.974, 0.96],
    [1.108, 0.96],
    [1.15, 0.59]
  ]
  surf(
    path.map(([x, z]) => levels.map(([y]) => [s * x, y, z])),
    (_, i, j) => shade(marble, path[i][2] * levels[j][1]),
    K.GRANITE,
    { ref: () => [0, 0, -1] }
  )
  side(
    1.022,
    5.228,
    35.69,
    35.932,
    [
      [0.012, 1.145, 0.53],
      [0, 1.156, 0.88],
      [0, 1.166, 0.89],
      [0.006, 1.179, 0.45]
    ],
    marble
  )
  side(0.982, 5.268, 35.661, 35.989, edgeProfile(1.17, 1.271, 0.013), [0.215, 0.205, 0.188])
  for (let i = 0; i < 3; i++) {
    const a = 1.013 + i * 1.408,
      b = a + 1.404
    geo.box(s * a, 0.501, 35.377, s * b, 0.59, 35.713, [0.128, 0.066, 0.029], K.WOOD, 'yYZ')
    cushion(geo, s * a, s * b, 35.369, 35.723, 0.571, 0.695, [0.023, 0.035, 0.012])
  }
}

// The frontal rolls over the slab. The pleats open towards the hem. Darker
// yarn in the return folds gives the cloth depth even under diffuse light.
function frontal({ surf, K }) {
  const colours = [],
    cloth = []
  for (let i = 0; i <= 96; i++) {
    const x = 1.7 * (i / 96 - 0.5),
      fold = (t) =>
        0.62 * Math.cos(21 * x + t * 0.67) + 0.26 * Math.sin(37 * x - 1.5 * t) + 0.12 * Math.cos(58 * x + t),
      hem = 0.711 + 0.01 * fold(1) + 0.004 * Math.sin(8 * x),
      column = [
        [x, 1.674, 38.687],
        [x, 1.674, 38.636],
        [x, 1.669, 38.621],
        [x, 1.655, 38.616]
      ],
      light = [0.86, 0.94, 1.1, 1.02]
    for (const t of [0.09, 0.29, 0.53, 0.76, 0.96, 0.976, 0.986, 1]) {
      const wave = fold(t),
        edge = Math.abs(x) > 0.82 ? 0.008 : 0
      column.push([x, 1.655 + (hem - 1.655) * t, 38.616 - t * (0.022 + 0.033 * wave) + edge * t])
      light.push((0.8 + 0.38 * wave * t) * (t === 0.976 ? 0.52 : t === 1 ? 0.63 : 1))
    }
    cloth.push(column)
    colours.push(light)
  }
  surf(cloth, (_, i, j) => shade(wine, colours[i][j]), K.CLOTH, { ref: () => [0, 1, -1] })
  // Fine gold edging follows the central fold, including the turn over the lip.
  surf(
    [-0.005, 0.005].map((x) => cloth[48].map(([, y, z]) => [x, y + 0.002, z - 0.002])),
    brass,
    K.METAL,
    { ref: () => [0, 1, -1] }
  )
  for (const s of [-1, 1]) {
    const edge = cloth.at(s < 0 ? 0 : -1).slice(3)
    surf([edge, edge.map(([x, y]) => [x, y, 38.641])], shade(wine, 0.56), K.CLOTH, { ref: () => [s, 0, 0] })
  }
}

function altar(geo) {
  const { rod, lathe, K } = geo
  // Dressed stone in two courses with a recessed joint, and a cooler, overhanging slab.
  course(geo, -2.61, 2.61, 38.286, 40.198, edgeProfile(0.506, 0.668, 0.012), stone, K.GRANITE)
  course(
    geo,
    -2.48,
    2.48,
    38.738,
    39.616,
    [
      [0.01, 0.663, 0.34],
      [0, 0.678, 0.62],
      [0, 0.72, 0.92],
      [0, 1.086, 1],
      [0.004, 1.102, 0.67],
      [0.014, 1.116, 0.61]
    ],
    stone,
    K.GRANITE
  )
  course(
    geo,
    -1.76,
    1.76,
    38.741,
    39.6,
    [
      [0.01, 1.107, 0.4],
      [0, 1.123, 0.83],
      [0, 1.346, 1],
      [0, 1.447, 0.88],
      [0.005, 1.519, 0.34]
    ],
    stone,
    K.GRANITE
  )
  for (const [a, b] of [
    [-2.496, -0.991],
    [-0.989, 0.989],
    [0.991, 2.496]
  ])
    course(geo, a, b, 38.634, 39.702, edgeProfile(1.506, 1.665, 0.008), [0.155, 0.148, 0.142], K.GRANITE)
  // Low step and the fringed kneeler directly in front of the altar.
  course(geo, -1.936, 1.936, 38.118, 38.645, edgeProfile(0.503, 0.671, 0.011), stone, K.GRANITE)
  geo.box(-1.598, 0.67, 38.205, 1.598, 0.807, 38.565, shade(wine, 0.36), K.CLOTH, 'yY')
  cushion(geo, -1.614, 1.614, 38.184, 38.576, 0.779, 0.924, shade(wine, 0.77))
  const fringe = Array.from({ length: 321 }, (_, i) => {
    const x = (i / 320 - 0.5) * 3.198
    return [
      [x, 0.806, 38.192],
      [x + 0.002 * Math.sin(i), 0.681 + 0.004 * Math.cos(3.1 * i), 38.196 + 0.003 * Math.sin(i * 4)]
    ]
  })
  geo.surf(fringe, (_, i, j) => shade(wine, (i % 2 ? 0.89 : 0.33) * (j ? 0.64 : 1)), K.CLOTH, { ref: () => [0, 0, -1] })
  for (const s of [-1, 1]) {
    communionRail(geo, s)
    // Triple colonnettes under each projecting end of the altar slab.
    const profile = [
      [0.112, 1.106, 0.41],
      [0.113, 1.132, 0.83]
    ]
    for (let i = 1; i <= 4; i++) {
      const y = 1.132 + i * 0.08
      profile.push([0.11, y - 0.01, 1 - i * 0.085], [0.106, y, 0.49], [0.11, y + 0.005, 0.88 - i * 0.085])
    }
    profile.push([0.115, 1.51, 0.37])
    for (let i = 0; i < 3; i++)
      lathe(s * (1.878 + 0.236 * i), 38.884, profile, (_, u, v) => shade(stone, profile[v][2]), K.GRANITE, { n: 12 })
    flowers(geo, s * 0.928, s)
    for (const x of [1.25, 1.55]) {
      lathe(
        s * x,
        39.1,
        [
          [0.024, 1.785],
          [0.062, 1.806],
          [0.066, 1.816],
          [0.066, 1.825],
          [0.06, 1.827],
          [0.033, 1.828],
          [0.021, 1.831]
        ],
        silver,
        K.METAL,
        { n: 14 }
      )
      rod([s * x, 2.22, 39.1], [s * x, 2.239, 39.1], 0.002, iron, K.PLASTER, 5)
      // Taper the flame to the wick and a fine tip. It shares the lamp batch.
      lathe(
        s * x,
        39.1,
        [
          [0.001, 2.231],
          [0.009, 2.237],
          [0.011, 2.245],
          [0.007, 2.259],
          [0.0005, 2.279 + 0.005 * Math.sin(x * 5 + s)]
        ],
        (_, i, j) => (j === 0 ? [0.21, 0.09, 0.04] : j === 4 ? [0.84, 0.25, 0.04] : [1, 0.76, 0.35]),
        3,
        { m: 'glow', n: 9 }
      )
    }
  }
  frontal(geo)
  // Brass stair rods against the red runner, visible in the parish altar photograph.
  for (let i = 0; i < 3; i++) {
    const y = 0.023 + 0.17 * i,
      z = 34.179 + 0.35 * i
    rod([-0.712, y, z], [0.712, y, z], 0.011, brass, K.METAL, 8)
    for (const x of [-0.705, 0.705])
      geo.box(x - 0.011, y - 0.023, z - 0.014, x + 0.011, y + 0.014, z + 0.017, brass, K.METAL, 'y')
  }
  // South lectern at the end of the communion rail, directly under the hymn board.
  course(geo, -4.68, -4.18, 35.684, 35.944, edgeProfile(1.263, 1.54, 0.01), marble, K.PLASTER)
  course(geo, -4.76, -4.1, 35.62, 36.06, edgeProfile(1.534, 1.581, 0.008), iron, K.WOOD)
  microphone(geo, -4.67, 1.581, 35.93)
}

function microphone({ rod }, x, y, z) {
  const a = [x, y + 0.15, z],
    b = [x + 0.26, y + 0.31, z + 0.08],
    c = [x + 0.34, y + 0.32, z + 0.1]
  rod([x, y, z], a, 0.009, iron)
  rod(a, b, 0.008, iron)
  rod(b, c, 0.02, iron)
}

function pulpit(geo) {
  const { box, lathe, surf, K } = geo,
    x = 4.95,
    z = 34.5
  // Fluted and stepped capital below the granite drum.
  lathe(
    x,
    z,
    [
      [0.34, 1.31],
      [0.373, 1.323],
      [0.373, 1.345],
      [0.348, 1.351],
      [0.394, 1.372],
      [0.399, 1.397],
      [0.364, 1.406]
    ],
    stone,
    K.GRANITE,
    { n: 28 }
  )
  const ribs = []
  for (let i = 0; i <= 96; i++) {
    const a = (tau * i) / 96,
      lobe = Math.abs(Math.sin((i * Math.PI) / 3)),
      point = (r, y) => [x + r * Math.cos(a), y, z + r * Math.sin(a)]
    ribs.push([
      point(0.4, 1.47),
      point(0.415 + lobe * 0.019, 1.52),
      point(0.474 + lobe * 0.031, 1.69),
      point(0.635 + lobe * 0.041, 1.795),
      point(0.69, 1.824),
      point(0.694 + 0.008 * (i % 2), 2.135),
      point(0.78, 2.15)
    ])
  }
  surf(ribs, stone, K.GRANITE, { ref: (p) => [p[0] - x, -0.2, p[2] - z] })
  // Tapered granite support descending along the side of the stairway.
  const foot = [
      [4.29, 0.5, 34.93],
      [4.47, 0.5, 34.93],
      [4.47, 0.5, 35.44],
      [4.29, 0.5, 35.44]
    ],
    head = [
      [4.23, 2.24, 34.38],
      [4.41, 2.24, 34.38],
      [4.41, 2.24, 35.44],
      [4.23, 2.24, 35.44]
    ]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    surf(
      [
        [foot[i], foot[j]],
        [head[i], head[j]]
      ],
      stone,
      K.GRANITE,
      {
        ref: () =>
          [
            [0, 0, -1],
            [1, 0, 0],
            [0, 0, 1],
            [-1, 0, 0]
          ][i]
      }
    )
  }
  box(4.23, 2.2, 34.67, 5.72, 3.565, 35.445, stone, K.GRANITE, 'Z')
  box(4.74, 3.67, 33.624, 5.16, 3.752, 33.876, wine, K.CLOTH)
  box(4.944, 3.028, 33.618, 4.956, 3.752, 33.633, brass, K.METAL, 'Z')
  microphone(geo, x - 0.32, 3.67, 33.817)
  // Two small lamps on bronze feet at the reading desk.
  for (const s of [-1, 1]) {
    const u = x + s * 0.47
    lathe(
      u,
      33.9,
      [
        [0.072, 3.666],
        [0.069, 3.688],
        [0.021, 3.72],
        [0.019, 3.836],
        [0.078, 3.85],
        [0.079, 3.87]
      ],
      iron,
      K.METAL,
      { n: 10 }
    )
    lathe(
      u,
      33.9,
      [
        [0.073, 3.87],
        [0.078, 3.966],
        [0, 3.97]
      ],
      [0.37, 0.114, 0.036],
      3,
      { n: 10, m: 'glow' }
    )
  }
}

// A slotted iron ring and a cage of slender uprights support the globe's meridians.
function globe({ lathe, rod, surf, K }) {
  const x = 3.65,
    z = 35.13,
    floor = 0.5
  for (const [y, r] of [
    [0.065, 0.165],
    [0.512, 0.165],
    [0.731, 0.165],
    [0.881, 0.325],
    [0.934, 0.084]
  ]) {
    const ring = Array.from({ length: 21 }, (_, i) => {
      const a = (i * tau) / 20
      return [
        [-0.014, -0.01],
        [0, -0.01],
        [0, 0.01],
        [-0.014, 0.01],
        [-0.014, -0.01]
      ].map(([dr, dy]) => [x + (r + dr) * Math.cos(a), floor + y + dy, z + (r + dr) * Math.sin(a)])
    })
    surf(ring, iron, K.METAL, {
      ref: (p) => {
        const dx = p[0] - x,
          dz = p[2] - z,
          scale = 1 - (r - 0.007) / Math.hypot(dx, dz)
        return [dx * scale, p[1] - floor - y, dz * scale]
      }
    })
  }
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10,
      point = (r, y) => [x + r * Math.cos(a), floor + y, z + r * Math.sin(a)]
    rod(point(0.158, 0.04), point(0.158, 0.732), 0.008, iron, K.METAL, 5)
    rod(point(0.158, 0.732), point(0.315, 0.88), 0.008, iron, K.METAL, 5)
  }
  lathe(
    x,
    z,
    [
      [0.024, floor + 0.91],
      [0.088, floor + 0.943],
      [0.088, floor + 0.955],
      [0.046, floor + 0.955]
    ],
    iron,
    K.METAL,
    { n: 12 }
  )
  rod([x, floor + 1.146, z], [x, floor + 1.17, z], 0.004, iron, K.PLASTER, 4)
}

function boards({ box, rod, surf, K }) {
  const oak = [0.058, 0.023, 0.012]
  function frame(x, y, z, w, h) {
    box(x - w, y, z + 0.012, x + w, y + h, z + 0.086, oak, K.WOOD, 'z')
    box(x - w - 0.022, y + h, z - 0.016, x + w + 0.022, y + h + 0.038, z + 0.084, oak, K.WOOD)
    const shield = Array.from({ length: 9 }, (_, i) => {
      const q = i / 4 - 1
      return [
        [x + w * q, y, z],
        [x + w * q, y - 0.017 - 0.098 * (1 - q * q), z]
      ]
    })
    surf(shield, oak, K.WOOD, { ref: () => [0, 0, -1] })
    for (const s of [-1, 1]) {
      const u = x + s * w
      box(u, y, z - 0.018, u + s * 0.032, y + h, z + 0.084, oak, K.WOOD)
      for (let j = 0; j < 5; j++) {
        const cy = y + h * (0.125 + j * 0.17)
        box(u, cy, z - 0.045, u + s * 0.033, cy + 0.033, z - 0.01, brass, K.METAL, 'Z')
      }
    }
  }
  frame(-6.7, 2, 35.42, 0.24, 0.8)
  for (const s of [-1, 1]) {
    const x = s * 7.95 + 0.02
    frame(x, 4.85, 34.6, 0.22, 0.72)
    for (const dx of [-0.145, 0.145]) rod([x + dx, 5.59, 34.64], [x + dx, 5.91, 35.26], 0.021, iron)
  }
}

// Grand piano below the pulpit. The bent rim narrows to a rounded tail at the aisle.
// The shut lid, key bed, lyre and the bench all fit between the first pew and the steps.
function piano(geo) {
  const { box, surf, lathe, rod, K } = geo
  const black = [0.008, 0.0065, 0.006],
    ivory = [0.77, 0.739, 0.659],
    // Each sample gives x and the near and far sides of the case at that x.
    outline = [
      [1.13, 33.716, 33.763],
      [1.14, 33.655, 33.839],
      [1.177, 33.582, 33.931],
      [1.24, 33.517, 34.014],
      [1.33, 33.457, 34.077],
      [1.44, 33.423, 34.118],
      [1.56, 33.402, 34.14],
      [1.72, 33.38, 34.14],
      [1.86, 33.337, 34.14],
      [1.98, 33.268, 34.14],
      [2.089, 33.182, 34.14],
      [2.211, 33.054, 34.14],
      [2.346, 32.935, 34.14],
      [2.456, 32.865, 34.14],
      [2.57, 32.818, 34.14],
      [2.69, 32.79, 34.14],
      [3.141, 32.79, 34.14]
    ],
    rims = []
  for (const [j, s] of [
    [1, -1],
    [2, 1]
  ]) {
    const rim = outline.map((q) =>
      [
        [0.618, -0.008],
        [0.632, 0],
        [0.917, 0],
        [0.927, -0.004],
        [0.935, 0.008],
        [0.959, 0.008],
        [0.965, 0]
      ].map(([y, edge]) => [q[0], y, q[j] + s * edge])
    )
    rims.push(rim)
    surf(rim, black, K.WOOD, { ref: () => [0, 0, s] })
  }
  for (const [y, s] of [
    [0.618, -1],
    [0.965, 1]
  ])
    surf(
      outline.map(([x, near, far]) => [
        [x, y, near + (s < 0 ? 0.008 : 0)],
        [x, y, far - (s < 0 ? 0.008 : 0)]
      ]),
      black,
      K.WOOD,
      { ref: () => [0, s, 0] }
    )
  for (const s of [-1, 1])
    surf(
      rims.map((rim) => rim.at(s < 0 ? 0 : -1)),
      black,
      K.WOOD,
      { ref: () => [s, 0, 0] }
    )
  for (const x of [1.69, 2.38, 2.982]) rod([x, 0.93, 34.145], [x + 0.094, 0.93, 34.145], 0.009, brass)
  // Two keyboard cheeks, a strip of red felt and the 52 natural and 36 raised keys, starting at A.
  box(3.141, 0.617, 32.79, 3.319, 0.694, 34.14, black, K.WOOD, 'x')
  for (const z of [32.79, 34.073]) box(3.141, 0.694, z, 3.319, 0.792, z + 0.067, black, K.WOOD, 'xy')
  box(3.141, 0.734, 32.857, 3.166, 0.746, 34.073, wine, K.CLOTH, 'xy')
  const stride = 1.216 / 52
  for (let i = 0; i < 52; i++) {
    const z = 34.073 - stride * (i + 1)
    box(3.152, 0.694, z + 0.0007, 3.306, 0.738, z + stride - 0.0007, ivory, K.PLASTER, 'xy')
    if (i < 51 && i % 7 !== 1 && i % 7 !== 4) box(3.159, 0.737, z - 0.007, 3.257, 0.754, z + 0.007, black, K.WOOD, 'xy')
  }
  // Square tapered legs, brass ferrules, castors and pedal assembly.
  for (const [x, z] of [
    [1.38, 33.767],
    [3.02, 32.891],
    [3.02, 34.042]
  ]) {
    lathe(
      x,
      z,
      [
        [0.036, 0.095],
        [0.06, 0.472],
        [0.069, 0.521],
        [0.069, 0.621]
      ],
      black,
      K.WOOD,
      { n: 8, sq: 1, ph: Math.PI / 8 }
    )
    lathe(
      x,
      z,
      [
        [0.019, 0.052],
        [0.025, 0.067],
        [0.041, 0.075],
        [0.041, 0.12]
      ],
      brass,
      K.METAL,
      { n: 8 }
    )
    lathe(
      x,
      z,
      [
        [0.026, 0],
        [0.043, 0.023],
        [0.043, 0.044],
        [0.026, 0.061]
      ],
      iron,
      K.METAL,
      { n: 8 }
    )
  }
  for (const z of [33.359, 33.571]) {
    box(2.956, 0.127, z - 0.018, 3, 0.62, z + 0.018, black, K.WOOD, 'yY')
    rod([2.962, 0.15, z], [2.65, 0.618, z], 0.011, black)
  }
  box(2.921, 0.082, 33.32, 3.047, 0.151, 33.61, black, K.WOOD)
  for (const z of [33.393, 33.465, 33.537]) {
    rod([2.978, 0.151, z], [2.978, 0.618, z], 0.005, brass)
    rod([3.036, 0.111, z], [3.129, 0.081, z], 0.014, brass)
    box(3.111, 0.071, z - 0.021, 3.176, 0.088, z + 0.021, brass, K.METAL)
  }
  for (const x of [3.278, 3.593])
    for (const z of [33.182, 33.748]) box(x - 0.022, 0, z - 0.022, x + 0.022, 0.382, z + 0.022, black, K.WOOD, 'yY')
  box(3.253, 0.366, 33.157, 3.618, 0.427, 33.773, black, K.WOOD, 'Y')
  cushion(geo, 3.23, 3.64, 33.13, 33.8, 0.426, 0.487, black)
}

// The runner goes over the rounded granite nosings and under brass rods.
// Use one continuous profile per side so raking light picks up the bevel.
export function stairDetails({ surf, K }) {
  for (const [z, y] of [
    [34.2, 0.17],
    [34.55, 0.34],
    [34.9, 0.5]
  ]) {
    const sweep = (left, right, profile, c, k) => {
      const ends = [left, right].map((x) => profile.map(([dz, dy]) => [x, y + dy, z + dz]))
      surf(ends, (_, i, j) => c.map((v) => v * profile[j][2]), k, {
        ref: (p) => [0, p[1] - y + 0.026, p[2] - z - 0.002]
      })
      // Close the visible returns at the sides of each sweep.
      for (const i of [0, 1]) {
        const face = ends[i],
          x = i ? right : left
        const back = z + (k === K.CLOTH ? -0.009 : 0.001)
        surf([face, face.map(([, h]) => [x, h, back])], c, k, {
          ref: () => [(i ? 1 : -1) * Math.sign(right - left), 0, 0]
        })
      }
    }
    const edge = [
      [0, -0.055, 0.33],
      [-0.016, -0.052, 0.42],
      [-0.025, -0.046, 0.65],
      [-0.028, -0.033, 0.82],
      [-0.028, -0.014, 0.85],
      [-0.026, -0.008, 0.93],
      [-0.02, -0.002, 1.08],
      [-0.014, -0.0004, 1.08],
      [0, 0, 1]
    ]
    for (const s of [-1, 1]) sweep(0.679 * s, 7.2 * s, edge, [0.16, 0.155, 0.145], K.TREAD)
    sweep(
      -0.68,
      0.68,
      [
        [-0.01, -0.065, 0.6],
        [-0.026, -0.052, 0.72],
        [-0.038, -0.038, 0.78],
        [-0.041, -0.015, 0.83],
        [-0.036, 0, 1.04],
        [-0.025, 0.009, 1.16],
        [-0.01, 0.012, 1]
      ],
      [0.089, 0.005, 0.009],
      K.CLOTH
    )
  }
}
