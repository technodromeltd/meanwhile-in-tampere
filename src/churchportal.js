// West entrance, read from Martti Jokinen's 1990 photograph for Museovirasto
// https://finna.fi/Record/museovirasto.D20D6149488B8B5B7256B348935EC651
// and f_tuomiokirkko_w.webp. The other portals have different doors and carving.
// The two arch profiles are measured in cathedral.glb, from the present pavement.
// x is right as you enter, z is out towards Tuomiokirkonkatu. The existing
// timber at z=0 remains the backing for the leaves and their recessed panels.
const reveal = [
  [1.55, 0],
  [1.55, 1.175],
  [1.444, 1.977],
  [1.134, 2.726],
  [0.642, 3.367],
  [0, 3.86]
]
const outer = [
  [2.05, 0],
  [2.05, 1.208],
  [1.931, 2.108],
  [1.571, 2.978],
  [0.998, 3.724],
  [0, 4.49]
]
const opening = [
  [1.004, 0],
  [1.004, 1.42],
  [1.004, 2.14],
  [0.902, 2.349],
  [0.724, 2.562],
  [0.508, 2.775],
  [0.265, 2.982],
  [0, 3.17]
]
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const at = (points, y) => {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1],
      [x1, y1] = points[i]
    if (y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
  }
  return 0
}
const sub = (a, b) => a.map((v, i) => v - b[i])
const unit = (a) => {
  const r = Math.hypot(...a)
  return a.map((v) => v / r)
}
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u]
const stone = 'granite_trim',
  iron = 'metal_dark',
  wood = 'oak',
  pane = 'pb2'
const turn = Math.PI * 2

export function portal(h) {
  const c = Math.cos(0.1504),
    s = Math.sin(0.1504),
    fine = !h.lod
  let side = 1
  // Small polygons with metre UVs. Mirrored leaves share the joinery but
  // keep their own grain and the correct triangle winding.
  function vertex([x, y, z], [a, b, d], m, ao) {
    const u = Math.abs(a) > Math.abs(d) ? z : x * side
    return h.v(
      [368.3582 + side * x * s - z * c, 97.57 + y, -442.79464 + side * x * c + z * s],
      [side * a * s - d * c, b, side * a * c + d * s],
      u,
      Math.abs(b) > 0.78 ? z : y,
      m,
      ao
    )
  }
  function tri(a, b, c) {
    if (side < 0) h.I.push(a, c, b)
    else h.I.push(a, b, c)
  }
  function face(p, m, ao = 1) {
    const n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0])))
    const q = p.map((v, i) => vertex(v, n, m, Array.isArray(ao) ? ao[i] : ao))
    tri(q[0], q[1], q[2])
    if (q.length === 4) tri(q[0], q[2], q[3])
  }
  function bridge(a, b, m, ao = 1) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      face([a[i], a[j], b[j], b[i]], m, ao)
    }
  }
  const rect = (x, X, y, Y, z) => [
    [x, y, z],
    [X, y, z],
    [X, Y, z],
    [x, Y, z]
  ]
  function block(x, X, y, Y, z, Z, m, ao = 1, bevel = 0) {
    const rim = rect(x, X, y, Y, Z - bevel)
    if (fine || Z - z > 0.06) bridge(rect(x, X, y, Y, z), rim, m, [ao * 0.54, ao * 0.54, ao * 0.91, ao * 0.91])
    const front = rect(x + bevel, X - bevel, y + bevel, Y - bevel, Z)
    if (fine && bevel) bridge(rim, front, m, ao)
    face(fine ? front : rim, m, ao)
  }
  // Turned bosses, handles and the raised stone medallion. The profile runs
  // from its outside edge inwards. A zero last radius closes it with a fan.
  function boss(x, y, profile, m, n) {
    let prev
    for (let i = 0; i < profile.length; i++) {
      const [r, z, ao = 1] = profile[i],
        [r0, z0] = profile[Math.max(0, i - 1)],
        [r1, z1] = profile[Math.min(profile.length - 1, i + 1)]
      const row = []
      if (!r) {
        const apex = vertex([x, y, z], [0, 0, 1], m, ao)
        for (let j = 0; j < n; j++) tri(prev[j], prev[(j + 1) % n], apex)
        return
      }
      for (let j = 0; j < n; j++) {
        const a = (turn * j) / n,
          u = Math.cos(a),
          v = Math.sin(a)
        row.push(vertex([x + r * u, y + r * v, z], unit([(z1 - z0) * u, (z1 - z0) * v, r0 - r1]), m, ao))
      }
      if (prev)
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n
          tri(prev[j], prev[k], row[j])
          tri(row[j], prev[k], row[k])
        }
      prev = row
    }
  }
  function rod(a, b, r, m, n = 6) {
    const d = unit(sub(b, a)),
      u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(d, u)
    let last
    for (let i = 0; i <= n; i++) {
      const angle = (turn * i) / n
      const N = u.map((q, j) => q * Math.cos(angle) + v[j] * Math.sin(angle))
      const q = [a, b].map((p) =>
        vertex(
          p.map((q, j) => q + r * N[j]),
          N,
          m,
          1
        )
      )
      if (i) {
        tri(last[0], q[0], q[1])
        tri(q[1], last[1], last[0])
      }
      last = q
    }
  }
  function leaf() {
    // Three courses of square fields, six lights above the lock rail.
    block(0.009, 0.151, 0.02, 2.146, 0.025, 0.089, wood, 0.94, 0.009)
    block(0.824, 0.977, 0.02, 2.146, 0.02, 0.089, wood, 0.91, 0.01)
    block(0.151, 0.824, 0.154, 0.236, 0.028, 0.081, wood, 0.92, 0.006)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const x = 0.151 + (i * 0.673) / 3,
          X = x + 0.673 / 3,
          y = 0.236 + j * 0.237,
          Y = y + 0.237
        const frame = rect(x, X, y, Y, 0.082),
          edge = rect(x + 0.043, X - 0.043, y + 0.047, Y - 0.047, 0.082)
        bridge(frame, edge, wood, (i + j) % 2 ? 0.91 : 0.87)
        const inset = rect(x + 0.055, X - 0.055, y + 0.059, Y - 0.059, 0.052)
        bridge(edge, inset, wood, [0.88, 0.88, 0.48, 0.48])
        face(inset, wood, [0.75, 0.75, 0.45, 0.45])
      }
    block(0.151, 0.824, 0.947, 1.509, 0.02, 0.081, wood, 0.93, 0.009)
    for (let i = 0; i < 3; i++) {
      const x = 0.151 + (i * 0.673) / 3,
        X = x + 0.673 / 3
      bridge(rect(x, X, 1.509, 1.916, 0.082), rect(x + 0.034, X - 0.034, 1.55, 1.875, 0.082), wood, 0.95)
      bridge(
        rect(x + 0.034, X - 0.034, 1.55, 1.875, 0.082),
        rect(x + 0.043, X - 0.043, 1.56, 1.865, 0.044),
        wood,
        [0.87, 0.87, 0.41, 0.41]
      )
      face(rect(x + 0.043, X - 0.043, 1.56, 1.865, 0.044), pane)
      block(x + 0.041, X - 0.041, 1.695, 1.73, 0.043, 0.076, wood, 0.8, 0.004)
    }
    block(0.151, 0.824, 1.916, 2.15, 0.03, 0.082, wood, 0.91, 0.005)
    block(0.011, 0.972, 0.012, 0.226, 0.08, 0.102, iron, 0.94, 0.005)
    block(0.018, 0.956, 1.95, 2.117, 0.076, 0.102, iron, 0.94, 0.006)
    // Iron straps with pierced chevrons, a scalloped escutcheon and bar pulls.
    block(0.166, 0.806, 1.119, 1.407, 0.077, 0.105, iron, 1, 0.007)
    block(0.043, 0.144, 1.064, 1.428, 0.084, 0.109, iron, 0.94, 0.006)
    boss(
      0.553,
      1.262,
      [
        [0.184, 0.102, 0.38],
        [0.166, 0.134],
        [0.146, 0.146],
        [0.129, 0.134, 0.53],
        [0.114, 0.145],
        [0.095, 0.165],
        [0, 0.171]
      ],
      iron,
      fine ? 24 : 12
    )
    boss(
      0.094,
      1.258,
      [
        [0.048, 0.107],
        [0.043, 0.133],
        [0, 0.137]
      ],
      iron,
      10
    )
    const elbow = [0.094, 1.258, 0.198]
    rod([0.094, 1.258, 0.12], elbow, 0.026, iron, 8)
    rod(elbow, [0.553, 1.258, 0.198], 0.022, iron, 8)
    rod([0.553, 1.258, 0.152], [0.553, 1.258, 0.198], 0.027, iron, 8)
    if (!fine) return
    for (const x of [0.094, 0.553])
      boss(
        x,
        1.258,
        [
          [0.034, 0.177],
          [0.034, 0.212],
          [0.027, 0.219],
          [0, 0.224]
        ],
        iron,
        10
      )
    for (let i = 0; i < 18; i++) {
      const t = (turn * i) / 18
      boss(
        0.553 + 0.151 * Math.cos(t),
        1.262 + 0.151 * Math.sin(t),
        [
          [0.014, 0.141, 0.56],
          [0.01, 0.151],
          [0, 0.155]
        ],
        iron,
        6
      )
    }
    for (const x of [0.195, 0.778])
      for (const y of [1.135, 1.391])
        boss(
          x,
          y,
          [
            [0.013, 0.104],
            [0, 0.114]
          ],
          iron,
          7
        )
    for (let i = 0; i < 6; i++)
      boss(
        0.055 + i * 0.174,
        0.201,
        [
          [0.009, 0.101],
          [0, 0.11]
        ],
        iron,
        6
      )
    for (const y of [0.35, 1.588]) block(0.959, 0.99, y, y + 0.194, 0.064, 0.106, iron, 0.86, 0.006)
    // Little punched leaves around the rosette and the top strap.
    for (const [x, y, a, z] of [
      [0.236, 1.327, -0.54, 0.1065],
      [0.23, 1.26, 0, 0.1065],
      [0.236, 1.193, 0.54, 0.1065],
      [0.748, 1.319, 0.68, 0.1065],
      [0.758, 1.26, 0, 0.1065],
      [0.748, 1.201, -0.68, 0.1065],
      [0.137, 2.048, -0.18, 0.104],
      [0.222, 2.026, -0.49, 0.104],
      [0.304, 2.004, -0.58, 0.104],
      [0.683, 2.036, 0.76, 0.104],
      [0.753, 2.036, 0.76, 0.104],
      [0.823, 2.036, 0.76, 0.104],
      [0.893, 2.036, 0.76, 0.104]
    ]) {
      const p = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), z]
      const pin = [p(-0.036, 0), p(0, -0.013), p(0.036, 0), p(0, 0.013)]
      const lip = pin.map(([x, y, h], i) => {
        const a = lerp(pin[(i + 2) % 4], [x, y, h], 1.13)
        return [a[0], a[1], h + 0.003]
      })
      bridge(lip, pin, iron, 0.77)
      face(pin, wood, 0.79)
    }
    if (side === 1) {
      boss(
        0.094,
        1.376,
        [
          [0.022, 0.108],
          [0.019, 0.116],
          [0, 0.116]
        ],
        'gold',
        10
      )
      face(rect(0.09, 0.098, 1.366, 1.385, 0.118), iron, 0.5)
    }
  }
  function fanlight() {
    const crown = opening.slice(2)
    for (let j = 1; j < crown.length; j++) {
      const [x, y] = crown[j - 1],
        [X, Y] = crown[j]
      const a = [x, y, 0.046],
        b = [X, Y, 0.046]
      if (X === 0) face([[0, y, 0.046], a, b], pane)
      else face([[0, y, 0.046], a, b, [0, Y, 0.046]], pane)
    }
    if (side === 1)
      for (const y of [2.16, 2.416, 2.674, 2.928]) {
        const x = at(opening, y)
        block(-x, x, y - 0.02, y + 0.02, 0.042, 0.092, wood, 0.94, 0.004)
      }
    for (let i = side === 1 ? 0 : 1; i < 5; i++) {
      const x = i * 0.221
      let y
      for (let j = 1; j < crown.length; j++) {
        const [u, v] = crown[j - 1],
          [U, V] = crown[j]
        if (x >= U) {
          y = v + ((V - v) * (u - x)) / (u - U)
          break
        }
      }
      block(x - 0.018, x + 0.018, 2.165, y, 0.043, 0.1, wood, 0.94, 0.004)
    }
    for (let j = 1; j < crown.length; j++) {
      const head = ([x, y]) => [0.94 * x, 2.136 + (y - 2.14) * 0.94, 0.11]
      const a = crown[j - 1],
        b = crown[j]
      face([head(a), [...a, 0.11], [...b, 0.11], head(b)], wood)
      face([head(a), head(b), [...head(b).slice(0, 2), 0.045], [...head(a).slice(0, 2), 0.045]], wood, 0.67)
    }
  }
  function carvings() {
    // The oak sits at the back of a long reveal. Splay the masonry very
    // slightly, then cut a fillet round the decorated face of the inner arch.
    const inset = opening.map(([x, y]) => [x * 1.019, y * 1.006])
    const lip = opening.map(([x, y]) => [x * 1.045, y * 1.012])
    for (let i = 1; i < opening.length; i++) {
      const a = opening[i - 1],
        b = opening[i],
        A = inset[i - 1],
        B = inset[i]
      face(
        [
          [...a, 0.023],
          [...A, 1.292],
          [...B, 1.292],
          [...b, 0.023]
        ],
        stone,
        [0.62, 0.92, 0.92, 0.62]
      )
      face(
        [
          [...A, 1.292],
          [...lip[i - 1], 1.324],
          [...lip[i], 1.324],
          [...B, 1.292]
        ],
        stone,
        0.94
      )
      if (i < 3)
        face(
          [
            [0.975, a[1], 0.066],
            [...a, 0.066],
            [...b, 0.066],
            [0.975, b[1], 0.066]
          ],
          'door_wood',
          0.66
        )
    }
    const heights = [...new Set([...lip, ...reveal].map((p) => p[1]))].sort((a, b) => a - b)
    const row = (y) => [
      [at(lip, y), y, 1.324],
      [at(reveal, y), y, 1.324]
    ]
    for (let i = 1; i < heights.length; i++) {
      const [a, b] = row(heights[i - 1]),
        [A, B] = row(heights[i])
      face(i === heights.length - 1 ? [a, b, A] : [a, b, B, A], stone, i <= 3 ? 0.86 : 0.67)
    }
    // A fan of feathered pinions on either side under the stone rosettes.
    const feather = (u, v) => {
      const a = -1.52 + 1.692 * v,
        r = 0.14 + 0.85 * u
      return [1.075 + 0.342 * r * Math.cos(a), 2.03 + 0.557 * r * Math.sin(a), 1.324]
    }
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        const u = j / 3,
          U = (j + 1) / 3,
          v = i / 6,
          V = (i + 1) / 6
        const p = [feather(u, v), feather(U, v), feather(U, V), feather(u, V)]
        const q = p.map(([x, y, z], k) => [x, y, z + 0.026 + 0.008 * j + (k === 0 || k === 1 ? 0.01 : 0)])
        const r = q.map((a, i) => lerp(a, q[(i + 2) % 4], 0.066))
        face(r, stone, 0.95)
        if (fine) bridge(p, r, stone, [0.44, 0.44, 0.98, 0.98])
      }
    // Small rounded stones in staggered ranks. Leave space for the cross.
    const pitch = fine ? 0.105 : 0.147
    for (let j = 0, y = 2.19; y < 3.76; j++, y += pitch * 0.91) {
      const lo = at(lip, y) + pitch * 0.55,
        hi = at(reveal, y) - pitch * 0.65
      for (let x = (j % 2 ? 0.5 : 1) * pitch; x < hi; x += pitch) {
        if (x < lo || Math.hypot(x, y - 3.447) < 0.228 + pitch * 0.52) continue
        boss(
          x,
          y,
          [
            [pitch * 0.49, 1.323, 0.56],
            [pitch * 0.366, 1.361, 0.96],
            [0, 1.38]
          ],
          stone,
          fine ? 7 : 4
        )
      }
    }
    // Slightly rounded arris around the carved field.
    for (let i = 1; i < reveal.length; i++) {
      const a = reveal[i - 1],
        b = reveal[i]
      rod([a[0] * 0.986, a[1] * 0.994, 1.338], [b[0] * 0.986, b[1] * 0.994, 1.338], 0.036, stone, fine ? 8 : 5)
    }
  }
  function dressStone() {
    // Jointed voussoirs follow both edges of the original arch. Leave the
    // continuous stone trim visible in the joints between the rough faces.
    for (let i = 2; i < reveal.length; i++) {
      const N = i === 5 ? 1 : 2
      for (let j = 0; j < N; j++) {
        const point = (path, t) => lerp(path[i - 1], path[i], i === 5 ? 0.71 * t : t / N)
        const p = [point(reveal, j), point(outer, j), point(outer, j + 1), point(reveal, j + 1)]
        for (const k of [0, 3]) {
          p[k][0] *= 0.986
          p[k][1] *= 0.994
        }
        const d = 2.142 + 0.024 * h.rnd(),
          ao = 0.79 + 0.2 * h.rnd()
        const base = p.map((a, k) => [...a, k === 0 || k === 3 ? 1.32 : 1.99])
        const edge = p.map((a, k) => [...lerp(a, p[(k + 2) % 4], 0.013), d])
        const q = p.map((a, k) => [...lerp(a, p[(k + 2) % 4], 0.032 + h.rnd() * 0.046), d + 0.012 + h.rnd() * 0.024])
        bridge(base, edge, stone, [0.48, 0.48, 0.86, 0.86])
        if (fine) {
          bridge(edge, q, stone, [ao * 0.92, ao * 0.92, ao, ao])
          const apex = [...lerp(p[0], p[2], 0.42 + 0.16 * h.rnd()), d + 0.021 + h.rnd() * 0.014]
          for (let k = 0; k < 4; k++) face([q[k], q[(k + 1) % 4], apex], stone, ao)
        } else face(edge, stone, ao)
      }
    }
    if (side === 1) {
      // A single projecting keystone closes the two angled courses.
      const outline = [
        [-0.184, 3.695],
        [0.184, 3.695],
        [0.289, 4.267],
        [0.289, 4.51],
        [-0.289, 4.51],
        [-0.289, 4.267]
      ]
      const p = outline.map(([x, y]) => [x, y, y < 4 ? 1.32 : 1.993])
      const q = outline.map(([x, y]) => [x * 0.98, y + (4.1 - y) * 0.012, 2.184])
      const r = outline.map(([x, y]) => [x * 0.88, (y - 4.1) * 0.92 + 4.1, 2.215])
      for (let j = 0; j < p.length; j++) {
        const k = (j + 1) % p.length
        face([p[j], p[k], q[k], q[j]], stone, [0.51, 0.51, 0.86, 0.86])
        face([q[j], q[k], r[k], r[j]], stone, 0.87)
        face([r[j], r[k], [0.01, 4.18, 2.228]], stone, 0.91)
      }
    }
    // The chamfered plinth continues onto the cheek walls beneath the lights.
    const courses = [
      [1.518, 2.053, 2.233, 2.086],
      [2.053, 2.99, 2.117, 2.007]
    ]
    for (const [x, X, d, z] of courses) {
      const bands = [
        [-0.48, d - 0.062],
        [0.82, d - 0.062],
        [0.84, d],
        [0.91, d],
        [1.169, z],
        [1.205, z - 0.026]
      ]
      for (let j = 1; j < bands.length; j++) {
        const [y, a] = bands[j - 1],
          [Y, b] = bands[j]
        face(
          [
            [x, y, a],
            [X, y, a],
            [X, Y, b],
            [x, Y, b]
          ],
          'stone_steps',
          j === 2 ? 0.62 : 0.91
        )
        if (x < 2)
          face(
            [
              [x, y, 1.313],
              [x, y, a],
              [x, Y, b],
              [x, Y, 1.313]
            ],
            'stone_steps',
            0.79
          )
        face(
          [
            [X, y, a],
            [X, y, 1.96],
            [X, Y, 1.96],
            [X, Y, b]
          ],
          'stone_steps',
          0.82
        )
      }
    }
  }
  function lantern() {
    const x = 2.378,
      y = 3.022,
      z = 2.316,
      n = fine ? 12 : 8
    boss(
      x,
      y + 0.153,
      [
        [0.096, 1.99],
        [0.082, 2.04],
        [0, 2.04]
      ],
      'copper',
      n
    )
    rod([x, y + 0.153, 2.031], [x, y + 0.153, z], 0.033, 'copper')
    // Opal glass bowl with dark ribs, an oxidised copper lid and finial.
    const profile = [
      [0, -0.139],
      [0.113, -0.128],
      [0.124, -0.101],
      [0.165, 0.079],
      [0.201, 0.081],
      [0.201, 0.103],
      [0.13, 0.124],
      [0.043, 0.134],
      [0.022, 0.177],
      [0, 0.183]
    ]
    for (let i = 0; i < n; i++) {
      const point = ([r, h], j, add = 0) => [
        x + (r + add) * Math.sin((j * turn) / n),
        y + h,
        z + (r + add) * Math.cos((j * turn) / n)
      ]
      for (let j = 1; j < profile.length; j++) {
        const p = profile[j - 1],
          q = profile[j]
        const a = point(p, i),
          b = point(p, i + 1),
          A = point(q, i),
          B = point(q, i + 1)
        face(!p[0] ? [a, B, A] : !q[0] ? [a, b, A] : [a, b, B, A], j === 3 ? 'lampw' : j > 4 ? 'copper' : iron)
      }
      if (!(i % (n / 4))) rod(point(profile[2], i, 0.003), point(profile[3], i, 0.003), 0.011, iron, 5)
    }
  }
  for (side of [1, -1]) {
    leaf()
    fanlight()
    carvings()
    dressStone()
    lantern()
  }
  side = 1
  boss(
    0,
    3.447,
    [
      [0.235, 1.322, 0.46],
      [0.222, 1.373],
      [0.197, 1.387],
      [0.18, 1.351, 0.58],
      [0, 1.353, 0.71]
    ],
    stone,
    fine ? 32 : 16
  )
  block(-0.045, 0.045, 3.27, 3.624, 1.35, 1.404, stone, 1, 0.005)
  for (const x of [-0.173, 0.045]) block(x, x + 0.128, 3.401, 3.493, 1.35, 1.404, stone, 1, 0.005)
}
