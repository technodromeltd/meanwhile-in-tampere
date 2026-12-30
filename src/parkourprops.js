// The same oriented boxes the pedestrian collision solver uses. Slab entry
// and exit give the hand plant, available depth and far side of a vault.
const STRIDE = 11,
  POST = 2,
  LIGHT = 4
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))

export class Obstacles {
  constructor(solids) {
    this.solids = solids
  }

  floor(x, z, maxY, ground) {
    const s = this.solids,
      n = s.near(x, z, 0.12),
      D = s.D
    for (let j = 0; j < n; j++) {
      const i = s.buf[j],
        o = STRIDE * i
      if (s.K[i] === POST || s.K[i] === LIGHT || s.ref[i]?.hide) continue
      const dx = x - D[o],
        dz = z - D[o + 1],
        c = D[o + 2],
        sn = D[o + 3]
      const u = dx * c - dz * sn,
        v = dx * sn + dz * c
      const r = D[o + 6] + 0.06
      if (Math.abs(u) > D[o + 4] + r || Math.abs(v) > D[o + 5] + r) continue
      const y = D[o + 8] + D[o + 9] * clamp(u, -D[o + 4], D[o + 4])
      if (y > ground && y <= maxY) ground = y
    }
    return ground
  }

  clear(x, y, z, ignored = -1, height = 1.65) {
    const s = this.solids,
      n = s.near(x, z, 0.38)
    for (let j = 0; j < n; j++) {
      const i = s.buf[j]
      if (i !== ignored && !s.ref[i]?.hide && s.touch(s.D, i * STRIDE, x, z, 0.257, y, height, 0.2) > 0) return false
    }
    return true
  }

  ahead(p, fx, fz, reach) {
    const s = this.solids,
      n = s.near(p.x, p.z, reach + 0.1),
      D = s.D
    let best = null
    for (let j = 0; j < n; j++) {
      const i = s.buf[j],
        o = STRIDE * i
      if (s.K[i] === POST || s.K[i] === LIGHT || s.ref[i]?.hide) continue
      const x = p.x - D[o],
        z = p.z - D[o + 1],
        c = D[o + 2],
        sn = D[o + 3]
      const u = x * c - z * sn,
        v = x * sn + z * c
      const a = fx * c - fz * sn,
        b = fx * sn + fz * c,
        r = D[o + 6]
      const hw = D[o + 4] + r,
        hd = D[o + 5] + r
      if ((Math.abs(a) < 1e-6 && Math.abs(u) > hw) || (Math.abs(b) < 1e-6 && Math.abs(v) > hd)) continue
      const du = Math.abs(a) > 1e-6 ? (-Math.sign(a) * hw - u) / a : -Infinity
      const dv = Math.abs(b) > 1e-6 ? (-Math.sign(b) * hd - v) / b : -Infinity
      const near = Math.max(du, dv)
      if (near < 0 || near > reach || (best && best.near <= near)) continue
      const far = Math.min(
        du === -Infinity ? Infinity : du + (2 * hw) / Math.abs(a),
        dv === -Infinity ? Infinity : dv + (2 * hd) / Math.abs(b)
      )
      if (near > far) continue
      const sl = D[o + 9] * clamp(u + a * near, -hw, hw)
      const top = D[o + 8] + sl
      if (D[o + 7] + sl > p.y + 1.65 || top < p.y + 0.36) continue
      const nx = du > dv ? -Math.sign(a) * c : -Math.sign(b) * sn
      const nz = du > dv ? Math.sign(a) * sn : -Math.sign(b) * c
      best = { id: i, near, far, top, nx, nz, x: p.x + near * fx, z: p.z + near * fz }
    }
    return best
  }
}
