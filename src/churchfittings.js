// Details fitted to the existing light-mapped shells, in local metres. The views used for proportions
// are on Commons: Tampereen_tuomiokirkko_(katto).jpg, Tampereen_tuomiokirkko_9.JPG and
// Interior_Tampere_Cathedral_Finland_04.jpg. Colours here are linear reflectances.
const brass = [0.42, 0.235, 0.087],
  bronze = [0.13, 0.052, 0.026],
  walnut = [0.185, 0.073, 0.032],
  oak = [0.37, 0.158, 0.071],
  dark = [0.012, 0.009, 0.007],
  silver = [0.62, 0.6, 0.57],
  ivory = [0.78, 0.74, 0.62],
  full = Math.PI * 2

// Each pendant has a central dark socket housing and seven pear-shaped lamps pointing outwards.
function pendants({ lathe, surf, rod, lamps, K }) {
  for (const [x, y, z] of lamps) {
    // The four south chains stop short of the sloping vault. Continue the triangular
    // profile up to the ceiling without changing the UV footprint of the long stem.
    if (x < -9 && z > 20) {
      const top = x < -11 ? 13.815 : 14.145
      lathe(
        x,
        z,
        [
          [0.018, 13.4],
          [0.018, top + 0.015]
        ],
        [0.02, 0.018, 0.017],
        K.METAL,
        { n: 3 }
      )
      lathe(
        x,
        z,
        [
          [0.016, top - 0.08],
          [0.078, top - 0.044],
          [0.09, top + 0.05]
        ],
        brass,
        K.METAL,
        { n: 8 }
      )
    }
    // Close the backs of the moulded supports so they are visible from either gallery.
    for (let i = 0; i < 4; i++) {
      const t = (i / 4) * full + 0.4
      rod([x + Math.cos(t) * 0.36, y + 0.12, z + Math.sin(t) * 0.36], [x, y + 0.62, z], 0.01, brass, K.METAL, 4)
    }
    lathe(
      x,
      z,
      [
        [0, y - 0.117],
        [0.108, y - 0.11],
        [0.134, y - 0.084],
        [0.146, y + 0.02]
      ],
      bronze,
      K.METAL,
      { n: 12 }
    )
    lathe(
      x,
      z,
      [
        [0.398, y + 0.106],
        [0.406, y + 0.114],
        [0.4, y + 0.127]
      ],
      brass,
      K.METAL,
      { n: 12 }
    )
    lathe(
      x,
      z,
      [
        [0.057, y + 0.56],
        [0.062, y + 0.61],
        [0.016, y + 0.67]
      ],
      brass,
      K.METAL,
      { n: 8 }
    )
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * full,
        dx = Math.cos(t),
        dz = Math.sin(t),
        base = y - 0.058,
        // A horizontal lathe. The length and radius of the glass are measured from the hub.
        turn = (profile) =>
          Array.from({ length: 7 }, (_, j) => {
            const a = (j / 6) * full
            return profile.map(([d, r]) => [
              x + dx * d + dz * r * Math.cos(a),
              base + r * Math.sin(a),
              z + dz * d - dx * r * Math.cos(a)
            ])
          })
      surf(
        turn([
          [0.116, 0.024],
          [0.17, 0.032]
        ]),
        brass,
        K.METAL,
        {
          ref: (p) => [p[0] - x - dx * 0.146, p[1] - base, p[2] - z - dz * 0.146]
        }
      )
      surf(
        turn([
          [0.165, 0.027],
          [0.215, 0.047],
          [0.25, 0.04],
          [0.27, 0]
        ]),
        [1, 0.8, 0.52],
        3,
        {
          m: 'glow',
          ref: (p) => [p[0] - x - dx * 0.215, p[1] - base, p[2] - z - dz * 0.215]
        }
      )
    }
  }
}

function capitals({ box, lathe, cols, K }) {
  for (const [x, z, r] of cols) {
    // Layered copper lip over the lamps, recessed timber fascia above it.
    for (const [y, w, h, c] of [
      [2.02, r + 0.05, 0.018, brass],
      [2.192, r + 0.018, 0.028, bronze]
    ]) {
      box(x - w, y, z - w, x + w, y + h, z + w, c, K.METAL, 'y')
    }
    for (const s of [-1, 1]) {
      const d = s * (r + 0.05)
      for (const u of [-0.17, 0, 0.17]) {
        const profile = [
          [0.037, 1.956],
          [0.04, 1.979]
        ]
        lathe(x + d, z + u, profile, bronze, K.METAL, { n: 6 })
        lathe(x + u, z + d, profile, bronze, K.METAL, { n: 6 })
      }
    }
  }
}

// The lower lip, the dark mouth and the bent upper lip of a flue pipe. The little gallery organ
// presents two faces. Its front row points down the aisle and its left row across the gallery.
function mouths({ pipes, surf, K }) {
  for (const [x, y, , z, r] of pipes) {
    const side = z > 33.05,
      dx = side ? -1 : 0,
      dz = side ? 0 : z > 30 ? -1 : 1,
      front = { ref: () => [dx, 0, dz] },
      lip = [-1, -0.36, 0.36, 1].map((t) => {
        const q = t * 0.48,
          depth = 1.04 - 0.39 * Math.abs(q),
          arch = 1 - t * t,
          point = (h, d) => [x + r * (d * dx + q * dz), y + 0.32 + r * h, z + r * (d * dz - q * dx)]
        return [point(0, depth), point(0.16 + 0.22 * arch, depth + 0.035), point(0.19 + 0.58 * arch, depth)]
      })
    surf(
      lip.map(([a, b]) => [a, b]),
      dark,
      0,
      front
    )
    surf(
      lip.map(([, b, c]) => [b, c]),
      silver,
      K.METAL,
      front
    )
  }
}

// Sonck's paired gables with carved wheel crosses and the row of unlit globes above the small pipes.
// See the parish close-up by Hannu Jukola on Tampereen seurakunnat, Tuomiokirkon urut.
function casework({ box, rod, lathe, surf, K }) {
  const globe = (x, y, z) => {
    rod([x, y, z - 0.01], [x, y, z + 0.075], 0.033, bronze)
    lathe(
      x,
      z + 0.1,
      [
        [0, y - 0.045],
        [0.042, y - 0.025],
        [0.045, y + 0.016],
        [0, y + 0.045]
      ],
      ivory,
      0,
      { n: 8 }
    )
  }
  const plinth = (x0, x1, y, z) => box(x0, y, z - 0.12, x1, y + 0.09, z, walnut, K.WOOD, 'z')
  plinth(-5.76, 5.76, 3.78, 8.6)
  plinth(-5.76, 5.76, 4.93, 8.59)
  plinth(-1.85, 1.85, 5.175, 8.615)
  box(-1.88, 5.68, 8.31, 1.88, 5.83, 8.62, oak, K.WOOD, 'z')
  for (let i = 0; i < 8; i++) globe((i - 3.5) * 0.46, 5.755, 8.62)
  for (const s of [-1, 1]) {
    const x = s * 2.92
    // Dark interior behind each tower and the landing for the tall outer rank.
    box(s * 1.96, 5.17, 7.42, s * 5.76, 8.13, 7.8, [0.064, 0.052, 0.043], 0, 'yz')
    box(s * 4.93, 8.11, 7.44, s * 5.65, 8.59, 7.78, walnut, K.WOOD, 'yz')
    for (let j = 0; j < 5; j++) {
      const shift = s * (5.02 + 0.135 * j)
      box(shift - 0.046, 8.125, 7.779, shift + 0.046, 8.5, 7.8, dark, 0, 'yz')
    }
    box(s * 3.93, 5.17, 7.92, s * 5.77, 5.27, 8.52, oak, K.WOOD, 'y')
    for (let i = 0; i < 8; i++) {
      const px = s * (0.7 + i * 0.71)
      box(px - 0.019, 3.87, 8.545, px + 0.019, 4.93, 8.58, oak, K.WOOD, 'zYy')
    }
    // Side pipe grilles, a small overhanging cornice and two little lamps on each gable.
    for (const d of [-1, 1]) {
      const ux = x + d * 0.925
      box(ux - 0.08, 5.18, 8.48, ux + 0.08, 6.03, 8.675, oak, K.WOOD, 'z')
      globe(x + d * 0.28, 6.315, 8.575)
      rod([x, 6.515, 8.597], [x + d * 1.075, 6.065, 8.597], 0.03, oak, K.WOOD)
    }
    plinth(x - 1.045, x + 1.045, 5.24, 8.67)
    box(x - 1.07, 5.855, 8.48, x + 1.07, 6.055, 8.68, oak, K.WOOD, 'z')
    box(x - 0.89, 5.51, 8.632, x + 0.89, 5.537, 8.662, dark, K.METAL)
    // Raised circular carving with a bevel catching the light.
    const cy = 6.25,
      ring = Array.from({ length: 25 }, (_, i) => {
        const a = (i * full) / 24
        return [
          [0.141, 8.573],
          [0.156, 8.597],
          [0.18, 8.573]
        ].map(([r, z]) => [x + Math.cos(a) * r, cy + Math.sin(a) * r, z])
      })
    surf(ring, walnut, K.WOOD, { ref: () => [0, 0, 1] })
    // The small pegs around the ring catch a highlight when seen from the side.
    for (let i = 0; i < 12; i++) {
      const a = (i * full) / 12,
        px = x + Math.cos(a) * 0.172,
        py = cy + Math.sin(a) * 0.172,
        head = Array.from({ length: 5 }, (_, j) => {
          const b = (j / 4) * full + a
          return [
            [px + Math.cos(b) * 0.014, py + Math.sin(b) * 0.014, 8.58],
            [px, py, 8.605]
          ]
        })
      surf(head, oak, K.WOOD, { ref: () => [0, 0, 1] })
    }
    box(x - 0.022, cy - 0.153, 8.568, x + 0.022, cy + 0.153, 8.605, walnut, K.WOOD, 'z')
    box(x - 0.149, cy - 0.003, 8.568, x + 0.149, cy + 0.041, 8.601, walnut, K.WOOD, 'z')
  }
}

// The 1929 Kangasala console. Compass C–a³, pedal C–f¹ (Organ Index, Tampere Dom, Hauptorgel).
// The coloured combination tabs and open slatted desk are visible in Principalen's 2023 gallery visit.
function organConsole({ box, quad, surf, K }) {
  const keys = (y, z, pedal = false) => {
    const n = pedal ? 18 : 34,
      pitch = pedal ? 0.056 : 0.024,
      front = z + (pedal ? 0.45 : 0.105)
    box(-0.54, y - 0.04, z - 0.01, 0.54, y, front + 0.005, dark, K.WOOD)
    for (let i = 0; i < n; i++) {
      const x = (i - n / 2) * pitch,
        right = x + pitch
      box(x + 0.001, y, z, right - 0.001, y + 0.016, front, pedal ? oak : ivory, 0, 'zy')
      if (i === n - 1 || i % 7 === 2 || i % 7 === 6) continue
      box(
        right - 0.26 * pitch,
        y + 0.015,
        z,
        right + 0.26 * pitch,
        y + (pedal ? 0.056 : 0.03),
        z + (pedal ? 0.19 : 0.067),
        dark,
        K.WOOD,
        'zy'
      )
    }
  }
  box(-0.736, 4.565, 9.975, 0.736, 4.63, 10.321, walnut, K.WOOD, 'z')
  for (let i = 0; i < 3; i++) keys(4.641 + 0.067 * i, 10.208 - 0.1 * i)
  keys(3.796, 10, true)
  const tabs = [ivory, [0.8, 0.17, 0.03], [0.12, 0.34, 0.105], [0.85, 0.54, 0.05], [0.095, 0.33, 0.52]]
  for (const s of [-1, 1]) {
    // Bench supports and the two angled wings of the console.
    box(s * 0.56, 3.75, 10.515, s * 0.62, 4.3, 10.785, walnut, K.WOOD, 'yY')
    box(s * 0.42, 4.618, 9.98, s * 0.55, 4.82, 10.314, walnut, K.WOOD, 'z')
    const panel = (u, y, w, h, out, c) =>
      quad([s * (0.52 + u), y, 10.04 + u * 0.72 + out], [s * w, 0, w * 0.72], [0, h, 0], c, 0, { n: [-0.72 * s, 0, 1] })
    box(s * 0.52, 4.61, 9.94, s * 0.93, 5.03, 10.02, walnut, K.WOOD)
    quad([s * 0.93, 4.61, 10.02], [0, 0.42, 0], [0, 0, 0.315], walnut, K.WOOD, { n: [s, 0, 0] })
    for (const [y, ny] of [
      [4.61, -1],
      [5.03, 1]
    ]) {
      surf(
        [0, 0.41].map((u) => [
          [s * (0.52 + u), y, 10.02],
          [s * (0.52 + u), y, 10.04 + u * 0.72]
        ]),
        oak,
        K.WOOD,
        { ref: () => [0, ny, 0] }
      )
    }
    panel(0, 4.61, 0.41, 0.42, 0, walnut)
    for (let row = 0; row < 2; row++)
      for (let t = 0; t < 5; t++)
        for (let i = 0; i < 11; i++)
          panel(
            0.018 + i * 0.034,
            4.63 + row * 0.195 + t * 0.032 + (t ? 0.027 : 0),
            0.03,
            t ? 0.021 : 0.05,
            0.007,
            tabs[t]
          )
  }
  box(-0.57, 4.805, 9.65, 0.57, 4.98, 10.04, dark, K.WOOD, 'z')
  for (let i = 0; i < 34; i++) quad([-0.398 + i * 0.0235, 4.84, 10.05], [0.021, 0, 0], [0, 0.062, -0.006], ivory)
  box(-0.52, 4.935, 9.91, 0.52, 4.967, 10.128, oak, K.WOOD)
  for (let i = -7; i <= 7; i++) box(i * 0.07 - 0.011, 4.966, 9.986, i * 0.07 + 0.011, 5.295, 10.007, oak, K.WOOD, 'yY')
  box(-0.512, 5.294, 9.981, 0.512, 5.332, 10.011, oak, K.WOOD)
}

export function fittings(geometry) {
  pendants(geometry)
  capitals(geometry)
  mouths(geometry)
  casework(geometry)
  organConsole(geometry)
}
