import * as THREE from 'three'
// What years of use leave on the streets: seams, cracks, patched trenches, manholes in their repaired squares, valve lids, grit and leaves beside the kerb.
// Laid along the middle lines of the streets, so everything runs with the street or straight across it. Rows for the instanced quads of marks.js:
// x, z, turn, kind, length, width, four heights. 9 crack, 10 patch, 11 manhole, 12 valve lid, 13 grit, 14 seam, 15 trench (open ends), 16 oil
const rnd = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}
// number of a square of 64 m: j * 60 + i in the centre, bigger numbers for the squares of the outer world
export const mid = (i, j) => i >= 0 && j >= 0 && i < 60 && j < 48,
  sq = (i, j) => (mid(i, j) ? j * 60 + i : (j + 4096) * 8192 + i + 4096)
export class StreetWear {
  constructor(W) {
    this.W = W
    this.c = null
  }
  // R0: streets (without: those of the centre), sh: other dice, only(i, j): squares that may be filled
  all(R0 = this.W.meta.roads, sh = 0, only = null) {
    const C = (this.c ||= new Map()),
      m = this.W.meta,
      put = (x, z, a, k, l, w, on) => {
        const i = Math.floor((x - m.x0) / 64),
          j = Math.floor((z - m.z0) / 64),
          q = sq(i, j)
        if (only && !only(i, j)) return
        ;(C.get(q) || C.set(q, []).get(q)).push([x, z, a, k, l, w, on])
      }
    R0.forEach((r, id0) => {
      const id = id0 + sh
      if (r.t || r.w < 4) return
      const p = r.p,
        w = r.w,
        S = [0]
      for (let i = 2; i < p.length; i += 2) S.push(S.at(-1) + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]))
      const L = S.at(-1)
      let g = 0
      const at = (s, o) => {
        while (g > 0 && S[g] > s) g--
        while (g < S.length - 2 && S[g + 1] < s) g++
        const i = g * 2,
          l = S[g + 1] - S[g] || 1,
          tx = (p[i + 2] - p[i]) / l,
          tz = (p[i + 3] - p[i + 1]) / l,
          t = s - S[g]
        return [p[i] + tx * t - tz * o, p[i + 1] + tz * t + tx * o, Math.atan2(tz, tx), S[g + 1] - s, s - S[g]]
      }
      const add = (s, o, turn, k, l, w, on = 0) => {
          if (s < 0 || s > L) return
          const q = at(s, o)
          if (l > 3 && !turn && k !== 13 && Math.min(q[3], q[4]) < l * 0.45) return
          put(q[0], q[1], q[2] + turn, k, l, w, on)
        },
        R = (n, k = 0) => rnd(id * 3.1 + n * 1.7, k * 7.3 + 1.1),
        H = Math.PI / 2
      // the seam where the two halves of the paving meet, and between lanes
      for (let s = 2.5, n = 0; s < L; s += 5, n++) if (R(0, 1) < 0.6) add(s, 0.12, 0, 14, 5, 0.3)
      for (let s = 4 + 14 * R(0, 2), n = 0; s < L; n++, s += 13 + 34 * R(n, 3)) {
        const f = R(n, 4),
          l = f < 0.45 ? w - 0.5 : w / 2 - 0.4
        add(s, f < 0.45 ? 0 : (R(n, 5) < 0.5 ? -1 : 1) * w * 0.25, H, 9, l, 0.7)
      } // across the lane
      for (let s = 20 + 50 * R(0, 6), n = 0; s < L; n++, s += 45 + 80 * R(n, 7)) {
        const k = 0.65 + 0.6 * R(n, 8)
        add(s, 0, H, 10, w - 0.24, k)
        for (const e of [-1, 1]) add(s, e * (w / 2 + 1.42), H, 10, 2.24, k, 1)
      } // a pipe led across the street
      for (let s = 30 + 60 * R(0, 9), n = 0; s < L; n++, s += 70 + 110 * R(n, 10)) {
        const o = (R(n, 11) - 0.5) * (w - 2.4),
          k = 0.7 + 0.7 * R(n, 12),
          c = 3 + Math.floor(5 * R(n, 13))
        for (let i = 0; i < c; i++) add(s + i * 3.96, o, 0, 15 + 0.44 * R(n, 31), 4, k)
      } // and along it
      for (let s = 9 + 20 * R(0, 14), n = 0; s < L; n++, s += 26 + 40 * R(n, 15))
        add(s, (R(n, 16) - 0.5) * (w - 2.5), 0, 10, 1 + 3 * R(n, 17) ** 2, 0.7 + 1.3 * R(n, 18))
      for (let s = 7 + 18 * R(0, 19), n = 0; s < L; n++, s += 24 + 30 * R(n, 20)) {
        const o = (R(n, 21) < 0.5 ? -1 : 1) * w * (0.12 + 0.2 * R(n, 22))
        add(s, o, 0, 11, 1.5, 1.5)
        if (R(n, 23) < 0.6) add(s + 1.6 + 2 * R(n, 24), o + (R(n, 25) < 0.5 ? 0.9 : -0.8), 0, 12, 0.34, 0.34)
      }
      for (let s = 12 + 30 * R(0, 26), n = 0; s < L; n++, s += 30 + 60 * R(n, 27))
        add(s, (R(n, 28) < 0.5 ? -1 : 1) * w * 0.24, 0, 16, 1 + 1.6 * R(n, 29), 0.7 + 0.7 * R(n, 30))
      // pavements on both sides; the far seams only where the paving is wide
      for (const e of [-1, 1])
        for (const [q, d] of [
          [0, 3.4],
          [1, 6.9]
        ])
          for (let s = 2.5, n = 0; s < L; s += 5, n++) if (R(q, 33 + e) < 0.6) add(s, e * (w / 2 + d), 0, 14, 5, 0.3, 9)
      for (const e of [-1, 1]) {
        const b = e > 0 ? 40 : 60
        for (let s = 5 + 9 * R(0, b), n = 0; s < L; n++, s += 9 + 24 * R(n, b + 1))
          add(s, e * (w / 2 + 1.6), H, 9, 2.7, 0.4, 1)
        for (let s = 14 + 30 * R(0, b + 2), n = 0; s < L; n++, s += 32 + 60 * R(n, b + 3))
          add(s, e * (w / 2 + 1.55 + 0.3 * R(n, b + 4)), 0, 10, 1.4 + 3.8 * R(n, b + 5), 1.1 + 1.3 * R(n, b + 6), 1)
        for (let s = 10 + 20 * R(0, b + 7), n = 0; s < L; n++, s += 22 + 38 * R(n, b + 8))
          add(
            s,
            e * (w / 2 + 0.7 + 1.6 * R(n, b + 9)),
            0,
            R(n, b + 10) < 0.3 ? 11 : 12,
            R(n, b + 10) < 0.3 ? 1.3 : 0.34,
            R(n, b + 10) < 0.3 ? 1.3 : 0.34,
            1
          )
      }
    })
  }
  // rows of one square of 64 m; kind(x, z) tells what lies there: 0 lane, 1 pavement, 2 lawn, 3 yard
  rows(k, kind, bad) {
    if (!this.c) this.all()
    const o = [],
      { W } = this,
      L = this.c.get(k) || [],
      m = W.meta,
      x0 = m.x0 + (k < 2880 ? k % 60 : (k % 8192) - 4096) * 64,
      z0 = m.z0 + (k < 2880 ? Math.floor(k / 60) : Math.floor(k / 8192) - 4096) * 64,
      E = []
    // car parks, yards and wide pavements: patches, lids, oil and short cracks, square to the nearest street
    for (let i = 0; i < 64; i++) {
      const r = (n) => rnd(k * 0.37 + i * 2.1, n * 5.3 + 0.7),
        x = x0 + r(1) * 64,
        z = z0 + r(2) * 64,
        on = kind(x, z)
      if (on !== 1 && on !== 3) continue
      let b = 1e9,
        a = 0.3
      for (const q of L) {
        const d = (q[0] - x) ** 2 + (q[1] - z) ** 2
        if (d < b) {
          b = d
          a = q[2]
        }
      }
      const t = r(3)
      if (b < 9) continue
      E.push(
        t < 0.4
          ? [x, z, a, 10, 1.4 + 4.5 * r(4) ** 1.6, 1 + 1.6 * r(5), on]
          : t < 0.52
            ? [x, z, a, 11, 1.5, 1.5, on]
            : t < 0.6
              ? [x, z, a, 12, 0.34, 0.34, on]
              : t < 0.8
                ? [x, z, a + (r(6) < 0.5 ? 0 : Math.PI / 2), 9, 3 + 5 * r(7), 0.6, on]
                : [x, z, a, 16, 1 + 1.5 * r(8), 0.8 + 0.8 * r(9), on]
      )
    }
    for (const [x, z, a, t, l, w, on] of [...L, ...E]) {
      const c = Math.cos(a) * l * 0.47,
        s = Math.sin(a) * l * 0.47
      const ok = on === 9 ? (x, z) => kind(x, z) % 2 : (x, z) => kind(x, z) === on
      if (
        !ok(x, z) ||
        (l > 1 && !(ok(x + c, z + s) && ok(x - c, z - s))) ||
        bad(x, z) ||
        W.house(x, z) ||
        Math.abs(W.ground(x, z) - W.height(x, z)) > 0.12
      )
        continue
      o.push(x, z, a, t, l, w, NaN, 0, 0, 0)
    }
    return o
  }
}
// grit, sand and leaves as they gather beside a kerb: four strips of 2.4 x .6 m below each other, thickest at the upper edge
export const grit = () => {
  const c = document.createElement('canvas'),
    w = (c.width = 1024),
    h = 256
  c.height = h * 4
  const g = c.getContext('2d')
  let n = 0
  const r = () => rnd(++n * 0.37, 5.7),
    px = w / 2.4
  for (let k = 0; k < 4; k++) {
    g.save()
    g.beginPath()
    g.rect(0, k * h, w, h)
    g.clip()
    const edge = (y) => Math.min(1, (y / h) * 1.15),
      fall = [0.17, 0.24, 0.3, 0.13][k]
    for (let i = 0; i < 260; i++) {
      const x = r() * w,
        y = -Math.log(1 - r() * 0.98) * fall * h * 0.7,
        q = (10 + 46 * r()) * (1 - edge(y) * 0.5),
        a = (0.05 + 0.09 * r()) * (1 - edge(y)) * Math.min(1, Math.min(x, w - x) / 70),
        G = g.createRadialGradient(x, k * h + y, 0, x, k * h + y, q),
        t = r() < 0.5 ? '112,106,97' : '52,48,43'
      G.addColorStop(0, `rgba(${t},${a})`)
      G.addColorStop(1, `rgba(${t},0)`)
      g.fillStyle = G
      g.fillRect(x - q, k * h + y - q, q * 2, q * 2)
    }
    for (let i = 0; i < [2100, 2600, 1500, 900][k]; i++) {
      const x = r() * w,
        y = -Math.log(1 - r() * 0.995) * fall * h,
        s = (0.0012 + 0.0042 * r() ** 3.2) * px,
        b = 70 + 110 * r(),
        t = r()
      if (y > h - 6 || r() > Math.min(1, Math.min(x, w - x) / 60)) continue
      g.save()
      g.translate(x, k * h + y)
      g.rotate(r() * 7)
      g.fillStyle = 'rgba(16,14,12,.55)'
      g.beginPath()
      g.ellipse(s * 0.25, s * 0.35, s * 1.15, s * (0.7 + 0.3 * t), 0, 0, 7)
      g.fill()
      g.fillStyle = `rgb(${b * (1 + 0.05 * t)},${b},${b * (0.96 - 0.06 * t)})`
      g.beginPath()
      g.ellipse(0, 0, s, s * (0.55 + 0.4 * t), 0, 0, 7)
      g.fill()
      g.restore()
    }
    for (let i = 0; i < [4, 9, 18, 2][k]; i++) {
      const x = 20 + r() * (w - 40),
        y = 12 + Math.min(h - 40, -Math.log(1 - r() * 0.97) * fall * h * (k === 2 ? 1.3 : 0.9)),
        s = (0.011 + 0.017 * r()) * px,
        t = r(),
        C = t < 0.35 ? [104, 80, 46] : t < 0.6 ? [92, 58, 30] : t < 0.8 ? [128, 110, 58] : [84, 92, 42]
      g.save()
      g.translate(x, k * h + y)
      g.rotate(r() * 7)
      const leaf = (o, f) => {
        g.fillStyle = f
        g.beginPath()
        g.moveTo(-s + o, o)
        g.quadraticCurveTo(-s * 0.1 + o, -s * 0.85 + o, s + o, o)
        g.quadraticCurveTo(-s * 0.1 + o, s * 0.8 + o, -s + o, o)
        g.fill()
      }
      leaf(1.6, 'rgba(12,10,8,.5)')
      leaf(0, `rgb(${C})`)
      g.strokeStyle = `rgba(${C.map((v) => (v * 0.62) | 0)},.9)`
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(-s, 0)
      g.lineTo(s * 1.25, 0)
      g.stroke()
      g.restore()
    }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 8
  return t
}
