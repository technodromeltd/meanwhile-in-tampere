// The slow parts of reading the world, off the page: ground meshes, one buffer per attribute for the buildings, the map of the street lamps.
// Text of a worker (worldbuild.js); without workers the same functions run on the page.
// ground: three levels of detail with skirts for every 256 m square; the triangle lists are the same for all squares
function ground(H, nx, nz, cell, cx, cz) {
  const hn = (i, j) => {
      const I = i < 0 ? 0 : i > nx - 1 ? nx - 1 : i,
        J = j < 0 ? 0 : j > nz - 1 ? nz - 1 : j,
        h = H[J * nx + I]
      return i === I && j === J ? h : 2 * h - H[(2 * J - j) * nx + 2 * I - i] /* over the border the slope goes on */
    },
    out = [],
    index = []
  for (const st of [1, 2, 4]) {
    const n = 64 / st,
      I = new Uint16Array(n * n * 6 + n * 24)
    let q = 0
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i
        I[q++] = a
        I[q++] = a + n + 1
        I[q++] = a + 1
        I[q++] = a + 1
        I[q++] = a + n + 1
        I[q++] = a + n + 2
      }
    let r = (n + 1) * (n + 1)
    for (const f of [(k) => k, (k) => n * (n + 1) + k, (k) => k * (n + 1), (k) => k * (n + 1) + n])
      for (let k = 0; k < n; k++) {
        const a = f(k),
          b = f(k + 1),
          s = r + 1
        I[q++] = a
        I[q++] = b
        I[q++] = r
        I[q++] = b
        I[q++] = s
        I[q++] = r
        I[q++] = a
        I[q++] = r
        I[q++] = b
        I[q++] = b
        I[q++] = r
        I[q++] = s
        r += 2
      }
    index.push(I)
  }
  for (let z = 0; z < cz; z++)
    for (let x = 0; x < cx; x++)
      for (const st of [1, 2, 4]) {
        const n = 64 / st,
          m = (n + 1) * (n + 1) + n * 8,
          P = new Float32Array(m * 3),
          N = new Int16Array(m * 4)
        let v = 0,
          lo = 1e9,
          hi = -1e9
        const add = (i, j, d) => {
          const a = x * 64 + i * st,
            b = z * 64 + j * st,
            h = hn(a, b) - d,
            X = hn(a - 1, b) - hn(a + 1, b),
            Z = hn(a, b - 1) - hn(a, b + 1),
            l = 32767 / Math.sqrt(X * X + 64 + Z * Z)
          P[v * 3] = i * st * cell - 128
          P[v * 3 + 1] = h
          P[v * 3 + 2] = j * st * cell - 128
          N[v * 4] = X * l
          N[v * 4 + 1] = 8 * l
          N[v * 4 + 2] = Z * l
          v++
          if (h < lo) lo = h
          if (h > hi) hi = h
        }
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add(i, j, 0)
        for (const f of [(k) => [k, 0], (k) => [k, n], (k) => [0, k], (k) => [n, k]])
          for (let k = 0; k < n; k++) {
            add(...f(k), 6)
            add(...f(k + 1), 6)
          }
        out.push([P, N, lo, hi])
      }
  return { index, out }
}
// buildings: views of different type on the same interleaved bytes would each be uploaded whole (96 bytes a vertex, not 32)
function split(wb, chunks, H, nx, nz, cell, x0, z0) {
  const height = (x, z) => {
    let fx = (x - x0) / cell,
      fz = (z - z0) / cell
    fx = Math.min(Math.max(fx, 0), nx - 1.001)
    fz = Math.min(Math.max(fz, 0), nz - 1.001)
    const i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j,
      k = j * nx + i,
      h00 = H[k],
      h10 = H[k + 1],
      h01 = H[k + nx],
      h11 = H[k + nx + 1]
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b)
  }
  return chunks.map(([off, nv, ni]) => {
    if (!ni) return null
    const f = new Float32Array(wb, off, nv * 8),
      w4 = new Uint32Array(wb, off, nv * 8),
      P = new Float32Array(nv * 3),
      T = new Float32Array(nv * 2),
      N = new Uint32Array(nv),
      D = new Uint32Array(nv),
      C = new Uint32Array(nv),
      D8 = new Uint8Array(D.buffer),
      lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9]
    for (let v = 0, i = 0; v < nv; v++, i += 8) {
      for (let c = 0; c < 3; c++) {
        const q = f[i + c]
        P[v * 3 + c] = q
        if (q < lo[c]) lo[c] = q
        if (q > hi[c]) hi[c] = q
      }
      N[v] = w4[i + 3]
      T[v * 2] = f[i + 4]
      T[v * 2 + 1] = f[i + 5]
      D[v] = w4[i + 6]
      C[v] = w4[i + 7]
      if (D8[v * 4 + 2] === 21)
        D8[v * 4] = Math.max(0, Math.min(255, Math.round((f[i + 1] - height(f[i], f[i + 2])) * 10)))
    } // flat roofs carry their height above ground (0.1 m): the low ones are walked on and lit by the street lamps
    const shops = []
    for (let v = 0; v + 2 < nv; v++)
      if (
        D8[v * 4 + 2] < 8 &&
        C[v] >>> 31 &&
        T[v * 2 + 1] < 0.5 &&
        T[v * 2 + 1] === T[v * 2 + 3] &&
        T[v * 2 + 5] > 0.5
      ) {
        const o = v * 3,
          n = new Int8Array(N.buffer, v * 4, 3)
        shops.push([P[o], P[o + 2], P[o + 3], P[o + 5], n[0] / 127, n[2] / 127])
      } // foot lines of shop fronts light the pavement
    const c = lo.map((a, k) => (a + hi[k]) / 2)
    let r = 0
    for (let v = 0; v < nv; v++) {
      const a = P[v * 3] - c[0],
        b = P[v * 3 + 1] - c[1],
        d = P[v * 3 + 2] - c[2],
        q = a * a + b * b + d * d
      if (q > r) r = q
    }
    const I = new Uint32Array(wb, off + nv * 32, ni)
    return {
      P,
      T,
      N: N.buffer,
      D: D.buffer,
      C: C.buffer,
      I: nv < 65536 ? new Uint16Array(I) : I.slice(),
      c,
      r: Math.sqrt(r),
      shops
    }
  })
}
// Map of the streets and of the night light. Upper half, green: signed distance to the middle of the street (+-12 m), blue: half its width, alpha: tram bed;
// lower half: lamp light, rgb = square root of a quarter of the light, a = how high it reaches (24 m). m.coll: the floodlit houses, shops: [x, z, X, Z, nx, nz], Q: props.json or null, K: TOWN of lamps.js
function lamps(m, wires, shops, Q, K) {
  const { x0, z0 } = m
  const n = 1920 * 1536,
    d = new Uint8Array(n * 8),
    best = new Float32Array(n).fill(144),
    hw = new Float32Array(n),
    sg = new Int8Array(n).fill(1),
    tb = new Float32Array(n).fill(81),
    way = new Uint8Array(n)
  // f(pixel, squared distance in metres, side)
  const near = (P, R, f) => {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const g = Math.atan2(P[i + 3] - P[i + 1], P[i + 2] - P[i])
      const ax = (P[i] - x0) / 2,
        az = (P[i + 1] - z0) / 2,
        bx = (P[i + 2] - x0) / 2,
        bz = (P[i + 3] - z0) / 2,
        dx = bx - ax,
        dz = bz - az,
        l2 = dx * dx + dz * dz || 1e-6,
        r = R / 2,
        k0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)),
        k1 = Math.min(1919, Math.ceil(Math.max(ax, bx) + r)),
        j1 = Math.min(1535, Math.ceil(Math.max(az, bz) + r))
      for (let j = Math.max(0, Math.floor(Math.min(az, bz) - r)); j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const X = k + 0.5 - ax,
            Z = j + 0.5 - az
          let t = (X * dx + Z * dz) / l2
          t = t < 0 ? 0 : t > 1 ? 1 : t
          const u = X - dx * t,
            v = Z - dz * t
          f(j * 1920 + k, (u * u + v * v) * 4, dx * Z - dz * X > 0 ? 1 : -1, g)
        }
    }
  }
  for (const r of m.roads)
    if (!r.t) {
      const w = r.w / 2
      near(r.p, 12, (i, q, s, g) => {
        if (q < best[i]) {
          best[i] = q
          sg[i] = s
          hw[i] = w
          way[i] = 20 + (Math.round((((g + Math.PI * 2) % Math.PI) / Math.PI) * 87) % 87)
        }
      })
    }
  // where streets meet there is no direction
  {
    const E = new Map()
    for (const r of m.roads)
      if (!r.t)
        for (let i = 0, p = r.p, l = p.length; i < l; i += 2) {
          const k = Math.round(p[i] * 2) + ',' + Math.round(p[i + 1] * 2),
            e = E.get(k) || [p[i], p[i + 1], 0, 0]
          e[2] += i && i < l - 2 ? 2 : 1
          e[3] = Math.max(e[3], r.w / 2)
          E.set(k, e)
        }
    for (const [x, z, c, r] of E.values())
      if (c > 2) {
        const R = (r + 5) / 2,
          u = (x - x0) / 2 - 0.5,
          v = (z - z0) / 2 - 0.5
        for (let j = Math.max(0, Math.ceil(v - R)); j <= Math.min(1535, v + R); j++)
          for (let i = Math.max(0, Math.ceil(u - R)); i <= Math.min(1919, u + R); i++)
            if ((i - u) ** 2 + (j - v) ** 2 < R * R) way[j * 1920 + i] = 0
      }
  }
  for (const [w, ...p] of m.red || [])
    near(p, w + 4, (i, q) => {
      const v = Math.max(0, Math.min(255, (0.5 + (w - Math.sqrt(q)) / 8) * 255))
      if (v > d[i * 4]) d[i * 4] = v
    }) // red: streets paved with red-brown granite
  for (const r of m.tram)
    if (!r.t)
      near(r.p, 5, (i, q) => {
        if (q < tb[i]) tb[i] = q
      })
  for (let i = 0; i < n; i++) {
    if (!d[i * 4]) d[i * 4] = way[i]
    d[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(((Math.sqrt(best[i]) * sg[i]) / 24 + 0.5) * 255)))
    d[i * 4 + 2] = Math.min(255, Math.round((hw[i] / 16) * 255))
    d[i * 4 + 3] = Math.max(0, Math.round((1 - Math.sqrt(tb[i]) / 4.4) * 255))
  }
  const { roads, coll, lamps } = m,
    { KIND, FLOOD, SQUARE, LED, WHITE, SOD } = K,
    P = Q,
    w = 1920,
    h = 1536,
    buf = [best, hw, tb, new Float32Array(n)],
    [R, G, B, A] = buf,
    list = []
  for (const b of buf) b.fill(0)
  const h1 = (n) => {
      const s = Math.sin(n * 12.9898) * 43758.5453
      return s - Math.floor(s)
    },
    hit = (p, x, z) => {
      let c = false
      for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2)
        if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
      return c
    }
  const splat = (x, z, r, c, s, top) => {
    const cx = (x - x0) / 2 - 0.5,
      cz = (z - z0) / 2 - 0.5,
      q = Math.max(r / 2, 0.8),
      D = 4 * q,
      q2 = 1 / (q * q)
    for (let j = Math.max(0, Math.ceil(cz - D)); j <= Math.min(h - 1, cz + D); j++)
      for (let i = Math.max(0, Math.ceil(cx - D)); i <= Math.min(w - 1, cx + D); i++) {
        const e = ((i - cx) * (i - cx) + (j - cz) * (j - cz)) * q2
        if (e > 16) continue
        const u = 1 + e,
          f = 1 - e / 16,
          v = (s * f * f) / (u * Math.sqrt(u)),
          k = j * w + i
        R[k] += v * c[0]
        G[k] += v * c[1]
        B[k] += v * c[2]
        A[k] += v * c[1] * top
      }
  }
  // a street lamp throws its light along the street, not in a circle (as tile.work.js does it outside the centre)
  const road = (x, z, r, c, s, top, a) => {
    const S_ = Math.sin(a),
      C_ = Math.cos(a),
      cx = (x + S_ * 1.6 - x0) / 2 - 0.5,
      cz = (z + C_ * 1.6 - z0) / 2 - 0.5,
      ql = 2 / (r * 2.15),
      qc = 2 / (r * 1.1),
      D = 3.4 / ql
    s *= 0.9
    for (let j = Math.max(0, Math.ceil(cz - D)); j <= Math.min(h - 1, cz + D); j++)
      for (let i = Math.max(0, Math.ceil(cx - D)); i <= Math.min(w - 1, cx + D); i++) {
        const X = i - cx,
          Z = j - cz,
          u = (X * C_ - Z * S_) * ql,
          y = X * S_ + Z * C_,
          t = y * (y < 0 ? qc * 1.5 : qc),
          e = u * u + t * t
        if (e > 11.5) continue
        const f = 1 - e / 11.5,
          v = (s * f * f) / ((1 + e) * Math.sqrt(1 + e)),
          k = j * w + i
        R[k] += v * c[0]
        G[k] += v * c[1]
        B[k] += v * c[2]
        A[k] += v * c[1] * top
      }
  }
  const lamp = (x, z, a, kind) => {
    const [H, r, s, c, f] = KIND[kind],
      far = Math.abs(x) > 900 || Math.abs(z) > 720,
      sod = f && h1(Math.floor(x / 230) * 7.3 + Math.floor(z / 230) * 3.1 + 5) > (far ? 0.5 : 0.85)
    x += Math.sin(a) * f
    z += Math.cos(a) * f
    const col = sod ? SOD : c
    if (f) road(x, z, H * r, col, s, H - 2.2, a)
    else splat(x, z, H * r, col, s, H - 2.2)
    if (H > 3) list.push([x, z, H, col, s * H * H])
  }
  if (P) for (const k in KIND) for (const [x, z, a] of P[k] || []) lamp(x, z, a, k)
  else for (const [x, z, a] of lamps) lamp(x, z, a, 'lamp_street')
  // streets without a pole nearby have their lamps on wires across the street
  if (wires) {
    const near = new Set(),
      cl = (x, z) => Math.floor(x / 14) * 4096 + Math.floor(z / 14),
      mark = (x, z) => {
        for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) near.add(cl(x + u * 14, z + v * 14))
      }
    for (const [x, z] of list) mark(x, z)
    for (const r of roads) {
      if (r.t || !(r.w > 4)) continue
      let q = 13
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const dx = r.p[i + 2] - r.p[i],
          dz = r.p[i + 3] - r.p[i + 1],
          L = Math.hypot(dx, dz) || 1
        for (; q < L; q += 30) {
          const x = r.p[i] + (dx * q) / L,
            z = r.p[i + 1] + (dz * q) / L
          if (near.has(cl(x, z))) continue
          mark(x, z)
          lamp(x, z, 0, 'lamp_street')
        }
        q -= L
      }
    }
  }
  const glow = [],
    NEON = [
      [1, 0.05, 0.03],
      [0.12, 0.3, 1],
      [0.1, 1, 0.35],
      [1, 0.12, 0.45],
      [1, 0.45, 0.06]
    ]
  for (const [x, z, X, Z, nx, nz] of shops) {
    const L = Math.hypot(X - x, Z - z),
      n = Math.max(1, Math.round(L / 2.4))
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        k = h1(x + z * 1.7 + i)
      splat(x + (X - x) * t + nx * 1.6, z + (Z - z) * t + nz * 1.6, 2.4, k > 0.45 ? LED : WHITE, 0.13 + 0.17 * k, 0.5)
      if (i % 3 === 1 || n < 2)
        glow.push([
          x + (X - x) * t + nx * 0.25,
          z + (Z - z) * t + nz * 0.25,
          k > 0.66 ? 3.4 : 1.7,
          k > 0.66 ? NEON[((k * 977) | 0) % 5] : k > 0.4 ? [1, 0.74, 0.42] : WHITE,
          k > 0.66 ? 6 : 3.4
        ])
    }
  }
  for (const [x, z, c, s, top] of FLOOD) {
    const p = coll.filter((q) => hit(q, x, z)).sort((a, b) => b.length - a.length)[0]
    if (!p) continue
    let q = 2
    for (let i = 1; i < p.length; i += 2) {
      const j = i + 2 < p.length ? i + 2 : 1,
        dx = p[j] - p[i],
        dz = p[j + 1] - p[i + 1],
        L = Math.hypot(dx, dz) || 1
      let nx = -dz / L,
        nz = dx / L
      if (hit(p, (p[i] + p[j]) / 2 + nx * 0.5, (p[i + 1] + p[j + 1]) / 2 + nz * 0.5)) {
        nx = -nx
        nz = -nz
      }
      for (; q < L; q += 4) splat(p[i] + (dx * q) / L + nx * 2, p[i + 1] + (dz * q) / L + nz * 2, 2.6, c, s * 0.55, top)
      q -= L
    }
  }
  if (P) for (const [x, z] of SQUARE) splat(x, z, 6.5, LED, 0.62, 6)
  for (const [x, z, r, c, s, top] of m.extra || []) {
    splat(x, z, r, c, s, top)
    glow.push([x, z, Math.min(top, 3), c, 5 * s])
  }
  // light thrown back by streets and walls reaches the yards and corners between the pools: mean of 32 m cells, blurred
  const S = 16,
    mw = w / S,
    mh = h / S,
    M = [R, G, B].map((a) => {
      let b = new Float32Array(mw * mh)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) b[((j / S) | 0) * mw + ((i / S) | 0)] += a[j * w + i] / (S * S)
      for (let t = 0; t < 2; t++) {
        const c = new Float32Array(mw * mh)
        for (let j = 0; j < mh; j++)
          for (let i = 0; i < mw; i++) {
            let s = 0,
              q = 0
            for (let v = -1; v < 2; v++)
              for (let u = -1; u < 2; u++) {
                const I = i + u,
                  J = j + v
                if (I < 0 || J < 0 || I >= mw || J >= mh) continue
                const k = (u ? 1 : 2) * (v ? 1 : 2)
                s += b[J * mw + I] * k
                q += k
              }
            c[j * mw + i] = s / q
          }
        b = c
      }
      return b
    })
  for (let j = 0, k = 0; j < h; j++) {
    const v = Math.max(0, Math.min(mh - 1.001, (j + 0.5) / S - 0.5)),
      J = v | 0,
      b = v - J
    for (let i = 0; i < w; i++, k++) {
      const u = Math.max(0, Math.min(mw - 1.001, (i + 0.5) / S - 0.5)),
        I = u | 0,
        a = u - I,
        o = (k + w * h) * 4,
        q = J * mw + I,
        f = (c) => (c[q] * (1 - a) + c[q + 1] * a) * (1 - b) + (c[q + mw] * (1 - a) + c[q + mw + 1] * a) * b,
        e = (s, c) => Math.min(255, Math.round(Math.sqrt((s + f(c) * 0.24 + 0.003) / 4) * 255))
      d[o + 3] = Math.min(255, Math.round(((G[k] > 1e-4 ? (A[k] + 0.02 * 6) / (G[k] + 0.02) : 6) / 24) * 255))
      d[o] = e(R[k], M[0])
      d[o + 1] = e(G[k], M[1])
      d[o + 2] = e(B[k], M[2])
    }
  }
  return { d, list, glow, mean: M[1], m: mw, n: mh }
}
const fns = { ground, split, lamps }
if (typeof document === 'undefined')
  onmessage = (e) => {
    const { f, a } = e.data
    try {
      const r = fns[f](...a),
        t =
          f === 'lamps'
            ? [r.d.buffer]
            : f === 'ground'
              ? r.out.flatMap((o) => [o[0].buffer, o[1].buffer])
              : r.flatMap((o) => (o ? [o.P.buffer, o.T.buffer, o.N, o.D, o.C, o.I.buffer] : []))
      postMessage({ r }, t)
    } catch (x) {
      postMessage({ err: String(x) })
    }
  }
