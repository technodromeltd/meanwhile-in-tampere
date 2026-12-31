// The two keystones seen from below. References on Commons: Tampere,_cattedrale,_int._01.JPG
// and Tampereen_tuomiokirkko_(katto).jpg. All measurements are estimates from those photographs.
export function vaultDetails({ surf, lathe, K, S1, S2 }) {
  const { cos, sin, PI } = Math,
    ink = [0.012, 0.008, 0.005],
    brass = [0.52, 0.29, 0.08],
    red = [0.31, 0.021, 0.012],
    paint = (rows, colour) => surf(rows, colour, K.PLASTER, { ref: () => [0, -1, 0] })

  // Follow the two sloping bands of the smaller plaster disc. Leave a few millimetres
  // between the crossing strands and dots so they stay distinct from the nave floor.
  const point = (angle, r, side, depth) => {
    const t = Math.hypot(r, side) / S2.R
    return [
      S2.cx + r * cos(angle) - side * sin(angle),
      S2.yr + 0.2 - 0.1 * t - 0.2 * Math.max(0, t - 0.5) - depth,
      S2.cz + r * sin(angle) + side * cos(angle)
    ]
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    // Petals around a gilt centre at each junction of the ribs of the main vault.
    const x = S1.cx + S1.R * cos(a),
      z = S1.cz + S1.R * sin(a),
      y = S1.yr - 0.26
    for (let j = 0; j < 14; j++) {
      const b = (j * PI) / 7
      paint(
        [
          [0.043, 0.007],
          [0.129, 0.018],
          [0.157, 0.009]
        ].map(([r, w]) =>
          [-w, w].map((t) => [
            x + r * cos(b) - t * sin(b),
            y + Math.max(0, r - 0.08) * 0.33,
            z + r * sin(b) + t * cos(b)
          ])
        ),
        ink
      )
    }
    lathe(
      x,
      z,
      [
        [0.059, y + 0.01],
        [0.051, y - 0.017],
        [0.002, y - 0.035]
      ],
      brass,
      K.METAL,
      { n: 10 }
    )

    // Brass sockets and dark stems with red drops over the organ.
    const u = S2.cx + S2.R * cos(a),
      v = S2.cz + S2.R * sin(a),
      h = S2.yr - 0.25
    lathe(
      u,
      v,
      [
        [0.15, h + 0.032],
        [0.15, h],
        [0.104, h - 0.031],
        [0.074, h - 0.018]
      ],
      brass,
      K.METAL,
      { n: 12 }
    )
    lathe(
      u,
      v,
      [
        [0.086, h],
        [0.067, h - 0.058],
        [0.002, h - 0.078]
      ],
      ink,
      K.METAL,
      { n: 10 }
    )
    const stripe = (rows, colour, depth) =>
      paint(
        rows.map(([r, w]) => [-w, w].map((s) => point(a, r, s, depth))),
        colour
      )
    stripe(
      [
        [0.56, 0.042],
        [0.65, 0.078],
        [1.18, 0.098]
      ],
      ink,
      0.008
    )
    for (const r of [0.74, 0.91, 1.08])
      stripe(
        [
          [r - 0.045, 0.018],
          [r, 0.047],
          [r + 0.045, 0.021]
        ],
        red,
        0.014
      )
  }

  // Two interlaced, thorny branches circle the bare centre of the smaller vault.
  for (const sign of [-1, 1]) {
    const band = [],
      depth = sign < 0 ? 0.019 : 0.024
    for (let i = 0; i <= 96; i++) {
      const a = (i * PI) / 48,
        r = 0.56 + sign * (0.092 * sin(8 * a) + 0.038 * cos(13 * a))
      band.push([-0.022, 0.022].map((d) => point(a, r + d, 0, depth)))
      if (i % 3 === 1) {
        const s = i % 2 ? 1 : -1
        paint(
          [
            [point(a, r, -0.033, depth + 0.003), point(a, r, 0.034, depth + 0.003)],
            [point(a, r + 0.078 * s, 0.034, depth + 0.003), point(a, r + 0.078 * s, 0.041, depth + 0.003)]
          ],
          ink
        )
      }
    }
    paint(band, [0.037, 0.016, 0.009])
  }
}
