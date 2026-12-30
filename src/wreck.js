import * as THREE from 'three'
import { U, patch, lampGLSL } from './shared.js'
import { QUAL } from './quality.js'
import { Pool, warm, slice } from './crowdgpu.js'
import { body, glass, material, EX } from './vehicles3d.js'
import { Loose } from './wreckloose.js'
import { Crackle } from './wrecksound.js'
import { TyreTracks } from './tyretracks.js'
import { haulage } from './motion.js'
// What a crash looks like. A car that was hit gets a body of its own: its nearest level of detail with finer triangles, bent
// once per blow on the processor, so cars without damage cost nothing. Debris, sparks, dust and steam fly on the graphics
// card: each piece is written once and its whole path, bounces included, follows from the time in the vertex shader.
const LOW = QUAL.low,
  SLOTS = LOW ? 5 : 10,
  SEEN = LOW ? 110 : 190,
  FINE = LOW ? 0.12 : 0.07,
  COARSE = LOW ? 0.2 : 0.13,
  MAXQ = 6
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)),
  R = Math.random,
  rr = (a, b) => a + (b - a) * R(),
  sq = (x) => x * x
const MASS = { van: 2200, truck: 3200, bus: 12000, suv_large: 2100, suv_mid: 1700, hatch: 1150, hatch_old: 950 },
  kg = (t) => (t?.haul ? haulage(t) : MASS[t?.name] || 1450)

// ---------------------------------------------------------------- how sheet metal gives way
// Zigzags instead of waves: folds in sheet metal are flat faces that meet in sharp lines.
let FC = 0
const zig = (a) => Math.abs(a - Math.floor(a) - 0.5) * 4 - 1,
  fold = (u, v, s) => {
    const a = zig(u + v * 0.31 + s),
      b = zig(v * 0.93 - u * 0.42 + s * 2.3)
    FC = Math.max(a < 0 ? -a : a, b < 0 ? -b : b)
    return (a + 0.75 * b + 0.55 * zig(u * 1.7 - v * 1.37 + s * 3.7)) * 0.435
  }
let X = 0,
  Y = 0,
  Z = 0,
  M = 0,
  C = 0,
  SC = 0,
  PT = 0 // the point being moved, how far it went, how near it is to a fold, how much it was rubbed, and its part: 1 front bumper, 2 rear bumper, 3 bonnet, 4 what is under the bonnet
// q: d = way in, h = across, s0 = where the body begins, D = depth, Lc = length that is crushed, Rh/Ry = half size of what hit it, E = soft rim
function push(q) {
  const s = X * q.dx + Z * q.dz - q.s0
  if (s > q.Lc) return
  const h = X * q.hx + Z * q.hz - q.h0,
    v = Y - q.y0,
    ah = (h < 0 ? -h : h) - q.Rh,
    av = (v < 0 ? -v : v) - q.Ry
  if (ah > q.E || av > q.Ev) return
  const w = (1 - sm(ah / q.E)) * (1 - sm(av / q.Ev)),
    t = s <= 0 ? 0 : s / q.Lc,
    f1 = fold(h * 1.9, v * 2.4, q.seed),
    c1 = q.end || q.thin ? 0 : 1 - Math.abs(v + h * 0.05 - 0.03) * 5,
    D = q.D * (1 + q.f * f1 + (c1 > 0 ? 0.24 * c1 : 0)),
    a = q.D / (q.Lc - q.D),
    g = t + a * t * (t - 1),
    m = w * (D + (q.Lc - D) * g - t * q.Lc)
  let ox = 0,
    oy = 0,
    cr = FC
  if (q.end) {
    // bonnet or boot: what no longer fits in its length rises in a sharp ridge with smaller folds before it, the wings bulge
    const r = 1 - Math.abs(2.1 * t - 1),
      c = X / q.hw,
      up = clamp((Y - 0.6) / 0.22, 0, 1),
      b =
        w *
        q.D *
        ((r > 0 ? r : 0) * (PT === 3 ? q.tent * 1.35 : PT === 4 ? 0.1 : q.tent * 0.6) +
          (PT === 4 ? 0 : 0.2) * (1 - t) * fold(s * 2.3, h * 1.3, q.seed + 0.4))
    if (up > 0.5) cr = Math.max(FC, r > 0.8 ? r : 0)
    oy = b * up - w * q.D * 0.13 * (1 - t) * (1 - up)
    ox = b * 0.75 * c * c * c * (c * c > 1.2 ? 1.2 : c * c) * (1 - up * 0.4)
  } else {
    const e = ah > 0 ? ah / q.E : 0,
      b = e > 0 ? (e < 0.5 ? e : 1 - e) * 0.22 * q.D : 0
    X -= q.dx * b
    Z -= q.dz * b
  } // the rim of a dent stands a little proud
  X += q.dx * m + ox
  Y += oy
  Z += q.dz * m
  if (Y < 0.13 && oy < 0) Y -= oy
  const k = m + (oy < 0 ? -oy : oy) + (ox < 0 ? -ox : ox)
  if (k > M) M = k
  cr = clamp((cr - 0.7) * 3.4, 0, 1) * Math.min(1, k * 9)
  if (cr > C) C = cr
  const u = s < q.D * 0.6 + 0.015 ? w * q.rub : 0
  if (u > SC) SC = u
}
// parts that came loose: the bumper hangs at the side that was hit, the bonnet springs open
function hang(w) {
  if (PT === 1 || PT === 2) {
    const b = PT === 1 ? w.bf : w.br
    if (b) {
      const u = clamp(0.5 + ((X * b.s) / w.hw) * 0.5, 0, 1),
        y = Y
      Y -= b.a * u
      if (Y < 0.07) Y = 0.07 + (Y - 0.07) * 0.1
      Z += (PT === 1 ? -1 : 1) * b.a * (0.25 + 0.55 * u) * (1 - 0.4 * y)
      X += b.s * b.a * 0.25 * u
    }
  } else if (PT === 3 && w.open) {
    const u = clamp((w.hinge - Z) / 1.1, 0, 1)
    Y += w.open * u * (1 - 0.35 * u)
  }
}
const move = (x, y, z, q, n, w) => {
  X = x
  Y = y
  Z = z
  for (let k = 0; k < n; k++) push(q[k])
  if (PT) hang(w)
}

// ---------------------------------------------------------------- a finer copy of a car, made once per type
// Long edges are halved. Whether an edge is split depends on its two ends alone, so no gaps open between neighbours.
function* refine(geo, L, parts) {
  const n0 = geo.attributes.position.count,
    I0 = geo.index.array,
    F0 = new Float32Array(n0 * 8)
  for (const [k, T, u, o] of [
    ['position', Float32Array, 3, 0],
    ['uv', Float32Array, 2, 3],
    ['normal', Int16Array, 3, 10],
    ['aK', Uint8Array, 4, 28]
  ]) {
    const a = geo.attributes[k],
      q = a.data,
      A = q ? q.array : a.array,
      st = q ? q.stride : a.itemSize,
      O = q ? a.offset : 0,
      D = new T(F0.buffer),
      w = 32 / T.BYTES_PER_ELEMENT
    for (let i = 0; i < n0; i++) for (let c = 0; c < u; c++) D[i * w + o + c] = A[i * st + O + c]
  } // whatever way vehicles3d.js keeps them
  yield
  let n = n0,
    cap = Math.ceil(n0 * 1.8),
    F,
    H,
    B
  const size = () => {
    const b = new ArrayBuffer(cap * 32),
      f = new Float32Array(b)
    f.set(F || F0)
    F = f
    H = new Int16Array(b)
    B = new Uint8Array(b)
  }
  size()
  let body = [],
    c = 0
  const wheel = []
  let part = new Uint8Array(cap)
  for (let i = 0; i < I0.length; i += 3) (B[I0[i] * 32 + 30] ? wheel : body).push(I0[i], I0[i + 1], I0[i + 2])
  const grow = (k) => {
      if (n + k < cap) return
      cap = Math.ceil(cap * 1.4) + k
      size()
      const p = new Uint8Array(cap)
      p.set(part)
      part = p
    },
    blend = (a, b, u) => {
      grow(1)
      const m = n++,
        p = a * 8,
        q = b * 8,
        o = m * 8,
        w = 1 - u
      for (let i = 0; i < 5; i++) F[o + i] = F[p + i] * w + F[q + i] * u
      const x = H[p * 2 + 10] * w + H[q * 2 + 10] * u,
        y = H[p * 2 + 11] * w + H[q * 2 + 11] * u,
        z = H[p * 2 + 12] * w + H[q * 2 + 12] * u,
        l = 32767 / (Math.hypot(x, y, z) || 1)
      H[o * 2 + 10] = x * l
      H[o * 2 + 11] = y * l
      H[o * 2 + 12] = z * l
      B[o * 4 + 28] = B[p * 4 + 28] * w + B[q * 4 + 28] * u
      B[o * 4 + 29] = B[p * 4 + 29]
      B[o * 4 + 30] = 0
      B[o * 4 + 31] = B[p * 4 + 31]
      part[m] = part[a]
      return m
    }
  if (parts) {
    // panels that can come loose are cut out along straight lines, their edges get corners of their own
    for (const f of parts.cuts) {
      const out = [],
        seen = new Map()
      for (let i = 0; i < body.length; i += 3) {
        let a = body[i],
          b = body[i + 1],
          d = body[i + 2]
        const da = f[0](F, a * 8),
          db = f[0](F, b * 8),
          dd = f[0](F, d * 8)
        if (da > 0 === db > 0 && db > 0 === dd > 0) {
          out.push(a, b, d)
          continue
        }
        const g = [da, db, dd],
          v = [a, b, d],
          o = g[0] > 0 === g[1] > 0 ? 2 : g[1] > 0 === g[2] > 0 ? 0 : 1,
          p = v[o],
          q = v[(o + 1) % 3],
          e = v[(o + 2) % 3],
          x = (s, t, ds, dt) => {
            const k = s < t ? s * 1048576 + t : t * 1048576 + s
            let m = seen.get(k)
            if (m === undefined) seen.set(k, (m = s < t ? blend(s, t, ds / (ds - dt)) : blend(t, s, dt / (dt - ds))))
            return m
          },
          at = f[1](F, p * 8),
          y = at || f[1](F, q * 8) ? x(p, q, g[o], g[(o + 1) % 3]) : -1,
          z = at || f[1](F, e * 8) ? x(p, e, g[o], g[(o + 2) % 3]) : -1
        if (y < 0 && z < 0) out.push(a, b, d)
        else if (z < 0) out.push(p, y, e, y, q, e)
        else if (y < 0) out.push(p, q, z, z, q, e)
        else out.push(p, y, z, y, q, e, y, e, z)
      }
      body = out
      yield
    }
    const own = new Int8Array(n * 2 + 4096).fill(-1),
      dup = new Map()
    for (let i = 0; i < body.length; i += 3) {
      const a = body[i] * 8,
        b = body[i + 1] * 8,
        d = body[i + 2] * 8,
        k = parts.of(
          (F[a] + F[b] + F[d]) / 3,
          (F[a + 1] + F[b + 1] + F[d + 1]) / 3,
          (F[a + 2] + F[b + 2] + F[d + 2]) / 3,
          (H[a * 2 + 11] + H[b * 2 + 11] + H[d * 2 + 11]) / 98301
        )
      for (let c = 0; c < 3; c++) {
        const v = body[i + c]
        if (own[v] < 0) {
          own[v] = k
          part[v] = k
        } else if (own[v] !== k) {
          const key = v * 8 + k
          let m = dup.get(key)
          if (m === undefined) {
            m = blend(v, v, 0)
            part[m] = k
            dup.set(key, m)
          }
          body[i + c] = m
        }
      }
    }
    const u = parts.under
    if (u) {
      const nx = 15,
        nz = 12,
        H1 = new Float32Array(nx * nz).fill(9)
      let low = 9
      for (let i = 0; i < body.length; i += 3)
        if (part[body[i]] === 3)
          for (let p = 0; p <= 8; p++)
            for (let q = 0; q <= 8 - p; q++) {
              const a = body[i] * 8,
                b = body[i + 1] * 8,
                d = body[i + 2] * 8,
                k = 8 - p - q,
                at = (o) => (F[a + o] * p + F[b + o] * q + F[d + o] * k) / 8,
                y = at(1),
                x = Math.round(((at(0) / u.hw + 1) / 2) * (nx - 1)),
                z = Math.round(((at(2) - u.z0) / (u.z1 - u.z0)) * (nz - 1))
              if (x < 0 || x >= nx || z < 0 || z >= nz) continue
              const c = z * nx + x
              if (y < H1[c]) H1[c] = y
              if (y < low) low = y
            }
      for (let i = 0; i < H1.length; i++) if (H1[i] > 8) H1[i] = low
      H1.set(H1.map((v, i) => Math.min(v, H1[i - 1] ?? 9, H1[i + 1] ?? 9, H1[i - nx] ?? 9, H1[i + nx] ?? 9))) // nowhere above the bonnet
      const w = 5
      grow(nx * (nz + w))
      for (let b = -w; b < nz; b++)
        for (let a = 0; a < nx; a++) {
          const i = n++,
            o = i * 8,
            y1 = Math.min(H1[Math.max(0, b) * nx + a], u.y1),
            l = ((a * 37 + ((b + w) >> 1) * 61) % 7) / 7,
            j = ((a >> 1) * 29 + ((b + w) >> 1) * 53) % 11
          F[o] = ((a / (nx - 1)) * 2 - 1) * u.hw * 0.93
          F[o + 1] = b < 0 ? y1 - 0.09 + (b * (y1 - 0.3)) / w : y1 - 0.075 - l * 0.09
          F[o + 2] = b < 0 ? u.z0 + 0.1 + (j / 11) * 0.05 : u.z0 + 0.1 + (b / (nz - 1)) * (u.z1 - u.z0 - 0.12)
          F[o + 3] = F[o + 4] = 0
          H[o * 2 + 10] = ((j % 3) - 1) * 9000
          H[o * 2 + 11] = b < 0 ? 8000 : 28000
          H[o * 2 + 12] = b < 0 ? -29000 : -6000
          B[o * 4 + 28] = [18, 30, 14, 60, 22, 40, 80, 16, 26, 50, 20][j]
          B[o * 4 + 29] = 1
          B[o * 4 + 30] = 0
          B[o * 4 + 31] = 0
          part[i] = 4
          if (a && b > -w) body.push(i, i - nx, i - 1, i - 1, i - nx, i - nx - 1)
        }
    } // dark lumps where the engine is
    yield
  }
  const long = (a, b) => {
    a *= 8
    b *= 8
    const x = F[a] - F[b],
      y = F[a + 1] - F[b + 1],
      z = F[a + 2] - F[b + 2],
      mz = Math.abs(F[a + 2] + F[b + 2]) / 2,
      k = (mz > L / 2 - 1.15 ? FINE : COARSE) * (L > 9 ? 2.6 : L > 5.2 ? 1.5 : 1)
    return x * x + y * y + z * z > k * k * 2.2
  }
  for (let pass = 0; pass < 6; pass++) {
    const mids = new Map(),
      out = [],
      mid = (a, b) => {
        const k = a < b ? a * 1048576 + b : b * 1048576 + a
        let m = mids.get(k)
        if (m !== undefined) return m
        grow(1)
        m = n++
        part[m] = part[a]
        mids.set(k, m)
        const p = a * 8,
          q = b * 8,
          o = m * 8
        for (let i = 0; i < 5; i++) F[o + i] = (F[p + i] + F[q + i]) / 2
        let x = H[p * 2 + 10] + H[q * 2 + 10],
          y = H[p * 2 + 11] + H[q * 2 + 11],
          z = H[p * 2 + 12] + H[q * 2 + 12]
        const l = 32767 / (Math.hypot(x, y, z) || 1)
        H[o * 2 + 10] = x * l
        H[o * 2 + 11] = y * l
        H[o * 2 + 12] = z * l
        B[o * 4 + 28] = (B[p * 4 + 28] + B[q * 4 + 28]) >> 1
        B[o * 4 + 29] = B[p * 4 + 29]
        B[o * 4 + 30] = 0
        B[o * 4 + 31] = B[p * 4 + 31]
        return m
      }
    for (let i = 0; i < body.length; i += 3) {
      let a = body[i],
        b = body[i + 1],
        d = body[i + 2],
        e = long(a, b),
        f = long(b, d),
        g = long(d, a)
      const k = e + f + g
      if (!k) out.push(a, b, d)
      else if (k === 3) {
        const x = mid(a, b),
          y = mid(b, d),
          z = mid(d, a)
        out.push(a, x, z, x, b, y, z, y, d, x, y, z)
      } else {
        while (k === 1 ? !e : g) {
          const t = a,
            u = e
          a = b
          b = d
          d = t
          e = f
          f = g
          g = u
        }
        const x = mid(a, b)
        if (k === 1) out.push(a, x, d, x, b, d)
        else {
          const y = mid(b, d)
          out.push(x, b, y, a, x, y, a, y, d)
        }
      }
      if (!(++c & 1023)) yield
    }
    const same = out.length === body.length
    body = out
    if (same) break
  }
  yield
  const I = n > 65535 ? new Uint32Array(body.length + wheel.length) : new Uint16Array(body.length + wheel.length)
  I.set(body)
  I.set(wheel, body.length)
  const P = new Float32Array(n * 3),
    N = new Int16Array(n * 4),
    uv = new Float32Array(n * 2),
    K = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const o = i * 8
    P[i * 3] = F[o]
    P[i * 3 + 1] = F[o + 1]
    P[i * 3 + 2] = F[o + 2]
    uv[i * 2] = F[o + 3]
    uv[i * 2 + 1] = F[o + 4]
    for (let k = 0; k < 3; k++) N[i * 4 + k] = H[o * 2 + 10 + k]
    for (let k = 0; k < 4; k++) K[i * 4 + k] = B[o * 4 + 28 + k]
    if (!(i & 8191)) yield
  }
  return {
    n,
    P,
    N,
    K,
    I,
    part: part.slice(0, n),
    nb: body.length,
    ix: new THREE.BufferAttribute(I, 1),
    uv: new THREE.BufferAttribute(uv, 2),
    aK: new THREE.BufferAttribute(K, 4)
  } // the last three are shared by all cars of the type
}
// loose shells of a mesh: window panes, mirrors. Returns a number for each corner and a list of shells
function* shells(g) {
  const w = new Map(),
    id = new Int32Array(g.n),
    up = []
  for (let i = 0; i < g.n; i++) {
    const o = i * 3,
      k =
        ((Math.round(g.P[o] * 500) + 3000) * 6000 + Math.round(g.P[o + 1] * 500)) * 9000 +
        Math.round(g.P[o + 2] * 500) +
        4500
    let j = w.get(k)
    if (j === undefined) {
      j = up.length
      up.push(j)
      w.set(k, j)
    }
    id[i] = j
    if (!(i & 2047)) yield
  }
  const root = (k) => {
    while (up[k] !== k) k = up[k] = up[up[k]]
    return k
  }
  for (let i = 0; i < g.nb; i += 3) {
    const a = root(id[g.I[i]]),
      b = root(id[g.I[i + 1]]),
      c = root(id[g.I[i + 2]])
    up[b] = a
    up[root(c)] = a
    if (!(i & 8191)) yield
  }
  const S = new Map()
  for (let i = 0; i < g.n; i++) {
    if (g.K[i * 4 + 2]) {
      id[i] = -1
      continue
    }
    const r = root(id[i])
    let s = S.get(r)
    if (!s) S.set(r, (s = { i: S.size, n: 0, lo: [9, 9, 9], hi: [-9, -9, -9], nx: 0, ny: 0, nz: 0 }))
    id[i] = s.i
    s.n++
    const o = i * 3
    for (let k = 0; k < 3; k++) {
      const v = g.P[o + k]
      if (v < s.lo[k]) s.lo[k] = v
      if (v > s.hi[k]) s.hi[k] = v
    }
    s.nx += g.N[i * 4]
    s.ny += g.N[i * 4 + 1]
    s.nz += g.N[i * 4 + 2]
  }
  const list = [...S.values()]
  for (const s of list) {
    s.c = s.lo.map((v, k) => (v + s.hi[k]) / 2)
    s.s = s.lo.map((v, k) => s.hi[k] - v)
    const l = Math.hypot(s.nx, s.ny, s.nz) || 1
    s.nx /= l
    s.ny /= l
    s.nz /= l
  }
  return { id, list }
}
function panels(t, panes) {
  if (t.bus || t.name === 'truck') return null
  const L2 = t.L / 2,
    lo = (z) =>
      Math.min(
        z < 0 && !panes.some((p) => p.k === 5 && p.c[2] < 0) ? 0.53 : 0.75,
        ...panes.filter((p) => p.k === 5 && p.c[2] * z > 0).map((p) => p.lo[1])
      ),
    yf = clamp(lo(-1) - 0.03, 0.46, 0.7),
    yr = clamp(lo(1) - 0.05, 0.45, 0.62),
    zf = -L2 + 0.5,
    zr = L2 - 0.5,
    w = panes.find((p) => p.k === 1),
    hinge = w ? w.lo[2] - 0.02 : 0,
    bon = t.name !== 'van' && hinge > -L2 + 0.7,
    xb = t.W / 2 - 0.2,
    zb = -L2 + 0.3,
    y0 = yf + 0.12
  const top = (F, i) => F[i + 1] > y0 - 0.1 && F[i + 2] < hinge + 0.15,
    cuts = [
      [(F, i) => F[i + 1] - yf, (F, i) => F[i + 2] < zf + 0.1],
      [(F, i) => F[i + 2] - zf, (F, i) => F[i + 1] < yf + 0.02 && F[i + 2] < zf + 0.6],
      [(F, i) => F[i + 1] - yr, (F, i) => F[i + 2] > zr - 0.1],
      [(F, i) => F[i + 2] - zr, (F, i) => F[i + 1] < yr + 0.02 && F[i + 2] > zr - 0.6]
    ]
  if (bon)
    cuts.push(
      [(F, i) => F[i] - xb, top],
      [(F, i) => F[i] + xb, top],
      [(F, i) => F[i + 2] - zb, top],
      [(F, i) => F[i + 2] - hinge, top]
    ) // where, and near what
  return {
    cuts,
    hinge,
    under: bon ? { hw: xb, z0: zb, z1: hinge, y1: 1.1 } : null,
    of: (x, y, z, ny) =>
      y < yf && z < zf
        ? 1
        : y < yr && z > zr
          ? 2
          : bon && z > zb && z < hinge && x < xb && x > -xb && y > y0 && ny > 0.45
            ? 3
            : 0
  }
}
function* prepare(t) {
  const g = t.G ? yield* refine(t.G.geo, t.L) : null
  let small = null,
    panes = null
  if (g) {
    const b = yield* shells(g)
    g.id = b.id
    panes = b.list
    let big = 0
    for (const p of panes) {
      const [x, y, z] = p.c,
        [a, h, l] = p.s,
        mid = Math.abs(x) < 0.25
      p.k =
        y < 1.12 && a < 0.6 && Math.abs(z) > t.L / 2 - 0.85 && p.n > 12
          ? 5
          : y < 1 || h < 0.18
            ? 0
            : mid && a > 0.75
              ? z < 0
                ? 1
                : 4
              : !mid && a < 0.27 && l > 0.35
                ? x < 0
                  ? 2
                  : 3
                : 0
      if (p.k === 1) big = Math.max(big, a * h)
      p.nx = p.k === 2 ? -1 : p.k === 3 ? 1 : 0
      p.nz = p.k === 1 ? -1 : p.k === 4 ? 1 : p.k === 5 ? Math.sign(z) : 0
    }
    for (const p of panes) if (p.k === 1 && p.s[0] * p.s[1] < big) p.k = 0
  } // 1 windscreen, 2 left, 3 right, 4 rear, 5 cover of a lamp
  const pn = panels(t, panes || []),
    s = yield* refine(t.P[0].geo, t.L, pn)
  const a = yield* shells(s)
  small = new Uint8Array(a.list.length)
  a.list.forEach((q) => {
    const x = Math.abs(q.c[0])
    if (
      !t.bus &&
      x > t.W / 2 - 0.2 &&
      q.c[1] > 0.75 &&
      q.c[1] < 1.6 &&
      q.s[0] < 0.42 &&
      q.s[1] < 0.42 &&
      q.s[2] < 0.5 &&
      q.c[2] < -0.2 &&
      x + q.s[0] / 2 > t.W / 2 - 0.02
    )
      small[q.i] = q.c[0] < 0 ? 1 : 2
  })
  s.id = a.id
  s.small = small // mirrors
  return { s, g, panes, t, hinge: pn?.hinge || 0 }
}

// ---------------------------------------------------------------- shaders of a damaged car
const CUT = ' float dirt=smoothstep('
const bent = (def) => {
  const d = body(def.uniforms)
  d.uniforms = def.uniforms
  d.vd += ' attribute vec4 aX; varying vec4 vX;'
  d.vb += ' vX=aX; if(wi>0){ transformed+=(aX.xyz*255.-128.)*.002; vX=vec4(0.); }'
  d.fd += ' varying vec4 vX;'
  d.fm = d.fm.replace(
    CUT,
    ` { vec3 oN=abs(cross(dFdx(vO),dFdy(vO))),sx=dFdx(vW),sy=dFdy(vW); vec2 q=oN.x>max(oN.y,oN.z)?vO.zy:oN.y>oN.z?vO.zx:vO.xy,q2=mat2(.8,.6,-.6,.8)*q,qx=dFdx(q),qy=dFdy(q); vec4 a1=texture2D(tW,q2*.9+.13); float ds=vX.x,sc=vX.y,ln=texture2D(tW,vec2(q.x*.21+q.y*.05,q.y*4.7)+.41).b,hg=ln*.0012*sc+a1.a*.004*ds*ds,hx=dFdx(hg),hy=dFdy(hg); // slopes are taken before the branch: inside it the pixels next to its edge have none
   if(ds+sc+vX.w>.004){ bool pt=k<.5||(k>1.5&&k<3.5); mat2 m2=mat2(3.44,2.58,-2.58,3.44); vec4 a3=textureGrad(tW,q2*4.3+.7,m2*qx,m2*qy); float l2=textureGrad(tW,vec2(q.x*.33-q.y*.04,q.y*1.9)+.17,vec2(qx.x*.33,qx.y*1.9),vec2(qy.x*.33,qy.y*1.9)).a,st=ln*.72+l2*.25,cr=vX.w+(a3.b-.48)*1.5;
   { vec3 fn=normalize(cross(sx,sy)); fn*=sign(dot(fn,N)); N=normalize(mix(N,fn,.55*ds*ds)); vec3 r1=cross(sy,N),r2=cross(N,sx); float dt=dot(sx,r1); vec3 gd=sign(dt)*(hx*r1+hy*r2); if(abs(dt)>1e-12) N=normalize(abs(dt)*N-gd); }
   float ch=smoothstep(.93,1.03,cr)*ds,s1=max(smoothstep(.74-sc*.34,.80-sc*.34,st),ch),s2=max(smoothstep(.80-sc*.32,.87-sc*.32,ln*.8+l2*.2),smoothstep(1.03,1.12,cr)*ds); s1*=step(.03,sc+ds);
   if(pt){ col=mix(col,mix(vec3(.40,.40,.39),col*.6+.14,.45),s1*.9); gC*=1.-max(s1*.85,.08*ds); gM*=1.-s1; gR=mix(gR,.5,max(s1,.06*ds)); col=mix(col,vec3(.62,.61,.59),s2*.85); gM=mix(gM,.95,s2); gR=mix(gR,.3+.3*a3.b,s2); }
   else if(k<1.5){ float s3=smoothstep(.74-sc*.34,.80-sc*.34,st); col=mix(col,vec3(.12),s3*.7); gR=mix(gR,.8,max(s3,ds*.5)); }
   col=mix(col,vec3(.30,.285,.26),clamp(sc*.16+ds*.03,0.,.2)*smoothstep(.4,.85,a1.b)); // dust of stone and plaster
   em*=1.-vX.z; if(k>.5&&k<1.5&&vX.z>.3){ col=mix(col,vec3(.5,.53,.54)*(.4+a3.a),.5*vX.z*step(.12,dot(col,vec3(.33)))); gR=mix(gR,.6,vX.z); } ao*=1.-.22*ds*(.4+.6*a1.a); } }
${CUT}`
  )
  return d
}
const cracked = {
  ...glass,
  vd: glass.vd + ' attribute vec4 aX; varying vec4 vX;',
  vb: glass.vb + ' vX=aX;',
  fd: glass.fd + ' varying vec4 vX;',
  fm:
    glass.fm +
    `
 if(vX.z>.01){ vec2 p=vX.xy; float r=length(p)+1e-4,px=length(fwidth(p))*.75,n=13.+floor(vX.w*9.),a=atan(p.y,p.x)*.15915494+.5,j=texture2D(tW,p*.6+vX.w).a-.5,k1=a*n+j*(.5+r*1.6),id=floor(k1),h=h1(mod(id,n)+vX.w*17.),R=vX.z;
  float wd=max(.0011,px),cv=min(1.,.0016/px),f=fract(k1),d1=min(f,1.-f)*r*6.2831853/n,ra=smoothstep(wd*1.6,wd*.4,d1)*smoothstep(R*(.55+.7*h),R*(.3+.5*h),r);
  float r2=r*(1.+.3*(h-.5))+j*.03,k2=pow(r2,.62)*13.,g=fract(k2),d2=min(g,1.-g)/(8.06*pow(r2,-.38)),ri=smoothstep(wd*1.6,wd*.4,d2)*step(h1(floor(k2)*7.+id),.5)*smoothstep(R*.62,R*.2,r);
  float ck=max(ra,ri)*mix(cv,1.,smoothstep(.12,.0,r))+smoothstep(R*.16,.0,r)*(.45+.5*texture2D(tW,p*9.).a)+.10*smoothstep(R*.8,0.,r); ck=clamp(ck,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.68,.68),ck); gR=mix(gR,.45,ck); gF=mix(gF,.05,ck); gS=max(gS,ck*.92); }`
}

// ---------------------------------------------------------------- one damaged car
class Body {
  constructor(wk, d, base) {
    Object.assign(this, {
      wk,
      d,
      base,
      q: [],
      lit: 1,
      dirty: true,
      t: -9,
      steam: 0,
      age: wk.T,
      lost: 0,
      gone: 0,
      was: null
    })
    const s = base.s,
      g = base.g
    this.scr = new Uint8Array(s.n)
    const make = (b, X, k) => {
      const q = new THREE.BufferGeometry()
      q.P = b.P.slice()
      q.N = b.N.slice()
      q.setAttribute('position', new THREE.BufferAttribute(q.P, 3))
      q.setAttribute('uv', b.uv)
      q.setAttribute('normal', new THREE.BufferAttribute(q.N, 4, true))
      q.setAttribute('aK', b.aK)
      q.setAttribute('aX', new THREE.BufferAttribute(X, 4, k))
      q.setIndex(b.ix)
      return q
    }
    this.aX = new Uint8Array(s.n * 4)
    for (let i = 0; i < s.n; i++) if (s.K[i * 4 + 2]) this.aX[i * 4] = this.aX[i * 4 + 1] = this.aX[i * 4 + 2] = 128
    this.sg = make(s, this.aX, true)
    this.P = new Pool(wk.group, this.sg, wk.matOf(base.t), 1, EX, { cast: true })
    if (g) {
      this.gX = new Float32Array(g.n * 4)
      this.gg = make(g, this.gX, false)
      this.G = new Pool(wk.group, this.gg, wk.gmat, 1, EX, { recv: false, order: 3, opaqueAO: true })
    }
  }
  show(d, dist, vis, cast) {
    if (dist > SEEN || !this.ok || !(this.go ||= this.wk.drawn(this))) return false
    if (vis) {
      this.P.vis.push(d)
      this.G?.vis.push(d)
    } else if (cast) this.P.shd.push(d)
    return true
  }
  // Bends the body anew from its first shape: every blow in turn, then the shading from how the space around each corner was bent.
  // Works a little in each frame; the picture changes when all is done.
  *bend() {
    this.dirty = false
    this.t = this.wk.T
    const { s, g, t } = this.base,
      q = this.q.map((p) => ({ ...p })),
      n = q.length,
      E = 0.012,
      A = this.aX,
      wd = [0, 0, 0, 0],
      done = new Map()
    let f = null,
      b = null
    this.open = 0
    for (const p of q)
      if (p.end < 0 && p.kmh > (f?.kmh || 16)) f = p
      else if (p.end > 0 && p.kmh > (b?.kmh || 18)) b = p
    const loose = (p) => p && { s: p.cx < 0 ? -1 : 1, a: clamp((p.kmh - 9) * 0.0055, 0.03, 0.24) }
    this.bf = loose(f)
    this.br = loose(b)
    this.hw = t.W / 2
    this.hinge = this.base.hinge
    if (f) this.open = clamp((f.kmh - 10) * 0.0044, 0, 0.2)
    const me = this,
      wh = this.wk.wh,
      run = function* (b, o, glassy) {
        const F0 = b.P,
          H0 = b.N,
          F = o.P,
          H = o.N,
          B = b.K,
          U = b.part
        for (let i = 0; i < b.n; i++) {
          if (!(i & 511)) yield
          const p = i * 3,
            x = F0[p],
            y = F0[p + 1],
            z = F0[p + 2],
            w = B[i * 4 + 2]
          if (w) {
            let m = done.get(w)
            if (!m) {
              const c = wh[w - 1]
              PT = 0
              M = 0
              move(c.x, c.y, c.z, q, n, me)
              m = [
                clamp((X - c.x) * 0.7, -0.16, 0.16) / 0.002 + 128,
                128,
                clamp((Z - c.z) * 0.7, -0.22, 0.22) / 0.002 + 128
              ]
              done.set(w, m)
            }
            A[i * 4] = m[0]
            A[i * 4 + 1] = m[1]
            A[i * 4 + 2] = m[2]
            continue
          }
          PT = glassy ? 0 : U[i]
          M = C = SC = 0
          move(x, y, z, q, n, me)
          const m = M,
            X0 = X,
            Y0 = Y,
            Z0 = Z
          F[p] = X
          F[p + 1] = Y
          F[p + 2] = Z
          const h = i * 4
          if (!glassy) {
            A[h] = Math.min(255, m * 1700)
            A[h + 1] = Math.max(me.scr[i], SC * 255)
            A[h + 2] = m > 0.045 ? Math.min(255, (m - 0.045) * 6000) : 0
            A[h + 3] = C * 255
          }
          if (m < 0.0015 && !(PT === 1 && me.bf) && !(PT === 2 && me.br) && !(PT === 3 && me.open)) {
            H[h] = H0[h]
            H[h + 1] = H0[h + 1]
            H[h + 2] = H0[h + 2]
            continue
          }
          move(x + E, y, z, q, n, me)
          const ax = X - X0,
            ay = Y - Y0,
            az = Z - Z0
          move(x, y + E, z, q, n, me)
          const bx = X - X0,
            by = Y - Y0,
            bz = Z - Z0
          move(x, y, z + E, q, n, me)
          const cx = X - X0,
            cy = Y - Y0,
            cz = Z - Z0
          const u = H0[h],
            v = H0[h + 1],
            r = H0[h + 2],
            N0 = (by * cz - bz * cy) * u + (cy * az - cz * ay) * v + (ay * bz - az * by) * r,
            N1 = (bz * cx - bx * cz) * u + (cz * ax - cx * az) * v + (az * bx - ax * bz) * r,
            N2 = (bx * cy - by * cx) * u + (cx * ay - cy * ax) * v + (ax * by - ay * bx) * r,
            l = 32767 / (Math.sqrt(N0 * N0 + N1 * N1 + N2 * N2) || 1)
          H[h] = N0 * l
          H[h + 1] = N1 * l
          H[h + 2] = N2 * l
        }
      }
    yield* run(s, this.sg, false)
    if (g) yield* run(g, this.gg, true)
    for (const o of [this.sg, this.gg])
      if (o) for (const k of ['position', 'normal', 'aX']) o.attributes[k].needsUpdate = true
    this.ok = true // until now the whole car was drawn
    // lamps that were pushed in are dark; mirrors and panes that got too much are gone
    const at = (x, y, z) => {
        PT = 0
        M = 0
        move(x, y, z, q, n, this)
        return M
      },
      L2 = t.L / 2,
      fx = t.W / 2 - 0.27
    this.lit = ((at(-fx, 0.68, -L2 + 0.3) < 0.07) + (at(fx, 0.68, -L2 + 0.3) < 0.07)) / 2
    this.panes(at)
  }
  panes(at) {
    const { s, g, t, panes } = this.base,
      wk = this.wk
    let lost = this.lost,
      gone = this.gone
    for (let e = 1; e < 3; e++)
      if (!(lost & e))
        for (const p of this.q)
          if (
            !p.end &&
            p.kmh > 14 &&
            (e === 1 ? p.dx > 0.5 : p.dx < -0.5) &&
            Math.abs(p.cz + 0.55) < p.Rh + 0.35 &&
            p.y0 + p.Ry > 0.8
          )
            lost |= e
    if (g)
      panes.forEach((p, k) => {
        if (p.k < 2 || k > 30) return
        const c = p.c,
          b = 1 << k
        if (gone & b) return
        const m = at(c[0], p.k === 5 ? c[1] : p.lo[1] + 0.03, c[2])
        for (const q of this.q)
          if (
            p.k === 5
              ? m > 0.085
              : (p.k < 4 &&
                  !q.end &&
                  (p.k === 2 ? q.dx > 0.5 : q.dx < -0.5) &&
                  q.kmh > 26 &&
                  Math.abs(q.cz - c[2]) < q.Rh + p.s[2] * 0.35) ||
                (p.k === 4 && q.end > 0 && q.kmh > 34) ||
                (q.kmh > 72 && Math.hypot(q.cx - c[0], q.cz - c[2]) < 1.9) ||
                m > 0.16
          ) {
            gone |= b
            wk.pane(this, p)
            break
          }
      })
    const cut = (p, b, drop) => {
      const I = b.I.slice(),
        old = p.geo.index
      for (let i = 0; i < b.nb; i += 3) if (drop(b.id[I[i]])) I[i + 1] = I[i + 2] = I[i]
      if (old === b.ix) p.geo.setIndex(new THREE.BufferAttribute(I, 1))
      else {
        old.array = I
        old.needsUpdate = true
      }
    }
    if (lost !== this.lost) {
      cut(this.P, s, (k) => s.small[k] & lost)
      this.lost = lost
      wk.mirror(this)
    }
    if (gone !== this.gone) {
      cut(this.G, g, (k) => k < 31 && (gone >> k) & 1)
      this.gone = gone
    }
    // the windscreen is laminated: it stays in place with a web of cracks
    if (g)
      for (const p of panes)
        if (p.k === 1) {
          let best = null
          for (const q of this.q)
            if ((q.end < 0 && q.kmh > 30) || (q.kmh > 40 && q.cz < 0.4)) if (!best || q.kmh > best.kmh) best = q
          if (!best || this.web === best.kmh) continue
          const fresh = !this.web
          this.web = best.kmh
          const cx = clamp(best.cx * 0.75, p.lo[0] + 0.25, p.hi[0] - 0.25),
            low = best.kmh < 60 ? 0.3 : 0.45,
            cy = p.lo[1] + p.s[1] * low,
            l = Math.hypot(p.s[1], p.s[2]),
            ty = p.s[1] / l,
            tz = p.s[2] / l,
            cz = p.c[2] + ((cy - p.c[1]) * tz) / ty,
            str = clamp((best.kmh - 22) / 42, 0.3, 1.5)
          for (let i = 0; i < g.n; i++)
            if (g.id[i] === p.i) {
              const o = i * 3
              this.gX[i * 4] = g.P[o] - cx
              this.gX[i * 4 + 1] = (g.P[o + 1] - cy) * ty + (g.P[o + 2] - cz) * tz
              this.gX[i * 4 + 2] = str
              this.gX[i * 4 + 3] = best.seed % 1
            }
          if (fresh) wk.crack(this, cx, cy, cz)
        }
  }
  // scratches along the way of a scrape
  scratch(x, y, z, amount, r = 0.1) {
    const F = this.sg.P,
      S = this.scr,
      n = this.base.s.n,
      B = this.base.s.K,
      A = this.aX,
      r2 = r * r
    let k = 0
    for (let i = 0; i < n; i++) {
      const o = i * 3,
        dy = F[o + 1] - y
      if (dy > 0.16 || dy < -0.16) continue
      const dx = F[o] - x,
        dz = F[o + 2] - z,
        d = (dx * dx + dz * dz) * 0.45 + dy * dy
      if (d > r2 || B[i * 4 + 2]) continue
      const v = S[i] + (255 - S[i]) * amount * (1 - d / r2)
      if (v > S[i]) {
        S[i] = v
        A[i * 4 + 1] = v
        k++
      }
    }
    if (k) this.sg.attributes.aX.needsUpdate = true
    return k
  }
  flush() {
    this.P.flush()
    this.G?.flush()
  }
  free() {
    for (const [p, b] of [
      [this.P, this.base.s],
      [this.G, this.base.g]
    ])
      if (p) {
        if (p.geo.index === b.ix) p.geo.index = null
        p.m.removeFromParent()
        // Pool shares one interleaved buffer for matrix and attributes. Its
        // matrix view has no dispose() of its own. Release the mesh bindings
        // and let the geometry below release the shared buffer.
        if (p.m.instanceMatrix.dispose) p.m.dispose()
        else p.m.dispatchEvent({ type: 'dispose' })
        p.geo.deleteAttribute('uv')
        p.geo.deleteAttribute('aK')
        p.geo.dispose()
      }
  }
}

// ---------------------------------------------------------------- pieces in the air and marks on the ground
// A ring of instances with four vec4 each; one that is written stays as it is until its place is needed again.
class Ring {
  constructor(scene, geo, mat, cap, order) {
    this.cap = cap
    this.at = 0
    this.n = 0
    this.end = -1
    this.from = -1
    this.cnt = 0
    const g = (this.g = new THREE.InstancedBufferGeometry())
    g.index = geo.index
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k])
    this.A = ['iA', 'iB', 'iD', 'iE'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)
      a.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute(k, a)
      return a.array
    })
    this.at4 = ['iA', 'iB', 'iD', 'iE'].map((k) => g.attributes[k])
    g.instanceCount = 0
    const m = (this.m = new THREE.Mesh(g, mat))
    m.frustumCulled = false
    m.visible = false
    m.matrixAutoUpdate = false
    m.renderOrder = order
    m.userData.treatAsOpaque = mat.transparent
    scene.add(m)
  }
  add(a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3, d0, d1, d2, d3, end) {
    const i = this.at * 4,
      [A, B, C, D] = this.A
    A[i] = a0
    A[i + 1] = a1
    A[i + 2] = a2
    A[i + 3] = a3
    B[i] = b0
    B[i + 1] = b1
    B[i + 2] = b2
    B[i + 3] = b3
    C[i] = c0
    C[i + 1] = c1
    C[i + 2] = c2
    C[i + 3] = c3
    D[i] = d0
    D[i + 1] = d1
    D[i + 2] = d2
    D[i + 3] = d3
    if (this.from < 0) this.from = this.at
    this.cnt++
    this.at = (this.at + 1) % this.cap
    this.n = Math.min(this.cap, this.n + 1)
    if (end > this.end) this.end = end
  }
  flush(T) {
    const m = this.m
    if (this.cnt) {
      this.g.instanceCount = this.n
      const all = this.cnt >= this.cap || this.from + this.cnt > this.cap
      for (const a of this.at4) {
        if (!all) a.addUpdateRange(this.from * 4, this.cnt * 4)
        else a.clearUpdateRanges()
        a.needsUpdate = true
      }
      this.from = -1
      this.cnt = 0
    }
    const on = T < this.end
    if (m.visible !== on) {
      m.visible = on
      if (!on) {
        this.n = this.at = 0
        this.g.instanceCount = 0
      }
    }
  }
}
const uT = { value: 0 },
  uAir = { value: new THREE.Vector3(1, 1, 1) }
// shards: iA place and start, iB speed and end, iD colour and size, iE ground height, its slope, seed + kind (0 glass, 1 plastic, 2 paint, 3 paper, 4 wood or stone)
const shardMat = () => {
  const m = patch(
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
    {
      uniforms: { uT },
      vd: 'attribute vec4 iA,iB,iD,iE; uniform float uT; flat varying vec4 vS; flat varying float vK; vec3 sP; mat3 sR; float sH1(float n){ return fract(sin(n*12.9898)*43758.5453); }',
      vn: `{ float t=uT-iA.w,sd=fract(iE.w),kd=floor(iE.w),e=kd<.5?.32:kd>2.5&&kd<3.5?.08:.3,gr=kd>2.5&&kd<3.5?4.2:9.81,h0=max(iA.y-iE.x,.01),vy=iB.y,vg=sqrt(vy*vy+2.*gr*h0),T1=(vy+vg)/gr,h,Tr=T1; vK=kd;
   if(t<T1) h=h0+vy*t-.5*gr*t*t; else { float u=t-T1,vn=vg*e; h=0.; for(int i=0;i<3;i++){ float w=2.*vn/gr; if(u<w){ h=vn*u-.5*gr*u*u; u=-1.; } if(u<0.) break; u-=w; vn*=e; } Tr+=2.*vg*(e+e*e)/gr; }
   float kf=kd<.5?3.2:4.5,ft=min(t,T1)+(1.-exp(-kf*max(t-T1,0.)))/kf; vec2 q=iB.xz*ft; sP=vec3(iA.x+q.x,iE.x+iE.y*q.x+iE.z*q.y+h+.004,iA.z+q.y);
   vec3 sc=iD.w*(kd<.5?vec3(1.,.7,.9):kd<1.5?vec3(1.,.16,.45+.5*sH1(sd*3.1)):kd<2.5?vec3(1.,.05,.7):kd<3.5?vec3(1.,.10,.8):vec3(1.,.4,.5)); sc*=.55+.9*sH1(sd*7.7); if(t<0.||uT>iB.w) sc=vec3(0.); sc*=clamp((iB.w-uT)*.7,0.,1.);
   float ya=sd*6.283*7.,sp=(6.+18.*sH1(sd*5.3))*min(t,Tr)*(1.-smoothstep(T1*.9,Tr+.05,t)); vec3 ax=normalize(vec3(sH1(sd*2.)-.5,.25,sH1(sd*4.)-.5)+1e-3); float c=cos(sp),s=sin(sp),o=1.-c;
   mat3 Ry=mat3(cos(ya),0.,-sin(ya),0.,1.,0.,sin(ya),0.,cos(ya)),Ra=mat3(o*ax.x*ax.x+c,o*ax.x*ax.y+ax.z*s,o*ax.x*ax.z-ax.y*s,o*ax.x*ax.y-ax.z*s,o*ax.y*ax.y+c,o*ax.y*ax.z+ax.x*s,o*ax.x*ax.z+ax.y*s,o*ax.y*ax.z-ax.x*s,o*ax.z*ax.z+c); sR=Ra*Ry; objectNormal=sR*normalize(objectNormal/max(sc,vec3(1e-5))); sR=sR*mat3(sc.x,0.,0.,0.,sc.y,0.,0.,0.,sc.z); vS=vec4(iD.rgb,sd); }`,
      vb: 'transformed=sR*transformed+sP;',
      fd: 'flat varying vec4 vS; flat varying float vK;',
      fm: 'diffuseColor.rgb=vS.rgb; gR=vK<.5?.06:vK<1.5?.42:vK<2.5?.3:.9; gM=vK>1.5&&vK<2.5?.35:0.; if(!gl_FrontFacing&&vK>1.5&&vK<2.5) diffuseColor.rgb=vec3(.34); gE=diffuseColor.rgb*lampL(vW+vec3(0.,.5,0.),1.)*(.4+.6*max(gN.y,0.)); if(vK<.5) gE*=2.;'
    },
    'wreckshard'
  )
  return m
}
// billboards: iA place and start, iB speed and end, iD colour and opacity, iE first and last size, ground, seed + kind (0 puff, 1 spark, 2 drops, 3 steam)
const puffMat = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { uT, uAir, uNight: U.uNight, tLamp: U.tLamp, uW: U.uW, tW: U.tW },
    vertexShader: `attribute vec4 iA,iB,iD,iE; uniform float uT,uNight; uniform vec3 uAir; uniform vec4 uW; uniform sampler2D tLamp; varying vec2 v; varying float vG; flat varying vec4 vC; flat varying vec3 vK; ${lampGLSL().replace('texture2D(tLamp', 'textureLod(tLamp').replace('.9996)))', '.9996)),0.)')}
   void main(){ float t=uT-iA.w,T=iB.w-iA.w,f=t/T,k=floor(iE.w),sd=fract(iE.w); v=position.xy; vG=1.; vK=vec3(k,sd,f); if(t<0.||f>=1.){ gl_Position=vec4(0.,0.,2.,1.); return; } vec3 p=iA.xyz,V=iB.xyz; float sz=iE.x,ex=0.,ey=0.;
   if(k==1.){ float h=p.y-iE.z,g=9.81,T1=(V.y+sqrt(V.y*V.y+2.*g*max(h,0.)))/g; float u=t; if(t<T1){ p+=V*t; p.y-=.5*g*t*t; V.y-=g*t; } else { u=t-T1; float vn=(g*T1-V.y)*.45; p.xz+=V.xz*(T1+u*.6); p.y=iE.z+max(0.,vn*u-.5*g*u*u); V.y=vn-g*u; V.xz*=.6; } ex=min(.45,length(V)*.016)+sz; ey=sz; vC=vec4(iD.rgb*iD.w*(1.-f)*(1.-f),0.); }
   else if(k==2.){ p+=V*t; p.y-=4.9*t*t; V.y-=9.81*t; if(p.y<iE.z-.05){ gl_Position=vec4(0.,0.,2.,1.); return; } ex=min(.4,length(V)*.012)+sz; ey=sz; vC=vec4(iD.rgb,iD.w*(1.-f*f)); }
   else { float d=k==3.?.7:2.4; p+=V*(1.-exp(-d*t))/d; if(k==3.) p.y+=.55*t; p.y=max(p.y,iE.z+.08); sz=mix(iE.x,iE.y,1.-exp(-3.*f)); vC=vec4(iD.rgb,iD.w*smoothstep(0.,.08,f)*(1.-f)*(1.-f*.5)); }
   if(k!=1.) vC.rgb=vC.rgb*(uAir+lampL(p,max(p.y-iE.z,.3)))*vC.a; vec4 m=viewMatrix*vec4(p,1.); if(k==1.||k==2.){ vec3 w=(viewMatrix*vec4(V,0.)).xyz; vec2 d=length(w.xy)>1e-3?normalize(w.xy):vec2(1.,0.); ey=max(ey,-m.z*.0011); m.xy+=d*position.x*ex+vec2(-d.y,d.x)*position.y*ey; } else { float a=sd*6.28+f*(sd-.5)*2.; vec3 o=vec3(mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*sz,sz*.35); if(k==0.) vG=p.y-iE.z+dot(viewMatrix[1].xyz,o); m.xyz+=o; } gl_Position=projectionMatrix*m; }`,
    fragmentShader: `uniform sampler2D tW; varying vec2 v; varying float vG; flat varying vec4 vC; flat varying vec3 vK; void main(){ if(vK.x==1.){ float a=1.-abs(v.y); gl_FragColor=vec4(vC.rgb*a*smoothstep(-1.,.9,v.x),0.); } else if(vK.x==2.){ float a=max(0.,1.-dot(v,v)); gl_FragColor=vC*a; } else { float r=dot(v,v),n=texture2D(tW,v*.17+vK.y*vec2(3.1,5.7)+vK.z*.03).a*.65+texture2D(tW,v*.43+vK.y*7.).b*.35; float a=smoothstep(1.,.1,r+(.55-n)*1.1); gl_FragColor=vC*a*(.35+.9*n)*smoothstep(0.,.26,vG); } }`
  })
// marks: iA endpoints (x,z,x,z), iB heights, half width, kind (0 rubber, 1 glass, 2 snow, 3 fluid, 4 soil)
// iD strength, tread phase, end, slip (or seed for glass and fluid). iE joins consecutive tyre marks.
const markMat = () => {
  const m = patch(
    new THREE.MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -5
    }),
    {
      uniforms: { uT },
      vd: 'attribute vec4 iA,iB,iD,iE; uniform float uT; varying vec3 vM; varying vec2 vSide; flat varying vec4 vQ;',
      vn: 'objectNormal=vec3(0.,1.,0.);',
      vb: `{ vec2 d=iA.zw-iA.xy; float l=length(d),f=position.x*.5+.5; d=l>1e-4?d/l:vec2(1.,0.);
    bool spot=iB.w==1.||iB.w==3.; vec2 e=spot?d*position.x*iB.z:vec2(0.),n=mix(iE.xy,iE.zw,f);
    if(dot(n,n)<.1) n=vec2(-d.y,d.x); vec2 q=mix(iA.xy,iA.zw,f)+e-n*position.y*iB.z;
    transformed=vec3(q.x,mix(iB.x,iB.y,f)+.012,q.y); vM=vec3(position.xy,iD.y+l*f); vSide=-n;
    vQ=vec4(iD.x*clamp((iD.z-uT)*.12,0.,1.),iB.w,iD.w,iB.z); }`,
      vp: '',
      fd: 'varying vec3 vM; varying vec2 vSide; flat varying vec4 vQ;',
      fm: `{ float k=vQ.y,a=0.; vec2 w=vW.xz; vec4 n=texture2D(tW,w*.9); gR=.9; gM=0.; float r=length(vM.xy);
   if(k<.5){ float ed=1.-smoothstep(.7,1.,abs(vM.y)),rb=.76+.24*cos(vM.y*12.); a=ed*rb*(.55+.6*n.a)*vQ.x*(1.-uSnow); diffuseColor.rgb=vec3(.013); gR=.55; }
   else if(k<1.5){ vec2 c=floor(w*62.),j=fract(w*62.)-.5; j+=(vec2(h2(c+9.),h2(c+4.))-.5)*.5; float h=h2(c+vQ.z*91.),px=length(fwidth(w))*62.; float dn=smoothstep(1.,.15,r+(n.a-.5)*.7); float on=step(1.-.42*dn*vQ.x,h),sz=.12+.24*h2(c+3.7); float g=on*smoothstep(sz+.12,sz-.05,max(abs(j.x+j.y*.4),abs(j.y-j.x*.3))); a=mix(g,.09*dn*vQ.x,smoothstep(.6,2.,px)); vec3 fn=normalize(vec3(h2(c+1.)-.5,.75,h2(c+2.)-.5)); gN=mix(fn,gN,smoothstep(.5,1.6,px)); diffuseColor.rgb=vec3(.50,.57,.555)*(.5+.7*h2(c+5.)+.9*step(.82,h2(c+8.)))*mix(1.,.3+.7*h2(c+6.)*h2(c+6.),uNight); gR=.05; }
   else if(k<2.5||k>3.5){
     // Ten tread blocks per metre. Blur their imprint as the wheel slides or
     // the tread becomes smaller than a pixel. Lift a broken rim on each side.
     float s=abs(vM.y),edge=s+(n.a-.5)*.25,t=vM.z*10.+s*.52;
     float groove=(1.-smoothstep(.055,.185,abs(fract(t)-.5)))*(1.-smoothstep(.13,.5,fwidth(t)))*(1.-vQ.z);
     float rim=smoothstep(.57,.84,edge),cover=k<2.5?uSnow:1.-uSnow;
     a=(1.-smoothstep(.78,1.,edge))*vQ.x*cover*(.65+.55*n.b)*(1.-.52*groove);
     gN=normalize(gN-vec3(vSide.x,0.,vSide.y)*sign(vM.y)*rim*.27);
     diffuseColor.rgb=k<2.5?mix(vec3(.085,.095,.105),vec3(.68,.72,.76),rim):mix(vec3(.055,.041,.026),vec3(.16,.135,.087),rim);
     gR=k<2.5?.52+.26*rim:.87;
   }
   else if(k<3.5){ float o=r+(n.a-.5)*.7+(texture2D(tW,w*.31+vQ.z).a-.5)*.5+(texture2D(tW,w*3.7).b-.5)*.22,c=smoothstep(.86,.52,o); a=(.42*smoothstep(1.02,.7,o)+.5*c)*vQ.x*(1.-.35*uSnow); diffuseColor.rgb=mix(mix(vec3(.02,.021,.02),vec3(.17,.20,.17),uSnow),mix(vec3(.008,.010,.008),vec3(.09,.12,.095),uSnow),c); gR=mix(.5,.08,c); }
   diffuseColor.a=a; if(a<.004) discard; gE=diffuseColor.rgb*lampL(vW,0.); }`
    },
    'wreckmark'
  )
  return m
}

export class Wreck {
  // o: { renderer, scene, camera, W, S, K, crowd, traffic, solids, props3d, sound, sky }
  constructor(o) {
    Object.assign(this, o, {
      T: 0,
      list: [],
      old: [],
      late: [],
      state: 'waiting',
      bases: new Map(),
      mats: new Map(),
      info: { hits: 0, made: 0, bend: 0 },
      horn: 0
    })
    this.cars = this.crowd.cars
    this.cars.wr = this
    this.group = new THREE.Group()
    this.group.name = 'wreck'
    this.scene.add(this.group)
    const quad = new THREE.PlaneGeometry(2, 2),
      sh = new THREE.OctahedronGeometry(0.5, 0),
      p = sh.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      p.setXYZ(i, x + z * 0.35, y * 0.9 + (x > 0.3 ? 0.18 : 0), z * 0.8 - x * 0.22 + (z > 0.3 ? 0.15 : 0))
    }
    sh.computeVertexNormals()
    this.shards = new Ring(this.group, sh, shardMat(), LOW ? 150 : 420, 0)
    this.puffs = new Ring(this.group, quad, puffMat(), LOW ? 70 : 190, 4)
    // Frozen lakes still use the transparent water pass (2), and ice paths render at 3.
    this.marks = new Ring(this.group, quad, markMat(), LOW ? 180 : 420, 3.1)
    for (const r of [this.shards, this.marks]) r.m.receiveShadow = true
    this.bodies = new Loose(this)
    this.noise = new Crackle(this)
    this.tracks = new TyreTracks(LOW, this.marks, this.puffs, this.noise)
    this.hit = this.hit.bind(this)
  }
  matOf(t) {
    const def = t.def || this.cars.def
    let m = this.mats.get(def)
    if (!m) this.mats.set(def, (m = material(bent(def), 'vehicleW')))
    return m
  }
  get gmat() {
    return (this._g ||= material(cracked, 'vehicleglassW', { glass: true }))
  }
  get wh() {
    return glass.uniforms.uWh.value
  }
  // shaders ahead of time, and the finer bodies of the car types one after the other, a little in each frame
  async start() {
    this.state = 'loading'
    const c = this.cars,
      any = c.have[0],
      X = new THREE.BufferAttribute(new Uint8Array(12), 4, true),
      g = new THREE.BufferGeometry()
    for (const [k, n, T] of [
      ['position', 3, Float32Array],
      ['uv', 2, Float32Array],
      ['normal', 3, Float32Array],
      ['aK', 4, Uint8Array]
    ])
      g.setAttribute(k, new THREE.BufferAttribute(new T(3 * n), n))
    g.setAttribute('aX', X)
    g.setIndex([0, 1, 2])
    const one = (m, cast) => {
        const p = new Pool(new THREE.Group(), g, m, 1, EX, { cast })
        p.m.visible = true
        return p.m
      },
      ms = [one(this.matOf(any), true), one(this.gmat, false)]
    if (c.bus) ms.push(one(this.matOf(c.bus), true))
    for (const r of [this.shards, this.puffs, this.marks]) {
      const q = new THREE.Mesh(r.g, r.m.material)
      q.frustumCulled = false
      q.receiveShadow = r.m.receiveShadow
      ms.push(q)
    }
    await warm(this.renderer, this.scene, this.camera, ms)
    g.dispose()
    this.state = 'ready'
    this.todo = [this.cars.me?.kt, ...c.have.filter((t) => t !== this.cars.me?.kt), c.bus].filter(Boolean)
  }
  // they take turns with all other work between two pictures (gpuq.js); a type that was hit before its turn comes first
  async prep() {
    const turn = slice(LOW ? 1.5 : 2),
      l = this.todo
    while (l.length) {
      const i = Math.max(0, l.indexOf(this.want)),
        t = l.splice(i, 1)[0],
        it = prepare(t)
      this.want = null
      let r
      while (!(r = it.next()).done) {
        const w = turn()
        if (w) await w
      }
      this.bases.set(t, r.value)
    }
  }
  // the drawing record of a car: matrix and colours
  rec(car) {
    const c = this.cars,
      me = car === this.S.car || car === c.me
    if (me) return c.me && (c.me.d ||= { m: c.me.m, e: c.me.e_ })
    if (!car.kt || !car.m) return null
    if (car.d && car.d.m) return car.d
    return (car.D ||= { d: { m: car.m, e: car.e_ }, s: 3 }).d
  }
  type(car) {
    return car === this.S.car ? this.cars.me?.kt : car.kt
  }
  of(car, make) {
    const d = this.rec(car)
    if (!d) return null
    if (d.w || !make || this.state !== 'ready') return d.w || null
    const b = this.bases.get(this.type(car))
    if (!b) {
      this.want = this.type(car)
      return null
    }
    if (this.list.length >= SLOTS) {
      let far = null,
        fd = 12
      const P = this.camera.position,
        see = this.cars.view
      for (const w of this.list) {
        if (w.d === this.cars.me.d) continue
        const m = w.d.m,
          e = Math.hypot(m[12] - P.x, m[14] - P.z) + (see.has(m[12], m[13] + 1, m[14], 3) ? 0 : 1e4) // one behind one's back first
        if (e > fd) {
          fd = e
          far = w
        }
      }
      far ||= this.list.find((w) => w.d !== this.cars.me.d)
      this.drop(far)
    }
    const w = (d.w = new Body(this, d, b))
    w.car = car
    w.was = [d.m[12], d.m[14]]
    this.list.push(w)
    this.info.made++
    return w
  }
  // are the shaders of both meshes there? Until then the whole car is drawn (firstuse.js would leave the damaged one out)
  drawn(w) {
    const f = this.renderer.first
    if (!f) return true
    const a = f.ready(w.P.m),
      b = !w.G || f.ready(w.G.m)
    return a && b
  }
  // The car is whole again from the next picture on. Its body goes in flush(), when that has the whole car in it: never a picture without either.
  drop(w) {
    const i = this.list.indexOf(w)
    if (i >= 0) {
      this.list.splice(i, 1)
      if (w.d.w === w) w.d.w = null
      this.old.push(w)
    }
  }
  repair(car) {
    const d = this.rec(car)
    if (!d) return
    if (d.w) this.drop(d.w)
    if (this.late.length) this.late = this.late.filter((l) => l.d !== d) // no dent for the next one that drives with this record
  }
  swap(c) {
    this.repair(this.S.car)
    const d = c && this.rec(c),
      w = d?.w,
      me = this.rec(this.S.car)
    if (!w || !me) return
    d.w = null
    me.w = w
    w.d = me
    w.car = this.S.car
    w.was = null
  } // the player takes a car over with its dents
  // and the one he leaves stands there with its own: c is what is parked in its place (transport.js)
  leave(c) {
    const me = this.rec(this.S.car),
      w = me?.w
    if (!w || !c.d) return
    if (c.d.w) this.drop(c.d.w)
    me.w = null
    c.d.w = w
    w.d = c.d
    w.car = c
    w.was = null
  }

  // ---------------------------------------------------------------- a blow
  hit(e) {
    const T = this.T,
      snow = U.uSnow.value,
      wet = U.uWet.value
    this.info.hits++
    if (e.what === 'water') {
      if (e.v > 1) this.splash(e, clamp(e.v / 9, 0.2, 1.4))
      return
    }
    if (e.what === 'ground') {
      if (e.v > 0.7) {
        this.noise.kerb(e)
        if (e.v > 2.2) this.dust(e, 0.4)
      }
      return
    }
    const ta = e.a && this.type(e.a),
      ma = kg(ta),
      va = this.force(e, ma),
      scrape = e.v < 1.2 && e.slide > 1.2
    if (scrape) return this.scrape(e)
    if (va < 0.5) return
    const kmh = va * 3.6
    let A = null,
      B = null
    if (e.what !== 'person') {
      A = this.dent(e.a, e, 1, va)
      if (e.b && e.b !== e.a) {
        const vb = this.force(e, kg(this.type(e.b)))
        B = this.dent(e.b, e, -1, vb)
      }
    }
    if (e.slide > 3 && e.what !== 'person') this.scrape(e, true)
    this.noise.crash(e, kmh)
    if (kmh < 9 || e.what === 'person') return
    const k = clamp((kmh - 8) / 45, 0, 1.3)
    const g = this.plane(e.x, e.z, e.y),
      car = A || B,
      col = car ? car.d.e[0] : null,
      metal = e.mat === 'metal' || e.mat === 'stone'
    if (e.what !== 'light') {
      if (metal && e.v > 5) this.sparks(e, Math.round((LOW ? 5 : 12) * k), e.v * 0.5)
      this.pieces(e, g, 1, Math.round((LOW ? 7 : 20) * k * (kmh > 14)), k)
      if (col) this.pieces(e, g, 2, Math.round((LOW ? 4 : 12) * k), k, col)
      if (e.mat === 'wood' || e.mat === 'stone')
        this.pieces(e, g, 4, Math.round((LOW ? 3 : 9) * k), k, e.mat === 'wood' ? [0.3, 0.2, 0.11] : [0.34, 0.32, 0.29])
    }
    if (kmh > 24 && e.what !== 'light') {
      this.pieces(e, g, 0, Math.round((LOW ? 14 : 44) * k), k)
      this.marks.add(
        e.x + e.nx * 0.5,
        e.z + e.nz * 0.5,
        e.x + e.nx * 0.5 + 0.01,
        e.z + e.nz * 0.5,
        g.y,
        g.y,
        0.5 + 0.55 * k,
        1,
        0.35 + 0.5 * k,
        T,
        T + 90,
        R(),
        0,
        0,
        0,
        0,
        T + 90
      )
    }
    if (e.mat !== 'soft') this.dust(e, k)
    if (snow > 0.5) this.snow(e, k)
    else if (wet > 0.4 && kmh > 12) this.splash(e, 0.25 * k)
  }
  // speed change that counts for the damage, m/s
  force(e, m) {
    const j = e.J > 0 ? e.J / m / 1.1 : 0
    return (
      Math.max(j, e.v * (e.b ? 0.6 : e.what === 'light' || e.what === 'person' ? 0.12 : 0.85)) *
      (e.what === 'person' ? 0.3 : 1)
    )
  }
  dent(car, e, side, v, m0) {
    if (!car) return null
    const kmh = v * 3.6,
      t = this.type(car),
      d = this.rec(car)
    if (!d || !t || !t.G || kmh < 8 || e.what === 'person') return null
    const m = m0 || d.m,
      rx = e.x - m[12],
      ry = e.y - m[13],
      rz = e.z - m[14]
    if (rx * rx + rz * rz > 90) return null
    const w = this.of(car, true)
    if (!w) {
      if (!m0 && this.late.length < 4) this.late.push({ car, d, side, v, m: d.m.slice(), e: { ...e }, t: this.T })
      return null
    } // its finer body is still being made
    const x = m[0] * rx + m[1] * ry + m[2] * rz,
      y = m[4] * rx + m[5] * ry + m[6] * rz,
      z = m[8] * rx + m[9] * ry + m[10] * rz,
      nx = e.nx * side,
      nz = e.nz * side
    let dx = m[0] * nx + m[2] * nz,
      dz = m[8] * nx + m[10] * nz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    w.scuff = kmh
    const what = e.what,
      big = t.bus || t.name === 'truck' ? 0.55 : t.name === 'van' ? 0.75 : 1,
      end = Math.abs(dz) > 0.62 ? (dz > 0 ? -1 : 1) : 0,
      thin = what === 'post' || what === 'light',
      hx = -dz,
      hz = dx,
      hw = t.W / 2,
      by = side < 0 ? this.type(e.a) : e.b && this.type(e.b),
      tall = by
        ? by.bus || by.name === 'van' || by.name === 'truck'
        : what === 'tram' || what === 'bus' || what === 'van',
      Rh = thin ? 0.1 : what === 'rail' ? 0.75 : what === 'wall' ? 0.8 : 0.62,
      y0 = clamp(
        what === 'wall' ? 0.7 : what === 'rail' ? 0.75 : thin ? 0.7 : side < 0 || what !== 'car' ? 0.62 : 0.6,
        0.35,
        1.2
      ),
      Ry = what === 'wall' ? 0.75 : what === 'rail' ? 0.16 : thin ? 0.6 : tall ? 0.6 : 0.26
    let D = kmh < 13 ? 0.004 + (kmh - 8) * 0.0022 : end ? 0.0118 * (kmh - 11.5) + 0.012 : 0.0092 * (kmh - 11) + 0.014
    if (thin) D *= 1.25
    const cap = (end < 0 ? 0.74 : end ? 0.6 : 0.4) * big * (thin && end ? 1.15 : 1)
    D = cap * Math.tanh((D * big) / cap)
    const h0 = x * hx + z * hz
    for (const q of w.q)
      if (q.dx * dx + q.dz * dz > 0.86 && Math.abs(q.h0 - h0) < (q.Rh + Rh) * 0.6 + 0.1) {
        const o = q.D
        q.D = q.cap * Math.min(0.99, o / q.cap + (D / q.cap) * (1 - o / q.cap) * (this.T - q.t < 0.25 ? 0.75 : 1))
        q.kmh = Math.max(q.kmh, kmh) + Math.min(q.kmh, kmh) * 0.25
        q.t = this.T
        this.shape(q)
        w.dirty = true
        return w
      }
    // where the body begins on this line, seen from what hit it
    const b = w.base.s
    let s0 = 9
    for (let i = 0; i < b.n; i++) {
      const o = i * 3,
        py = b.P[o + 1]
      if (py < y0 - Ry - 0.1 || py > y0 + Ry + 0.1 || b.K[i * 4 + 2]) continue
      const px = b.P[o],
        pz = b.P[o + 2],
        h = px * hx + pz * hz - h0
      if (h > Rh + 0.12 || h < -Rh - 0.12) continue
      const s = px * dx + pz * dz
      if (s < s0) s0 = s
    }
    if (s0 > 8) return w
    if (w.q.length >= MAXQ) w.q.sort((p, q) => q.D - p.D).pop()
    const q = {
      dx,
      dz,
      hx,
      hz,
      h0,
      y0,
      Rh,
      Ry,
      s0,
      D,
      cap,
      end,
      hw,
      kmh,
      seed: R() * 40 + 0.137,
      cx: x,
      cz: z,
      t: this.T,
      thin
    }
    this.shape(q)
    w.q.push(q)
    w.dirty = true
    if (kmh > 38 && end < 0) w.steam = this.T + 25 + kmh * 0.4
    return w
  }
  shape(q) {
    q.Lc = q.D * 2.35 + 0.1
    q.E = q.thin ? 0.16 + q.D * 0.75 : 0.2 + q.D * 0.5
    q.Ev = q.end ? 0.22 + q.D * 0.35 : 0.2 + q.D * 0.8
    q.tent = q.thin ? 0.35 : 0.42
    q.rub = clamp((q.kmh - 1) / 48, 0.14, 0.62)
    q.f = 0.17 + 0.035 / (q.D + 0.05)
  }
  // metal along something hard: scratches, sparks, noise
  scrape(e, once) {
    const T = this.T,
      hard = e.mat === 'stone' || e.mat === 'metal'
    if (!once) this.noise.scrape(e)
    if (e.what === 'person') return
    for (const [car, side] of [
      [e.a, 1],
      [e.b, -1]
    ]) {
      if (!car) continue
      const w = this.of(car, true)
      if (!w || !this.type(car)?.G) continue
      const m = w.d.m,
        rx = e.x - m[12],
        ry = e.y - m[13],
        rz = e.z - m[14],
        x = m[0] * rx + m[2] * rz,
        z = m[8] * rx + m[10] * rz,
        last = w.sl
      if (last && !once && Math.hypot(last[0] - x, last[1] - z) < 0.05 && T - last[2] < 0.12) continue
      if (last) {
        last[0] = x
        last[1] = z
        last[2] = T
      } else w.sl = [x, z, T]
      const y = m[4] * rx + m[5] * ry + m[6] * rz,
        y1 = e.what === 'wall' ? 0.62 : clamp(y, 0.4, 0.95)
      for (const o of e.what === 'wall' ? [-0.2, 0.05, 0.3] : [0])
        w.scratch(x, y1 + o, z, clamp(0.1 + e.slide * 0.012, 0, 0.4), 0.17)
    }
    if (hard && e.slide > 4 && T > (this.sp || 0)) {
      this.sp = T + 0.03
      this.sparks(e, LOW ? 1 : 2 + ((e.slide > 9) | 0), e.slide * 0.55)
    }
    if (e.mat === 'stone' && T > (this.du || 0)) {
      this.du = T + 0.09
      this.dust(e, 0.16)
    }
    if (e.what === 'ground' && U.uSnow.value > 0.5) this.snow(e, 0.15)
  }

  // ---------------------------------------------------------------- what flies about
  plane(x, z, y) {
    const W = this.W,
      p = (this.pl ||= { y: 0, gx: 0, gz: 0 }),
      h = W.ground(x, z, y)
    p.y = h
    const a = W.ground(x + 1, z, h),
      b = W.ground(x, z + 1, h)
    p.gx = Math.abs(a - h) < 0.4 ? a - h : 0
    p.gz = Math.abs(b - h) < 0.4 ? b - h : 0
    p.x = x
    p.z = z
    return p
  }
  pieces(e, g, kind, n, k, c) {
    const T = this.T,
      life = kind === 0 ? 70 : 50
    for (let i = 0; i < n; i++) {
      const s = 1.4 + 4 * k,
        a = (R() < 0.5 ? -1 : 1) * rr(0.15, 1.25),
        b = e.what === 'wall' ? rr(0.02, 0.5) : rr(-0.8, 0.45),
        x = e.x + rr(-0.5, 0.5) * Math.abs(e.nz) + e.nx * 0.1,
        z = e.z + rr(-0.5, 0.5) * Math.abs(e.nx) + e.nz * 0.1,
        y = g.y + (kind === 0 ? rr(0.45, 1) : rr(0.25, 0.8)),
        u0 = R(),
        vx = (e.nx * b - e.nz * a) * s * u0,
        vz = (e.nz * b + e.nx * a) * s * u0,
        vy = rr(0.2, 1) * (1 + 2.6 * k),
        end = T + life * rr(0.7, 1.2)
      let r = 0.02,
        u = 0.02,
        v = 0.022,
        sz = rr(0.025, 0.09) * (R() < 0.15 ? 2.2 : 1)
      if (kind === 0) {
        r = rr(0.35, 0.6)
        u = r * 1.12
        v = r * 1.08
        sz = rr(0.011, 0.026)
      } else if (kind === 2) {
        r = c[0]
        u = c[1]
        v = c[2]
        sz = rr(0.012, 0.04)
      } else if (kind === 1) {
        if (i % 6 === 5) {
          r = 0.55
          u = 0.16
          v = 0.02
        } else if (i % 6 === 4) {
          r = 0.42
          u = 0.02
          v = 0.018
        }
      } else if (kind > 2) {
        const q = rr(0.7, 1.3)
        r = c[0] * q
        u = c[1] * q
        v = c[2] * q
        sz = rr(0.02, 0.07)
      }
      this.shards.add(x, y, z, T, vx, vy, vz, end, r, u, v, sz, g.y, g.gx, g.gz, kind + 0.001 + R() * 0.998, end)
    }
  }
  sparks(e, n, v) {
    const T = this.T,
      g = this.W.ground(e.x, e.z, e.y)
    for (let i = 0; i < n; i++) {
      const a = rr(-1, 1),
        b = R() * 0.9 + 0.1,
        s = v * rr(0.4, 1.1),
        t = T + rr(0.25, 0.75)
      this.puffs.add(
        e.x,
        e.y + rr(-0.12, 0.12),
        e.z,
        T,
        (e.nx * b - e.nz * a) * s,
        rr(0, 0.55) * s,
        (e.nz * b + e.nx * a) * s,
        t,
        14,
        6.2,
        1.6,
        rr(0.5, 1.2),
        rr(0.003, 0.006),
        0,
        g,
        1 + R() * 0.99,
        t
      )
    }
  }
  dust(e, k) {
    const T = this.T,
      g = this.W.ground(e.x, e.z, e.y),
      wet = U.uWet.value,
      n = Math.ceil((LOW ? 2 : 5) * Math.min(1, k + 0.1)),
      st = e.mat === 'stone' || e.what === 'ground'
    if (wet > 0.5 && !st) return
    for (let i = 0; i < n; i++) {
      const a = rr(-1, 1),
        s = 0.6 + 2.2 * k,
        t = T + rr(0.8, 1.9) * (0.7 + 0.6 * k)
      this.puffs.add(
        e.x + rr(-0.3, 0.3),
        e.y + rr(-0.35, 0.3),
        e.z + rr(-0.3, 0.3),
        T,
        (e.nx - e.nz * a) * s * R(),
        rr(0.1, 0.8) * s,
        (e.nz + e.nx * a) * s * R(),
        t,
        st ? 0.62 : 0.4,
        st ? 0.58 : 0.39,
        st ? 0.52 : 0.37,
        (st ? 0.42 : 0.2) * Math.min(1, 0.35 + k) * (1 - 0.6 * wet),
        0.12,
        0.5 + 0.75 * k,
        g,
        R() * 0.99,
        t
      )
    }
  }
  snow(e, k) {
    const T = this.T,
      g = this.W.ground(e.x, e.z, e.y),
      n = Math.ceil((LOW ? 3 : 9) * Math.min(1, k + 0.1))
    for (let i = 0; i < n; i++) {
      const a = rr(-1, 1),
        s = 0.8 + 3 * k,
        t = T + rr(0.7, 1.7)
      this.puffs.add(
        e.x + rr(-0.5, 0.5),
        g + rr(0.1, 1),
        e.z + rr(-0.5, 0.5),
        T,
        (e.nx - e.nz * a) * s * R(),
        rr(0.2, 1) * s,
        (e.nz + e.nx * a) * s * R(),
        t,
        0.86,
        0.9,
        0.97,
        0.62 * Math.min(1, 0.4 + k),
        0.1,
        0.45 + 0.6 * k,
        g,
        R() * 0.99,
        t
      )
    }
  }
  splash(e, k) {
    const T = this.T,
      g = Math.max(this.W.ground(e.x, e.z, e.y), this.W.water(e.x, e.z)),
      n = Math.ceil((LOW ? 14 : 60) * Math.min(1, k))
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283,
        s = (1 + 4.5 * k) * rr(0.3, 1),
        t = T + rr(0.4, 1.1)
      this.puffs.add(
        e.x + rr(-0.6, 0.6),
        g + 0.05,
        e.z + rr(-0.6, 0.6),
        T,
        Math.cos(a) * s * 0.7,
        s * rr(0.6, 1.1),
        Math.sin(a) * s * 0.7,
        t,
        0.6,
        0.65,
        0.67,
        rr(0.3, 0.65),
        rr(0.004, 0.013) * (1 + 0.5 * k),
        0,
        g,
        2 + R() * 0.99,
        t
      )
    }
    if (k > 0.3) {
      for (let i = 0; i < (LOW ? 2 : 5); i++) {
        const t = T + rr(0.5, 1)
        this.puffs.add(
          e.x + rr(-0.8, 0.8),
          g + 0.2,
          e.z + rr(-0.8, 0.8),
          T,
          rr(-1, 1),
          rr(1, 3) * k,
          rr(-1, 1),
          t,
          0.7,
          0.75,
          0.78,
          0.2,
          0.2,
          0.9 * k + 0.3,
          g,
          R() * 0.99,
          t
        )
      }
      this.noise.splash(e, k)
    }
  }
  // a side or rear window breaks into crumbs
  pane(w, p) {
    const m = w.d.m,
      s = (this.e1 ||= {}),
      at = (k) => m[k] * p.c[0] + m[k + 4] * p.c[1] + m[k + 8] * p.c[2] + m[k + 12]
    s.x = at(0)
    s.y = at(1)
    s.z = at(2)
    s.nx = m[0] * p.nx + m[8] * p.nz
    s.nz = m[2] * p.nx + m[10] * p.nz
    s.slide = 0
    const g = this.plane(s.x, s.z, m[13] + 0.4)
    this.pieces(s, g, 0, LOW ? 12 : 40, 0.25)
    this.marks.add(
      s.x + s.nx * 0.45,
      s.z + s.nz * 0.45,
      s.x + s.nx * 0.45 + 0.01,
      s.z + s.nz * 0.45,
      g.y,
      g.y,
      0.75,
      1,
      0.7,
      this.T,
      this.T + 90,
      R(),
      0,
      0,
      0,
      0,
      this.T + 90
    )
    this.noise.glass(s, 0.8)
  }
  crack(w, x, y, z) {
    this.noise.glass({ x: w.d.m[12], y: w.d.m[13] + 1, z: w.d.m[14] }, 0.5)
  }
  mirror(w) {
    const m = w.d.m,
      t = w.base.t
    for (let k = 1; k < 3; k++)
      if (w.lost & k && !((w.fell || 0) & k)) {
        const x = (k === 1 ? -1 : 1) * (t.W / 2 + 0.05),
          s = {
            x: m[0] * x - m[8] * 0.6 + m[4] + m[12],
            y: m[13] + 1,
            z: m[2] * x - m[10] * 0.6 + m[6] + m[14],
            nx: (k === 1 ? -1 : 1) * m[0],
            nz: (k === 1 ? -1 : 1) * m[2]
          },
          g = this.plane(s.x, s.z, m[13] + 0.4),
          c = w.d.e[0]
        this.shards.add(
          s.x,
          s.y,
          s.z,
          this.T,
          s.nx * 1.4 + rr(-1, 1),
          1.2,
          s.nz * 1.4 + rr(-1, 1),
          this.T + 60,
          c[0] * 0.7,
          c[1] * 0.7,
          c[2] * 0.7,
          0.17,
          g.y,
          g.gx,
          g.gz,
          4.3 + R() * 0.3,
          this.T + 60
        )
        this.pieces(s, g, 1, 4, 0.2)
        this.pieces(s, g, 0, LOW ? 3 : 8, 0.2)
      }
    w.fell = w.lost
  }

  // ---------------------------------------------------------------- tyres of the player's car
  tyres(dt) {
    const S = this.S
    this.tracks.update(dt, this.T, S.mode === 'drive' ? S.wheels : null, S.snow, S.car.a)
  }

  // ---------------------------------------------------------------- every frame, after crowd.update
  update(dt) {
    if (!this.cars.on) return
    if (this.state === 'waiting') {
      this.state = 'loading'
      this.start().catch((e) => {
        this.state = 'none'
        console.warn('no damage to cars:', e.message)
      })
    }
    if (this.todo && !this.on && this.solids.state === 'ready') {
      this.on = true
      this.prep().catch((e) => console.warn('damage:', e.message))
    }
    const l = this.late[0]
    if (l) {
      const b = this.bases.get(this.type(l.car))
      if (b || this.T - l.t > 20) {
        this.late.shift()
        if (b && this.rec(l.car) === l.d) this.dent(l.car, l.e, l.side, l.v, l.m)
      }
    }
    this.T += dt
    const T = (uT.value = this.T)
    if (this.list.length) this.wrecks(dt)
    this.tyres(dt)
    this.bodies.update(dt)
    this.noise.update(dt)
    const r = this.puffs
    if (r.cnt || r.m.visible) {
      const s = this.sky,
        k = s?.ph ? s.air * 1.25 + s.night * 0.02 : 0.4
      uAir.value.set(k, k, k)
    }
    this.shards.flush(T)
    r.flush(T)
    this.marks.flush(T)
    if (T > 9000) this.zero()
  }
  zero() {
    for (const r of [this.shards, this.puffs, this.marks]) {
      r.end = -1
      r.flush(1e9)
    }
    this.T = 0
    this.sp = this.du = 0
    for (const w of this.list) {
      w.steam = 0
      w.t = -9
      if (w.sl) w.sl[2] = 0
      for (const q of w.q) q.t = -9
    }
    this.late.length = 0
    this.noise.zero()
    this.bodies.zero?.()
  } // keeps the clock of the shaders exact
  wrecks(dt) {
    const T = this.T,
      P = this.camera.position
    let bent = false
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i],
        m = w.d.m
      if (w.was) {
        const j = Math.hypot(m[12] - w.was[0], m[14] - w.was[1])
        if (j > 40 && w.d !== this.cars.me.d) {
          this.drop(w)
          continue
        }
        w.was[0] = m[12]
        w.was[1] = m[14]
      } else w.was = [m[12], m[14]] // started anew somewhere else in the town
      if (!bent && (w.job || (w.dirty && T - w.t > 0.09))) {
        bent = true
        w.job ||= w.bend()
        const t = performance.now()
        let r
        do r = w.job.next()
        while (!r.done && performance.now() - t < (LOW ? 2 : 2.4))
        if (r.done) w.job = null
        this.info.bend = Math.max(this.info.bend, performance.now() - t)
      }
      if (T < w.steam && T > (w.sn || 0)) {
        const f = Math.min(1, (w.steam - T) / 15),
          z = -w.base.t.L / 2 + 0.75,
          y = 0.95,
          x = rr(-0.3, 0.3),
          e = T + rr(1.6, 2.8),
          X = m[0] * x + m[4] * y + m[8] * z + m[12],
          Y = m[1] * x + m[5] * y + m[9] * z + m[13],
          Z = m[2] * x + m[6] * y + m[10] * z + m[14]
        w.sn = T + (LOW ? 0.3 : 0.14) / (0.3 + f)
        if (sq(X - P.x) + sq(Z - P.z) < 3600)
          this.puffs.add(
            X,
            Y,
            Z,
            T,
            rr(-0.35, 0.35) + 0.25,
            rr(0.3, 0.8),
            rr(-0.35, 0.35),
            e,
            0.8,
            0.82,
            0.85,
            0.2 * (0.3 + f),
            0.1,
            rr(0.5, 1),
            Y - 1,
            3 + R() * 0.99,
            e
          )
        if (!w.leak && T > w.t + 1.5 && w.t > 0) {
          w.leak = true
          const g = this.plane(X, Z, m[13] + 0.4)
          this.marks.add(X, Z, X + 0.01, Z, g.y, g.y, 0.42, 3, 0.8, T, T + 110, R(), 0, 0, 0, 0, T + 110)
        }
      }
    }
    const me = this.cars.me.d?.w
    if (me && me.lit < 1) {
      if (!this.head)
        this.scene.traverse((o) => {
          if (o.isSpotLight) this.head ||= o
        })
      if (this.head) this.head.intensity *= Math.max(0.5, me.lit)
    } // the lamp of the player's car
  }
  flush() {
    for (const w of this.list) w.flush()
    while (this.old.length) this.old.pop().free()
  }
  // light street furniture that was hit flies and tumbles (wreckloose.js)
  loose(i, vx, vy, vz, wy) {
    return this.bodies.add(i, vx, vy, vz, wy)
  }
  stats() {
    return {
      bodies: this.list.length,
      awake: this.bodies.live.length,
      laid: this.bodies.laid.length,
      shards: this.shards.n,
      puffs: this.puffs.n,
      marks: this.marks.n,
      ...this.info
    }
  }
}
