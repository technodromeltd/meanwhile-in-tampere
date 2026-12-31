// The three roses share a deep granite reveal, but each has its own lights.
// Openings measured on cathedral.glb, bars from f_tuomiokirkko_w and _s,
// w_pel in the cathedral atlas and Tammerfors_domkyrka_från_väster.JPG
// on Wikimedia Commons. All dimensions below are metres from the model origin.
const angle = 0.150332,
  C = Math.cos(angle),
  S = Math.sin(angle),
  tau = 2 * Math.PI,
  X = 390.389,
  Y = 97.08,
  Z = -444.918,
  W = [0, 1],
  E = [0, -1],
  N = [-1, 0],
  SOUTH = [1, 0],
  trim = 'granite_trim',
  frame = 'frame_brown'

// Remove only the stock square grids in these openings. Keep their panes,
// the stone linings and every frame in the pointed and segmental windows.
export function removeFrame(x, y, z) {
  const u = C * (x - X) - S * (z - Z),
    v = S * (x - X) + C * (z - Z),
    h = y - Y
  return (
    (Math.abs(u + 17.6) < 0.05 && Math.abs(v + 2) < 3.54 && Math.abs(h - 12.9) < 3.54) ||
    (Math.abs(v - 17.2) < 0.05 && Math.abs(u - 5.65) < 3.09 && Math.abs(h - 10.45) < 3.09) ||
    (Math.abs(v + 16.7) < 0.05 && Math.abs(u + 8.05) < 2.44 && Math.abs(h - 9.4) < 2.44)
  )
}

// A local plane for each window. Horizontal coordinates increase to the
// viewer's right. Depth is positive from the pane out towards the street.
function opening(h, [a, b], x, y, z) {
  const dx = a * C + b * S,
    dz = b * C - a * S,
    ox = X + C * x + S * z,
    oz = Z - S * x + C * z,
    point = ([s, t, d]) => [ox + dx * s - dz * d, Y + y + t, oz + dz * s + dx * d],
    f = h.frame([ox, oz], [ox + dx, oz + dz])
  function face(p, m, ao = 1, glow = 0) {
    const [a, b, c] = p,
      i = b[0] - a[0],
      j = b[1] - a[1],
      k = b[2] - a[2],
      l = c[0] - a[0],
      r = c[1] - a[1],
      s = c[2] - a[2],
      nx = j * s - k * r,
      ny = k * l - i * s,
      nz = i * r - j * l,
      len = Math.hypot(nx, ny, nz),
      n = [(nx * dx - nz * dz) / len, ny / len, (nx * dz + nz * dx) / len],
      // Project onto the dominant plane, including 45° faces of the copings.
      axis = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)),
      uv = p.map(([u, v, d]) => (axis === Math.abs(nz) ? [u, v] : axis === Math.abs(nx) ? [d, v] : [u, d]))
    if (p.length === 4) h.quad(p.map(point), n, uv, m, ao, glow)
    else for (let j = 0; j < 3; j++) h.I.push(h.v(point(p[j]), n, ...uv[j], m, ao, glow))
  }
  // A cut block with four sloping arrises. Slight variations in projection
  // follow the joints, so grazing light catches each stone individually.
  function block(p, d, relief, tone = 1, m = trim) {
    const x = (p[0][0] + p[2][0]) / 2,
      y = (p[0][1] + p[2][1]) / 2,
      top = p.map(([u, v]) => [u + (x - u) * 0.065, v + (y - v) * 0.065, d + relief])
    face(top, m, tone)
    if (h.lod) return
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      face([[...p[i], d], [...p[j], d], top[j], top[i]], m, [0.36, 0.36, tone, tone])
    }
  }
  const bar = (x0, x1, y0, y1, d0, d1, m = trim, ao = 1) => h.bar(f, x0, x1, Y + y + y0, Y + y + y1, d0, d1, m, ao)
  return { face, block, bar, lod: h.lod }
}

// Beaded meeting rails and radial divisions, cut into the two circular
// frames. The small depth changes at crossings keep the joints legible.
function rail(w, [x, y], [u, v], width, d, m = frame) {
  const l = Math.hypot(u - x, v - y),
    a = ((y - v) * width) / (2 * l),
    b = ((u - x) * width) / (2 * l),
    at = (s, y, t) => [s + t * a, y + t * b, d],
    p = [at(x, y, -0.78), at(u, v, -0.78), at(u, v, 0.78), at(x, y, 0.78)]
  w.face(p, m, 0.95)
  if (w.lod) return
  w.face([[x - a, y - b, 0.005], [u - a, v - b, 0.005], p[1], p[0]], m, [0.4, 0.4, 0.9, 0.9])
  w.face([p[3], p[2], [u + a, v + b, 0.005], [x + a, y + b, 0.005]], m, [0.9, 0.9, 0.4, 0.4])
}

const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)]
function hoop(w, r, width, d, n, m) {
  const profile = w.lod
    ? [
        [r + width / 2, d],
        [r - width / 2, d]
      ]
    : [
        [r + width * 0.59, 0.004],
        [r + width * 0.42, d],
        [r - width * 0.42, d],
        [r - width * 0.59, 0.004]
      ]
  for (let i = 0; i < n; i++) {
    const p = (j, k) => [...polar(profile[j][0], (tau * k) / n), profile[j][1]]
    for (let j = 1; j < profile.length; j++)
      w.face([p(j - 1, i), p(j - 1, i + 1), p(j, i + 1), p(j, i)], m, j === 2 ? 1 : 0.73)
  }
}

function rose(w, r, sections, inner, grid, vent) {
  const west = sections === 32,
    n = w.lod ? 32 : 64,
    rim = r * inner
  hoop(w, r - 0.055, 0.113, 0.099, n, frame)
  // The north (pelican) light has a square lattice right out to its rim.
  if (sections) hoop(w, rim, 0.107, 0.116, n, frame)
  for (let i = 0; i < sections; i++) {
    const a = (tau * i) / sections
    rail(w, polar(rim, a), polar(r - 0.05, a), i % 2 ? 0.052 : 0.09, 0.083)
    if (west && i % 8 === 4) rail(w, polar(r * 0.47 * Math.SQRT2, a), polar(rim, a), 0.055, 0.084)
  }
  const half = grid[0] * r
  for (const axis of [0, 1]) {
    const draw = (u, a, b, width) => {
      const p = (v) => (axis ? [v, u] : [u, v])
      rail(w, p(a), p(b), width, axis ? 0.079 : 0.069)
    }
    // The central light is a single square pane. The bars on its axes
    // stop against its frame.
    for (const s of [-1, 1]) {
      draw(0, s * half, s * rim, 0.065)
      for (const [j, q] of grid.entries()) {
        const x = s * q * r,
          l = west && j === 2 ? Math.abs(x) : Math.sqrt(rim * rim - x * x)
        draw(x, -l, l, j === 0 || ((west || !sections) && j === 1) ? 0.105 : 0.057)
      }
    }
  }
  if (!w.lod)
    w.face(
      [
        [-half, -half, 0.022],
        [half, -half, 0.022],
        [half, half, 0.022],
        [-half, half, 0.022]
      ],
      'pb1',
      1,
      0.21
    )

  // Cut stone voussoirs follow the 32 facets of the existing reveal.
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      b = ((i + 1) * tau) / 32,
      radius = r + 0.55 + (i < 16 ? 0.16 + 0.22 * Math.sin((a + b) / 2) : 0)
    w.block(
      [polar(r + 0.016, a), polar(radius, a), polar(radius, b), polar(r + 0.016, b)],
      0.664,
      0.036 + 0.024 * Math.cos(i * 13.8),
      0.9 + 0.08 * Math.sin(i * 2.7)
    )
    if (!w.lod) {
      const arc = (radius, z) => [
          [...polar(radius, a), z],
          [...polar(radius, b), z]
        ],
        lip = arc(r - 0.043, 0.627)
      w.face([...arc(r + 0.016, 0.664), ...lip.slice().reverse()], trim, 0.96)
      w.face([...lip, ...arc(r - 0.013, 0.382).reverse()], trim, 0.72 + 0.06 * Math.sin(i * 1.6))
    }
  }
  // Five recessed ventilation slots under a common stone head.
  if (!w.lod) {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.62
      w.bar(x - 0.3, x + 0.3, vent - 0.105, vent, 0.582, 0.731)
      w.bar(x - 0.301, x + 0.301, vent + 0.55, vent + 0.704, 0.59, 0.681)
      w.bar(x - 0.175, x + 0.175, vent + 0.025, vent + 0.094, 0.293, 0.48, frame, 0.67)
      w.bar(x - 0.175, x + 0.175, vent + 0.094, vent + 0.235, 0.293, 0.332, 'pb2')
    }
    for (let i = -3; i <= 2; i++) w.bar(i * 0.62 + 0.188, i * 0.62 + 0.432, vent, vent + 0.55, 0.588, 0.689)
  }
  if (west) {
    // The west light is interrupted by the small gable of the porch.
    const a = [0, -1.47, 0.74],
      b = [-2.04, -3.51, 0.74],
      c = [2.04, -3.51, 0.74]
    w.face([a, b, c], 'granite')
    w.face([[-2.04, -4.04, 0.74], [2.04, -4.04, 0.74], c, b], 'granite')
    for (const [p, q] of [
      [a, b],
      [c, a]
    ]) {
      w.face([p, [p[0], p[1], 0], [q[0], q[1], 0], q], trim, 0.85)
      const edge = (dy, d) => [p, q].map(([x, y]) => [x, y + dy, d])
      w.face([...edge(0.04, 0.77), ...edge(-0.054, 0.77).reverse()], 'copper')
      w.face([...edge(0.04, 0.048), ...edge(0.04, 0.77).reverse()], 'copper')
    }
    if (!w.lod) {
      for (const s of [-1, 1]) {
        // Twin notches and fluted corbels under the pointed interruption.
        const x = s * 1.83
        w.bar(x - 0.37, x + 0.37, -3.69, -3.25, 0.567, 1.02)
        for (const flute of [-0.21, 0, 0.21])
          w.bar(x + flute - 0.083, x + flute + 0.083, -3.99, -3.69, 0.591, 0.87, trim, 0.61)
        w.bar(s * 0.38 - 0.1, s * 0.38 + 0.1, -2.81, -2.56, 0.747, 0.764, 'black', 0.6)
        w.bar(s * 3.35 - 0.083, s * 3.35 + 0.083, -0.045, 0.045, 0.089, 0.215, 'metal_dark')
      }
      w.bar(-0.8, 0.8, -2.57, -2.46, 0.739, 0.81, trim)
    }
  } else w.bar(-0.21, 0.21, -r - 0.88, -r - 0.4, 0.582, 0.95)
}

// Each side of a pointed opening is a sixty-degree arc struck from the
// opposite jamb. Three broad lower windows have segmental heads instead.
function arch(w, r, height, border, d, segment = false) {
  const radius = segment ? (r * r + 1.05 * 1.05) / 2.1 : 2 * r,
    arc = segment ? Math.asin(r / radius) : Math.PI / 3,
    spring = height - (segment ? 1.05 : Math.sqrt(3) * r),
    path = [[r, 0]]
  for (let i = 0; i <= 8; i++) {
    const side = i <= 4 ? 1 : -1,
      a = segment ? (arc * (4 - i)) / 4 : (arc * Math.min(i, 8 - i)) / 4
    path.push(
      segment
        ? [radius * Math.sin(a), height - radius + radius * Math.cos(a)]
        : [side * (radius * Math.cos(a) - r), spring + radius * Math.sin(a)]
    )
  }
  path.push([-r, 0])
  // Intersect neighbouring edges of the original eight-facet opening so
  // the pitched faces meet at the crown without a step or an open joint.
  const normals = path.slice(1).map(([x, y], i) => {
    const a = path[i][1] - y,
      b = x - path[i][0],
      l = Math.hypot(a, b)
    return [-a / l, -b / l]
  })
  const edge = (i, offset) => {
    const a = normals[Math.max(i - 1, 0)],
      b = normals[Math.min(i, normals.length - 1)],
      t = offset / (1 + a[0] * b[0] + a[1] * b[1])
    return [path[i][0] + (a[0] + b[0]) * t, path[i][1] + (a[1] + b[1]) * t]
  }
  for (let i = 0; i < 10; i++) {
    const a = edge(i, 0.009),
      b = edge(i, border - 0.006),
      c = edge(i + 1, border - 0.006),
      e = edge(i + 1, 0.009)
    w.block([a, b, c, e], d + 0.004, 0.031 + 0.012 * Math.sin(5.1 * i), 0.92 + 0.065 * Math.sin(3.8 * i))
    // Narrow return against the glass. The existing timber mullions
    // and the broad, shaded granite lining stay visible between the lips.
    const p = (j, u, z) => [...edge(j, u), z]
    w.face(
      [p(i, 0.009, d + 0.004), p(i + 1, 0.009, d + 0.004), p(i + 1, -0.04, d - 0.078), p(i, -0.04, d - 0.078)],
      trim,
      0.86
    )
    w.face(
      [p(i, -0.04, d - 0.078), p(i + 1, -0.04, d - 0.078), p(i + 1, -0.012, d - 0.272), p(i, -0.012, d - 0.272)],
      trim,
      0.72
    )
    w.face([p(i, 0.01, 0.094), p(i + 1, 0.01, 0.094), p(i + 1, -0.046, 0.094), p(i, -0.046, 0.094)], frame, 0.87)
    w.face([p(i, -0.046, 0.094), p(i + 1, -0.046, 0.094), p(i + 1, -0.063, 0.033), p(i, -0.063, 0.033)], frame, 0.56)
  }
  // Sloped sill and its projecting drip edge.
  w.face(
    [
      [-r, 0.016, d + 0.085],
      [r, 0.016, d + 0.085],
      [r, 0.088, 0.034],
      [-r, 0.088, 0.034]
    ],
    trim,
    0.87
  )
  w.bar(-r - border, r + border, -0.13, 0.016, d - 0.09, d + 0.085)
  w.bar(-r - border + 0.03, r + border - 0.03, -0.163, -0.13, d - 0.09, d + 0.031, trim, 0.54)
}

// Fourteen flat casements around the little round stair turret. The granite
// piers stand at vertices of the 2.4 m polygon, the glazing on the chords.
function stairLights(h) {
  const radius = 2.4 * Math.cos(Math.PI / 14)
  for (let i = 0; i < 14; i++) {
    const a = (tau * (i + 0.5)) / 14,
      x = Math.cos(a),
      z = Math.sin(a),
      w = opening(h, [z, -x], -22.3 + radius * x, 4.75, 9.6 + radius * z)
    for (const s of [-1, 1]) rail(w, [s * 0.332, 0], [s * 0.332, 1.35], 0.08, 0.085)
    for (const y of [0.04, 0.45, 0.9, 1.31]) rail(w, [-0.34, y], [0.34, y], 0.061, 0.072)
    w.bar(-0.363, 0.363, -0.024, 0.022, 0.035, 0.134, 'metal_dark')
  }
}

export function windows(h) {
  const win = (side, x, y, z) => opening(h, side, x, y, z)
  rose(win(W, -17.6, 12.9, -2), 3.5, 32, 0.75, [0.14, 0.28, 0.47], 6.2)
  rose(win(SOUTH, 5.65, 10.45, 17.2), 3.05, 24, 0.73, [0.18, 0.345, 0.5], 5.85)
  rose(win(N, -8.05, 9.4, -16.7), 2.4, 0, 0.98, [0.23, 0.46, 0.7], 4.5)
  if (h.lod) return
  stairLights(h)
  for (const window of [
    win(SOUTH, -8.2, 6.2, 12.75),
    win(N, 1.8, 6.2, -16.25),
    win(N, 9.8, 6.2, -16.25),
    win(E, 18.7, 7, -1.3)
  ])
    arch(window, 1.65, 3.9, 0.45, 0.67)
  for (const window of [win(N, 1.8, 2.4, -16.3), win(N, 9.8, 2.4, -16.3), win(E, 18.75, 2.4, -1.3)])
    arch(window, 1.5, 1.9, 0.4, 0.62, true)
  for (const i of [-1, 0, 1]) {
    arch(win(SOUTH, -7.6 + 2 * i, 2.35, 12.8), 0.65, 2.2, 0.3, 0.62)
    arch(win(SOUTH, 5.65 + 2.15 * i, 2.35, 17.25), 0.725, 2.6, 0.3, 0.62)
    arch(win(N, -8.05 + 2 * i, 2.4, -16.75), 0.675, 2.4, 0.3, 0.62)
  }
  for (const z of [-6, -4.5, 2.4, 4]) arch(win(W, -22.7, 2.2, z), 0.5, 1.7, 0.22, 0.55)
  arch(win(W, -1.4, 5.5, 15.4), 0.4, 1.8, 0.25, 0.55)
  arch(win(E, 12.7, 5.5, 15.4), 0.4, 1.8, 0.25, 0.55)
}
