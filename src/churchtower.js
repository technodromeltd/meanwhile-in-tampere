// The square south-west tower. Wall, lancet, gallery and roof dimensions from
// cathedral.glb. Details estimated from Tampereen Tuomiokirkko.jpg, Tampere
// Cathedral.jpg and Tampereen tuomiokirkko (T02) and (T03) on Wikimedia Commons.
export function tower(h) {
  const [x, y, z] = h.o,
    c = Math.cos(0.15033),
    s = Math.sin(0.15033),
    X = x - 17.25 * c + 11.75 * s,
    nx = x - 16.9 * c - 12.9 * s,
    nz = z + 16.9 * s - 12.9 * c,
    Z = z + 17.25 * s + 11.75 * c,
    stone = 'granite_trim',
    dark = 'metal_dark',
    green = 'copper'
  // Four elevations. Coordinates run along the face, up from the base, and
  // out from the axis. The square roof overhangs a slightly oblong shaft.
  for (const [dx, dz, w, d] of [
    [c, -s, 3.9, 3.6],
    [s, c, 3.6, 3.9],
    [-c, s, 3.9, 3.6],
    [-s, -c, 3.6, 3.9]
  ]) {
    const f = h.frame([X, Z], [X + dx, Z + dz]),
      north = h.frame([nx, nz], [nx + dx, nz + dz]),
      point = ([u, v, t], frame) => frame.p(u, v + y, t),
      bar = (a, b, l, r, t, o, m, ao = 1) => h.bar(f, a, b, y + l, y + r, t, o, m, ao),
      panel = (a, b, e, g, m, ao = 1, frame = f) => {
        const p = [a, b, e, g].map((q) => point(q, frame)),
          diff = (q) => q.map((v, i) => v - p[0][i]),
          u = diff(p[1]),
          v = diff(p[3]),
          a1 = diff(p[2]),
          a2 = v.map((w, i) => w - u[i]),
          n = a1.map((_, i) => a1[(i + 1) % 3] * a2[(i + 2) % 3] - a1[(i + 2) % 3] * a2[(i + 1) % 3]),
          len = Math.hypot(...n),
          A = Math.hypot(...u),
          B = Math.hypot(...v)
        h.quad(
          p,
          n.map((q) => q / len),
          [
            [0, 0],
            [A, 0],
            [A, B],
            [0, B]
          ],
          m,
          ao
        )
      },
      // Finish the return flush with the next face. Mitres avoid coplanar
      // overlapping caps even on the gallery's narrow copper lip.
      wrap = (a, b, lo, hi, r, o, m, ao = 1, frame = f) => {
        const l = Math.max(-r, a),
          u = Math.min(r, b)
        h.rect(frame, a, b, y + lo, y + hi, o, m, ao)
        if (a > -o) panel([a, lo, r], [a, lo, o], [a, hi, o], [a, hi, r], m, ao, frame)
        if (b < o) panel([b, lo, o], [b, lo, r], [b, hi, r], [b, hi, o], m, ao, frame)
        panel([a, lo, o], [l, lo, r], [u, lo, r], [b, lo, o], m, 0.46, frame)
        panel([a, hi, o], [b, hi, o], [u, hi, r], [l, hi, r], m, ao, frame)
      },
      // Dressed stones projecting from the rough wall. Leave the back open.
      block = (a, b, e, g, base, m, ao = 1) => {
        panel(a, b, e, g, m, ao)
        if (h.lod) return
        const p = [a, b, e, g],
          back = p.map(([u, v]) => [u, v, base])
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4
          panel(p[j], p[i], back[i], back[j], m, i === 0 ? 0.48 : ao)
        }
      }

    function shutter(frame, x0, depth, base, width, count, pitch) {
      for (const sign of [-1, 1])
        for (let i = 0; i < count; i++) {
          const t = base + i * pitch,
            span = Math.min(width, t - base + 0.06),
            l = x0 + Math.min(0, span * sign),
            r = x0 + Math.max(0, span * sign),
            at = (x, b) => [x, t - Math.abs(x - x0) + b, depth - 0.596 - 0.22 * b]
          panel(at(l, 0), at(r, 0), at(r, pitch - 0.014), at(l, pitch - 0.014), 'oak', 0.38 + 0.23 * h.rnd(), frame)
          panel(at(l, 0), at(l, -0.012), at(r, -0.012), at(r, 0), 'door_wood', 0.36, frame)
        }
    }

    // Only one shutter per side on the north-west tower. Above it the
    // corner vents sit half a course higher than the six central openings.
    const deep = d === 3.6 ? 3.65 : 3.25
    if (!h.lod) shutter(north, 0, deep, 16.79, 0.7, 19, 0.19)
    h.bar(north, -0.81, 0.81, y + 16.51, y + 16.75, deep - 0.042, deep + 0.149, stone)
    h.rect(north, -1.932, 1.932, y + 26.89, y + 27.9, 1.932, dark, [0.18, 0.18, 0.07, 0.07])
    h.bar(north, -1.415, 1.415, y + 26.88, y + 26.973, 1.878, 2.035, green, 0.8)
    h.bar(north, -1.44, 1.44, y + 27.53, y + 27.92, 1.88, 2.045, 'tile_red')
    for (let i = -2; i <= 2; i++) {
      const m = 0.47 * i
      h.bar(north, m - 0.046, m + 0.046, y + 26.95, y + 27.54, 1.918, 1.985, green, 0.45)
    }
    for (const sign of [-1, 1]) {
      const a = sign < 0 ? -1.988 : 1.415
      h.rect(north, a, a + 0.573, y + 26.86, y + 27.39, 1.988, 'tile_red')
      wrap(sign < 0 ? -2.016 : 1.415, sign < 0 ? -1.415 : 2.016, 27.34, 27.42, 1.91, 2.016, green, 0.83, north)
    }

    // Alternating long and short quarry faces turn the corner. The shoulder
    // at 25.2 m steps back 20 cm on each side.
    if (!h.lod)
      for (const [lo, hi, extra, count] of [
        [12.72, 24.91, 0.2, 25],
        [25.42, 33.28, 0, 16]
      ]) {
        let bot = lo
        for (let i = 1; i <= count; i++) {
          const top = i === count ? hi : 0.481 * Math.round((lo + ((hi - lo) * i) / count) / 0.481),
            p = 0.033 + 0.031 * h.rnd(),
            a = 0.36 + 0.23 * (i % 2) + 0.18 * h.rnd(),
            b = 1.14 - a,
            q = (u, v, t) => [w + extra + u, v, d + extra + t],
            edge = (v, t) => [
              q(-a, v, -0.02),
              q(-a + 0.06, v, t),
              q(0.015, v, t),
              q(t, v, 0.015),
              q(t, v, -b + 0.06),
              q(-0.02, v, -b)
            ],
            rings = [
              edge(bot + 0.006, 0.017),
              edge(bot + 0.063, p),
              edge(top - 0.058, p + 0.014),
              edge(top - 0.006, 0.017)
            ],
            tone = 0.6 + 0.37 * h.rnd(),
            m = h.rnd() < 0.64 ? 'stone_plinth' : stone
          for (let j = 0; j < 3; j++)
            for (let k = 0; k < 5; k++)
              panel(rings[j][k], rings[j][k + 1], rings[j + 1][k + 1], rings[j + 1][k], m, j === 0 ? 0.68 : tone)
          bot = top
        }
      }

    // The twelve lancets already have deep reveals. The outer shutters are
    // boarded in chevrons, the middle one has closely spaced horizontal blades.
    for (const a of [-1.785, 0, 1.785]) {
      block(
        [a - 0.605, 28.67, d + 0.19],
        [a + 0.605, 28.67, d + 0.19],
        [a + 0.515, 29.18, d + 0.065],
        [a - 0.515, 29.18, d + 0.065],
        d - 0.04,
        stone
      )
      panel(
        [a - 0.515, 29.18, d + 0.065],
        [a + 0.515, 29.18, d + 0.065],
        [a + 0.51, 29.25, d - 0.66],
        [a - 0.51, 29.25, d - 0.66],
        stone,
        0.74
      )
      block(
        [a - 0.115, 32.14, d + 0.115],
        [a + 0.115, 32.14, d + 0.115],
        [a + 0.275, 32.94, d + 0.076],
        [a - 0.275, 32.94, d + 0.076],
        d - 0.025,
        stone,
        0.95
      )
      if (h.lod) continue
      for (const sign of [-1, 1]) {
        // The GLB arch follows two arcs of radius 1.05 m.
        const arch = (t, r, p) => [a + sign * (r * Math.cos(t) - 0.525), 31.25 + r * Math.sin(t), d + p]
        for (let i = 0; i < 3; i++) {
          const l = 0.34 * i + 0.008,
            r = l + 0.323,
            o = 0.077 + 0.045 * h.rnd(),
            u = arch(l, 1.055, o),
            v = arch(l, 1.36, o),
            j = arch(r, 1.36, o),
            k = arch(r, 1.055, o)
          if (sign > 0) block(u, v, j, k, d + 0.028, stone, 0.82 + 0.17 * h.rnd())
          else block(v, u, k, j, d + 0.028, stone, 0.82 + 0.17 * h.rnd())
        }
      }
      if (a) shutter(f, a, d, 29.25, 0.48, 16, 0.157)
      else
        for (let i = 0; i < 28; i++) {
          const t = 29.26 + 0.09 * i,
            r = Math.min(0.472, 0.248 + 0.58 * (31.73 - t)),
            o = d - 0.508
          panel([-r, t, o], [r, t, o], [r, t + 0.068, o - 0.103], [-r, t + 0.068, o - 0.103], 'wood_dark', 0.65)
          panel([-r, t - 0.02, o], [r, t - 0.02, o], [r, t, o], [-r, t, o], 'door_wood', 0.9)
        }
    }

    // Six shadowed slots beneath the shallow, peaked drip edge.
    bar(-2.78, 2.78, 32.74, 33.42, d - 0.04, 4.016, dark, 0.24)
    bar(-2.8, 2.8, 32.66, 32.755, d - 0.05, 4.196, stone, 0.82)
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.89
      bar(a - 0.16, a + 0.16, 32.73, 33.49 - 0.137 * Math.abs(i), 3.99, 4.173, stone, 0.9)
    }
    for (const sign of [-1, 1]) {
      const a = Math.min(0, sign * 2.76),
        b = Math.max(0, sign * 2.76),
        lip = (t, off) => [t, 33.57 - 0.156 * Math.abs(t) + off, 4.52]
      panel(lip(a, 0), lip(b, 0), [b, 35.18, 3.83], [a, 35.18, 3.83], 'tile_red')
      panel(lip(a, -0.087), lip(b, -0.087), lip(b, 0), lip(a, 0), 'door_wood', 0.67)
      panel(
        lip(b, -0.087),
        lip(a, -0.087),
        [a, lip(a, -0.088)[1], 3.98],
        [b, lip(b, -0.088)[1], 3.98],
        'wood_dark',
        0.38
      )
      // Granite below each of the four corner caps.
      const l = sign > 0 ? 2.73 : -4.38,
        r = sign > 0 ? 4.38 : -2.73
      wrap(l, r, 33.08, 34.96, 3.55, 4.38, 'granite', 0.89)
    }

    // Copper flashings, gallery and the small, square openings high in the
    // spire. The window plane follows the pitch of the upper roof exactly.
    h.rect(f, -2.129, 2.129, y + 43.61, y + 45, 2.129, dark, [0.18, 0.18, 0.04, 0.04])
    wrap(-2.24, 2.24, 43.53, 43.706, 2.09, 2.24, green, 0.72)
    wrap(-2.279, 2.279, 43.54, 43.59, 2.2, 2.279, green, 0.85)
    wrap(-2.243, 2.243, 44.88, 44.987, 2.065, 2.243, 'wood_dark', 0.43)
    for (const u of [-2.016, -0.66, 0.66, 2.016]) {
      const o = Math.abs(u) > 1 ? 2.206 : 2.214
      wrap(u - 0.19, u + 0.19, 43.698, 44.9, 2.091, o, green, 0.62)
      if (!h.lod) {
        bar(u - 0.118, u - 0.087, 43.72, 44.89, o - 0.02, o + 0.014, green, 0.88)
        bar(u - 0.161, u + 0.161, 43.715, 43.784, o - 0.02, o + 0.018, green, 0.78)
      }
    }
    const pane = (u, v, t) => [u, v, 2.075 - ((v - 45.6) * (2.075 - 0.32)) / 11.6 + t],
      strip = (a, b, l, r, t, o, m, ao) => panel(pane(a, l, t), pane(b, l, t), pane(b, r, o), pane(a, r, o), m, ao)
    strip(-0.311, 0.311, 53.42, 54.24, 0.04, 0.04, 'glass', 0.53)
    strip(-0.339, 0.339, 53.34, 53.44, 0.137, 0.024, green, 0.78)
    strip(-0.339, 0.339, 54.22, 54.31, 0.148, -0.01, dark, 0.84)
    if (!h.lod) for (const u of [-0.314, 0.314]) strip(u - 0.028, u + 0.028, 53.4, 54.25, 0.092, 0.092, green, 0.73)
    wrap(-0.45, 0.45, 56.98, 57.32, 0.3, 0.45, green, 0.81)
    panel([-0.494, 57.29, 0.494], [0.494, 57.29, 0.494], [0.328, 57.71, 0.328], [-0.328, 57.71, 0.328], green)
  }

  // Outline of the small copper weather vane in the T02 photograph.
  // Pairs are the lower and upper edges relative to the mast's pivot.
  const shape = [
    [-0.225, 0.06, 0.076],
    [-0.18, -0.114, 0.149],
    [-0.134, -0.16, 0.19],
    [-0.065, -0.183, 0.175],
    [-0.024, -0.174, 0.052],
    [0.058, -0.126, 0.049],
    [0.16, -0.156, 0.168],
    [0.289, -0.183, 0.212],
    [0.387, -0.164, 0.196],
    [0.49, -0.105, 0.122],
    [0.533, -0.024, 0.047]
  ]
  h.cyl(nx, nz, 0.046, 0.039, y + 38.11, y + 38.48, green, 8, null)
  h.cyl(nx, nz, 0.025, 0.01, y + 38.54, y + 39.04, green, 6, null)
  for (const sign of [-1, 1]) {
    const f = h.frame([nx, nz], [nx + sign * c, nz - sign * s]),
      v = (u, hgt) => f.p(sign * u, y + 38.32 + hgt, 0.009)
    for (let i = 1; i < shape.length; i++) {
      const [u, a, b] = shape[sign > 0 ? i - 1 : i],
        [t, e, g] = shape[sign > 0 ? i : i - 1]
      h.quad(
        [v(u, a), v(t, e), v(t, g), v(u, b)],
        f.n,
        [
          [u, a],
          [t, e],
          [t, g],
          [u, b]
        ],
        green
      )
    }
  }

  // The GLB ends in a bare vertical shaft. The cross faces west, with an
  // open ring at the intersection and gilt balls on its three free ends.
  const west = h.frame([X, Z], [X + s, Z + c]),
    H = y + 61.85,
    count = h.lod ? 12 : 24
  h.bar(west, -0.89, 0.89, H - 0.053, H + 0.053, -0.055, 0.055, green)
  h.rect(h.frame([X, Z], [X - s, Z - c]), -0.89, 0.89, H - 0.053, H + 0.053, 0.055, green)
  h.cyl(X, Z, 0.054, 0.043, H + 0.41, H + 0.98, green, 8, null)
  h.cyl(X, Z, 0.019, 0.01, H + 0.98, H + 1.34, dark, 5, null)
  for (let i = 0; i < count; i++) {
    const p = (j, r, d) =>
        west.p(Math.cos((2 * Math.PI * j) / count) * r, H + Math.sin((2 * Math.PI * j) / count) * r, d),
      path = [
        [0.305, 0.047],
        [0.39, 0.047],
        [0.39, -0.047],
        [0.305, -0.047]
      ]
    for (let j = 0; j < 4; j++) {
      const a = path[j],
        b = path[(j + 1) % 4],
        q = [p(i, ...a), p(i, ...b), p(i + 1, ...b), p(i + 1, ...a)],
        t = (2 * Math.PI * (i + 0.5)) / count,
        n = [
          west.n,
          [s * Math.cos(t), Math.sin(t), c * Math.cos(t)],
          west.n.map((v) => -v),
          [-s * Math.cos(t), -Math.sin(t), -c * Math.cos(t)]
        ]
      h.quad(
        q,
        n[j],
        [
          [0, 0],
          [0.09, 0],
          [0.09, 0.1],
          [0, 0.1]
        ],
        dark
      )
    }
  }
  for (const u of [-0.89, 0, 0.89]) {
    const [a, b, d] = west.p(u, u ? H : H + 0.98),
      r = u ? 0.114 : 0.141
    for (let i = -2; i < 2; i++) {
      const rad = (j) => r * Math.sqrt(1 - 0.24 * j * j)
      h.cyl(a, d, rad(i), rad(i + 1), b + (r * i) / 2, b + (r * (i + 1)) / 2, 'gold', h.lod ? 6 : 10, null)
    }
  }
}
