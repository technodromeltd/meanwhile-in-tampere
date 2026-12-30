import * as THREE from 'three'
// All surface textures are synthesised here: no external image files.
const N = 512
function rng(s) {
  return () => (
    (s = Math.imul(s ^ (s >>> 15), 1 | s)),
    (s ^= s + Math.imul(s ^ (s >>> 7), 61 | s)),
    ((s ^ (s >>> 14)) >>> 0) / 4294967296
  )
}
export function noise(freq, seed, oct = 4, gain = 0.5) {
  const out = new Float32Array(N * N)
  let amp = 1,
    tot = 0
  for (let o = 0; o < oct; o++) {
    const f = freq << o
    if (f > N) break
    const r = rng(seed + o * 131 + 7),
      g = new Float32Array(f * f)
    for (let i = 0; i < g.length; i++) g[i] = r()
    for (let y = 0; y < N; y++) {
      const fy = (y * f) / N,
        y0 = fy | 0,
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty),
        a = (y0 % f) * f,
        b = ((y0 + 1) % f) * f
      for (let x = 0; x < N; x++) {
        const fx = (x * f) / N,
          x0 = fx | 0,
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx),
          x1 = (x0 + 1) % f
        const p = g[a + x0] + (g[a + x1] - g[a + x0]) * sx,
          q = g[b + x0] + (g[b + x1] - g[b + x0]) * sx
        out[y * N + x] += (p + (q - p) * sy) * amp
      }
    }
    tot += amp
    amp *= gain
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot
  return out
}
function worley(n, seed) {
  // distance to nearest & cell id
  const r = rng(seed),
    px = [],
    d = new Float32Array(N * N),
    id = new Float32Array(N * N),
    s = N / n
  for (let i = 0; i < n * n; i++) px.push([((i % n) + r()) * s, (((i / n) | 0) + r()) * s, r()])
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const cx = (x / s) | 0,
        cy = (y / s) | 0
      let b = 1e9,
        b2 = 1e9,
        k = 0
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const p = px[((cy + j + n) % n) * n + ((cx + i + n) % n)]
          let dx = Math.abs(p[0] - x),
            dy = Math.abs(p[1] - y)
          if (dx > N / 2) dx = N - dx
          if (dy > N / 2) dy = N - dy
          const q = dx * dx + dy * dy
          if (q < b) {
            b2 = b
            b = q
            k = p[2]
          } else if (q < b2) b2 = q
        }
      d[y * N + x] = (Math.sqrt(b2) - Math.sqrt(b)) / s
      id[y * N + x] = k
    }
  return [d, id]
}
const cl = (v) => Math.max(0, Math.min(1, v)),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }
export function buildTextures(aniso, surfaces = true) {
  // surfaces = false: only the noise map, the scanned set covers the rest
  const L = surfaces ? 8 : 0,
    A = new Uint8Array(N * N * 4 * L),
    B = new Uint8Array(N * N * 4 * L)
  if (surfaces) {
    const n1 = noise(4, 1, 5),
      n2 = noise(32, 2, 4, 0.7),
      n3 = noise(128, 3, 3, 0.9),
      n4 = noise(8, 9, 6, 0.6)
    const put = (l, fn, bump) => {
      const h = new Float32Array(N * N),
        o = l * N * N * 4
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const i = y * N + x,
            c = fn(x, y, i)
          h[i] = c[4]
          A[o + i * 4] = cl(c[0]) * 255
          A[o + i * 4 + 1] = cl(c[1]) * 255
          A[o + i * 4 + 2] = cl(c[2]) * 255
          A[o + i * 4 + 3] = cl(c[3]) * 255
        }
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const i = y * N + x,
            dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * bump,
            dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * bump,
            q = 1 / Math.hypot(dx, dy, 1)
          B[o + i * 4] = 127.5 - dx * q * 127
          B[o + i * 4 + 1] = 127.5 - dy * q * 127
          B[o + i * 4 + 2] = cl(h[i]) * 255
          B[o + i * 4 + 3] = 255
        }
    }
    const [wa, wi] = worley(64, 5),
      [ga, gi] = worley(36, 6),
      [sa, si] = worley(9, 8)
    put(
      0,
      (x, y, i) => {
        const a = 0.29 + (wi[i] - 0.5) * 0.13 + (n3[i] - 0.5) * 0.14,
          h = ss(0, 0.35, wa[i]) * (0.4 + wi[i] * 0.6)
        return [a, a * 0.99, a * 0.97, 0.88 - n1[i] * 0.1, h]
      },
      1.6
    )
    put(
      1,
      (x, y, i) => {
        // slabs, 8 x 8 per tile, offset rows
        const r = (y / 64) | 0,
          ox = (x + (r % 2) * 32) % N,
          c = (ox / 64) | 0,
          fx = ox % 64,
          fy = y % 64,
          e = Math.min(fx, 63 - fx, fy, 63 - fy),
          id = (Math.sin((r * 17 + c) * 91.7) * 43758.5) % 1,
          j = ss(0, 2.4, e)
        const a = (0.47 + id * 0.05 + (n3[i] - 0.5) * 0.14 + (n1[i] - 0.5) * 0.12) * (0.55 + 0.45 * j)
        return [a, a * 0.98, a * 0.94, 0.8, j * 0.8 + n3[i] * 0.12]
      },
      3
    )
    const bl = new Float32Array(N * N),
      rr = rng(77) // grass blades
    for (let k = 0; k < 26000; k++) {
      let x = rr() * N,
        y = rr() * N
      const a = rr() * 6.28,
        l = 6 + rr() * 13,
        v = 0.3 + rr() * 0.7
      for (let t = 0; t < l; t++) {
        const i = ((((y + Math.sin(a) * t) | 0) + N) % N) * N + ((((x + Math.cos(a) * t) | 0) + N) % N)
        bl[i] = Math.max(bl[i] * 0.6, v * (0.35 + (t / l) * 0.65))
      }
    }
    put(
      2,
      (x, y, i) => {
        const v = bl[i],
          d = n1[i],
          y_ = ss(0.45, 0.75, n4[i]) * 0.35
        return [
          (0.17 + v * 0.17) * (0.8 + d * 0.5) + y_ * 0.13,
          (0.25 + v * 0.23) * (0.8 + d * 0.45) + y_ * 0.05,
          0.08 + v * 0.07 + y_ * 0.02,
          0.95,
          v
        ]
      },
      2.2
    )
    put(
      3,
      (x, y, i) => {
        const e = ss(0.02, 0.28, ga[i]),
          a = (0.37 + gi[i] * 0.2 + (n3[i] - 0.5) * 0.14) * (0.5 + 0.5 * e)
        return [a * 1.03, a * 0.98, a * 0.9, 0.95, e * (0.5 + gi[i] * 0.5)]
      },
      3
    )
    put(
      4,
      (x, y, i) => {
        // brick: 4 across x 13 courses (1.04 m tile)
        const H = N / 13,
          r = Math.floor(y / H),
          W = N / 4,
          ox = (x + ((r % 2) * W) / 2) % N,
          c = (ox / W) | 0,
          fx = ox - c * W,
          fy = y - r * H,
          e = Math.min(fx, W - fx, fy, H - fy),
          id = Math.abs(Math.sin((r * 31 + c * 7) * 12.9898) * 43758.5) % 1,
          m = ss(1.5, 4.5, e)
        const a = 0.78 + id * 0.3 + (n2[i] - 0.5) * 0.35,
          g = 1.02 + (n3[i] - 0.5) * 0.2
        return [
          m * a * 0.8 + (1 - m) * g * 0.8,
          m * a * 0.8 + (1 - m) * g * 0.98,
          m * a * 0.8 + (1 - m) * g * 1.0,
          0.86,
          m * 0.8 + n3[i] * 0.2
        ]
      },
      2.6
    )
    put(
      5,
      (x, y, i) => {
        // rough granite blocks
        const e = ss(0.0, 0.09, sa[i]),
          a = (0.7 + si[i] * 0.2 + (n3[i] - 0.5) * 0.4 + (n2[i] - 0.5) * 0.24) * (0.68 + 0.32 * e)
        return [a, a * 0.98, a * 0.96, 0.9, e * 0.7 + n2[i] * 0.4]
      },
      3.2
    )
    put(
      6,
      (x, y, i) => {
        const a = 0.86 + (n2[i] - 0.5) * 0.09 + (n3[i] - 0.5) * 0.07 + (n1[i] - 0.5) * 0.12
        return [a, a, a, 0.92, n3[i] * 0.5 + n2[i] * 0.5]
      },
      0.8
    )
    put(
      7,
      (x, y, i) => {
        const v = wi[i],
          a = 0.17 + v * 0.16 + (n2[i] - 0.5) * 0.2,
          g = ss(0.5, 0.7, n4[i])
        return [
          a * 1.12 * (1 - g) + 0.13 * g,
          a * 0.92 * (1 - g) + 0.21 * g,
          a * 0.6 * (1 - g) + 0.08 * g,
          0.96,
          v * 0.6 + n2[i] * 0.5
        ]
      },
      2.4
    )
  }
  const mk = (d) => {
    const t = new THREE.DataArrayTexture(d, N, N, L)
    t.format = THREE.RGBAFormat
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = aniso
    t.needsUpdate = true
    return t
  }
  // water normals + general noise
  const wn = new Uint8Array(N * N * 4),
    a = noise(8, 21, 5, 0.55),
    b = noise(16, 22, 4, 0.5),
    c = noise(4, 23, 7, 0.55),
    h = a
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * 9,
        dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 9
      wn[i * 4] = cl(0.5 - dx * 0.5) * 255
      wn[i * 4 + 1] = cl(0.5 - dy * 0.5) * 255
      wn[i * 4 + 2] = b[i] * 255
      wn[i * 4 + 3] = cl((c[i] - 0.5) * 1.9 + 0.5) * 255
    }
  const w = new THREE.DataTexture(wn, N, N)
  w.wrapS = w.wrapT = THREE.RepeatWrapping
  w.minFilter = THREE.LinearMipmapLinearFilter
  w.magFilter = THREE.LinearFilter
  w.generateMipmaps = true
  w.anisotropy = 4
  w.needsUpdate = true
  return surfaces ? { tD: mk(A), tN: mk(B), tW: w } : { tW: w }
}
