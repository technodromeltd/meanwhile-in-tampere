// Joinery of Sonck's pews. See Tampereen_tuomiokirkko_3.JPG and
// L1030881-HDR-Panw.jpg on Wikimedia Commons, especially the four open
// mortises beneath each arm. Local coordinates are along, up and forward.
const timber = [0.094, 0.052, 0.023],
  end = [0.105, 0.061, 0.027],
  shade = [0.029, 0.016, 0.007],
  lip = [0.054, 0.031, 0.014]

export function pewDetails({ surf, K }, f, l0, l1, dir, ends, screen) {
  const o = f(0, 0, 0),
    ref = (l, h, d) => {
      const n = f(l, h, d * dir).map((v, i) => v - o[i])
      return () => n
    },
    // U follows the timber, V the profile. The radii meet the edges of the
    // existing lightmapped boards without overlapping the flat faces.
    rail = (profile, n, c = timber) =>
      surf(
        [l0, l1].map((l) => profile.map(([d, h]) => f(l, h, d))),
        c,
        K.WOOD,
        { ref: n }
      ),
    round = (d, h, r, s, depth = r) =>
      rail(
        [0, Math.PI / 6, Math.PI / 3, Math.PI / 2].map((a) => [d + s * depth * Math.cos(a), h + r * Math.sin(a)]),
        ref(0, 1, s)
      )

  round(-0.081, 0.918, 0.012, 1, 0.011)
  round(-0.189, 0.918, 0.012, -1, 0.011)
  // Return the underside of the overhanging rail to the sloping back.
  rail(
    [
      [-0.07, 0.86],
      [-0.093, 0.815]
    ],
    ref(0, -1, 1),
    shade
  )
  rail(
    [
      [-0.2, 0.86],
      [-0.15, 0.84],
      [-0.131, 0.815]
    ],
    ref(0, -1, -1),
    shade
  )
  // Bevelled foot of the panelling, continuous down to the floor.
  rail(
    [
      [-0.092, 0],
      [-0.092, 0.131],
      [-0.074, 0.155]
    ],
    ref(0, 1, -1)
  )
  rail(
    [
      [-0.006, 0],
      [-0.026, 0.155]
    ],
    ref(0, 1, 1)
  )

  if (!screen) {
    round(0.38, 0.43, 0.01, 1)
    rail(
      [
        [0.39, 0.38],
        [-0.05, 0.38]
      ],
      ref(0, -1, 0),
      shade
    )
    // A long seat has intermediate supports, set back from the bullnose.
    const spans = Math.ceil((l1 - l0) / 2.8)
    for (let i = 1; i < spans; i++) {
      const l = l0 + ((l1 - l0) * i) / spans
      for (const s of [-1, 1]) {
        const x = l + s * 0.026
        surf(
          [0, 0.38].map((y) => [f(x, y, -0.054), f(x, y, 0.277 + 0.16 * y)]),
          shade,
          K.WOOD,
          { ref: ref(s, 0, 0) }
        )
      }
      surf(
        [0, 0.38].map((y) => [f(l - 0.026, y, 0.277 + 0.16 * y), f(l + 0.026, y, 0.277 + 0.16 * y)]),
        timber,
        K.WOOD,
        { ref: ref(0, 0, 1) }
      )
    }
  }

  for (const [l, s, on] of [
    [l0, -1, ends & 1],
    [l1, 1, ends & 2]
  ]) {
    if (!on) continue
    // The sill falls 60 mm towards the front. Five vertical tenons leave
    // clear rectangular openings, each with a dark return on both sides.
    const point = (t, h, d) => f(l + s * t, 0.54 - (d - 0.14) * (0.06 / 0.28) + h, d),
      levels = [0, 0.056]
    for (let i = 0; i < 5; i++) {
      const a = 0.14 + 0.061 * i,
        b = a + 0.036
      for (const t of [0, 0.07])
        surf(
          levels.map((h) => [point(t, h, a), point(t, h, b)]),
          (p, j) => (j ? lip : end),
          K.WOOD,
          { ref: ref(t ? s : -s, 0, 0) }
        )
      for (const d of [a, b]) {
        if (!i && d === a) continue
        surf(
          levels.map((h) => [point(0, h, d), point(0.07, h, d)]),
          i === 4 && d === b ? end : shade,
          K.WOOD,
          { ref: ref(0, 0, d === a ? -1 : 1) }
        )
      }
    }
    // Tapered handrest with a chamfer under each lip and a closed nose.
    const profile = [
        [0, 0.056, 0.42],
        [-0.014, 0.08, 0.431],
        [-0.006, 0.097, 0.428],
        [0.076, 0.097, 0.428],
        [0.084, 0.08, 0.431],
        [0.07, 0.056, 0.42]
      ],
      cap = [false, true].map((front) =>
        profile.map(([t, h, d]) => point(front ? t : Math.max(0, Math.min(0.07, t)), h, front ? d : 0.14))
      )
    for (const [a, b, n] of [
      [0, 2, ref(-s, 0, 0)],
      [2, 3, ref(0, 1, 0)],
      [3, 5, ref(s, 0, 0)],
      [5, 0, ref(0, -1, 0)]
    ])
      surf(
        cap.map((row) => (a < b ? row.slice(a, b + 1) : [row[a], row[b]])),
        a === 5 ? shade : end,
        K.WOOD,
        { ref: n }
      )
    const nose = cap[1]
    surf(
      [
        [nose[0], nose[1], nose[2]],
        [nose[5], nose[4], nose[3]]
      ],
      end,
      K.WOOD,
      { ref: ref(0, 0, 1) }
    )

    // Mitred raised fillet around the photographed rosette. The bead
    // runs into the shoulders on either side of the pointed head.
    const face = (d, y) => f(l + s * 0.07, y, d),
      peak = f(l + s * 0.085, 1.138, -0.05)
    // Both triangles of every strip share the raised peak so neither can
    // lie flat against the image on the face.
    for (const side of [-1, 1]) {
      const shoulder = face(-0.05 + side * 0.174, 0.971)
      for (const [width, height, top, c] of [
        [0.19, 0.98, 1.16, end],
        [0.158, 0.962, 1.116, lip]
      ])
        surf(
          [
            [face(-0.05 + side * width, height), shoulder],
            [face(-0.05, top), peak]
          ],
          c,
          K.WOOD,
          { ref: ref(s, 0, 0) }
        )
    }
  }
}
