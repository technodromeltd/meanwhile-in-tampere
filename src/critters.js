// A hare on the grass in the dusk and squirrels under old trees by day: few, small, and gone when one comes close. Drawn in the material of the birds (life.js),
// two small meshes. White hares in winter.
import * as THREE from 'three'
import { U } from './shared.js'
const { sin, cos, atan2, hypot, max, min, abs, PI, floor } = Math,
  TAU = PI * 2,
  R = Math.random,
  wrap = (a) => a - Math.round(a / TAU) * TAU
const blob = (o, x, y, z, rx, ry, rz, c, low = c, tilt = 0, n = 9, m = 6) => {
  const g = new THREE.SphereGeometry(1, n, m).toNonIndexed(),
    p = g.attributes.position,
    ct = cos(tilt),
    st = sin(tilt)
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      d = p.getZ(i),
      Y = b * ry,
      Z = d * rz
    o.P.push(x + a * rx, y + Y * ct + Z * st, z + Z * ct - Y * st)
    const N = [a / rx, (b / ry) * ct + (d / rz) * st, (d / rz) * ct - (b / ry) * st],
      l = hypot(...N) || 1
    o.N.push(N[0] / l, N[1] / l, N[2] / l)
    const k = b > -0.25 ? c : low,
      f = 0.88 + 0.24 * abs(sin(a * 31 + d * 17 + b * 11))
    o.C.push(k[0] * f, k[1] * f, k[2] * f)
  }
}
const geo = (f) => {
  const o = { P: [], N: [], C: [] }
  f(o)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.N, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.C, 3))
  g.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(o.P.length / 3), 1))
  return g
}
const EYE = [0.01, 0.01, 0.01]
const hare = (c, w) =>
  geo((o) => {
    blob(o, 0, 0.17, -0.03, 0.085, 0.105, 0.2, c, w, 0.12)
    blob(o, 0, 0.16, -0.14, 0.095, 0.12, 0.115, c, w)
    blob(o, 0, 0.26, 0.16, 0.05, 0.062, 0.09, c, w, -0.3)
    blob(o, 0, 0.3, 0.22, 0.046, 0.05, 0.068, c, w)
    for (const s of [-1, 1]) {
      blob(o, s * 0.026, 0.425, 0.165, 0.016, 0.095, 0.03, c, c, -0.35)
      blob(o, s * 0.026, 0.5, 0.139, 0.014, 0.022, 0.022, EYE, EYE, -0.35, 6, 4)
      blob(o, s * 0.043, 0.315, 0.245, 0.008, 0.011, 0.011, EYE, EYE, 0, 6, 4)
      blob(o, s * 0.05, 0.05, 0.12, 0.022, 0.062, 0.03, c, w)
      blob(o, s * 0.075, 0.035, -0.1, 0.028, 0.035, 0.1, c, w)
    }
    blob(o, 0, 0.16, -0.255, 0.035, 0.045, 0.035, [0.6, 0.58, 0.54])
  })
const squirrel = (c, w) =>
  geo((o) => {
    blob(o, 0, 0.085, 0, 0.036, 0.05, 0.075, c, w, 0.5)
    blob(o, 0, 0.06, -0.035, 0.042, 0.046, 0.048, c, w)
    blob(o, 0, 0.145, 0.058, 0.026, 0.026, 0.036, c, w)
    for (const s of [-1, 1]) {
      blob(o, s * 0.015, 0.18, 0.046, 0.006, 0.02, 0.008, c, c, -0.2, 6, 4)
      blob(o, s * 0.022, 0.15, 0.07, 0.005, 0.006, 0.006, EYE, EYE, 0, 6, 4)
      blob(o, s * 0.022, 0.045, 0.055, 0.009, 0.03, 0.012, c, w)
      blob(o, s * 0.03, 0.012, 0.0, 0.012, 0.012, 0.035, c, w)
    }
    for (let i = 0; i < 15; i++) {
      const t = i / 14
      blob(
        o,
        0,
        0.04 + 0.17 * t,
        -0.08 - 0.04 * sin(t * 2.6) + 0.03 * t * t,
        0.017 + 0.017 * sin(t * PI),
        0.04,
        0.021 + 0.018 * sin(t * PI),
        c,
        c,
        0,
        7,
        5
      )
    }
  })
export class Critters {
  constructor(W, scene, mat) {
    this.W = W
    this.L = []
    this.t = 2
    this.o = new THREE.Matrix4()
    this.e = new THREE.Euler(0, 0, 0, 'YXZ')
    this.q = new THREE.Quaternion()
    this.v = new THREE.Vector3()
    this.one = new THREE.Vector3(1, 1, 1)
    this.g = {
      hare: [hare([0.15, 0.108, 0.066], [0.34, 0.31, 0.26]), hare([0.62, 0.63, 0.64], [0.66, 0.67, 0.68])],
      squirrel: [
        squirrel([0.118, 0.046, 0.019], [0.42, 0.38, 0.32]),
        squirrel([0.098, 0.068, 0.052], [0.42, 0.4, 0.37])
      ]
    }
    this.m = {}
    for (const k in this.g) {
      const zero = new THREE.InstancedBufferAttribute(new Float32Array(8), 2)
      for (const q of this.g[k]) q.setAttribute('iB', zero)
      const m = (this.m[k] = new THREE.InstancedMesh(this.g[k][0], mat, 4))
      m.count = 0
      m.visible = false
      m.frustumCulled = false
      m.name = k
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(m)
    }
  }
  ok(x, z, y0) {
    const W = this.W,
      w = W.water(x, z),
      y = W.ground(x, z, y0 === undefined ? 1e4 : y0 + 0.6)
    return w > -90 && w > y - 0.05
      ? null
      : W.inside?.(x, z, y + 0.2) || W.street?.(x, z, 1.5) || (y0 !== undefined && abs(y - y0) > 0.7)
        ? null
        : y
  }
  // grass, meadow or field: a hare; the foot of a tall tree: a squirrel
  open(x, z) {
    const F = window.G?.flora,
      s = F?.soil?.(x, z) ?? 0
    return (s > 0.2 && s < 0.45) || (F?.lawn?.(x, z) ?? 0) > 0.8
  }
  spawn(p, dusk) {
    const n = (k) => this.L.filter((c) => c.k === k).length
    if (dusk && n('hare') < 2) {
      for (let i = 0; i < 6; i++) {
        const a = R() * TAU,
          d = 24 + 34 * R(),
          x = p.x + cos(a) * d,
          z = p.z + sin(a) * d
        if (!this.open(x, z) || !this.open(x + 6, z) || !this.open(x, z + 6)) continue
        const y = this.ok(x, z)
        if (y === null || abs(y - p.y) > 14) continue
        this.L.push({ k: 'hare', x, y, z, a: R() * TAU, t: 1 + 4 * R(), n: 0, f: 0 })
        break
      }
    }
    if (!dusk && n('squirrel') < 2 && R() < 0.5) {
      const T = window.G?.trees3d
      if (T?.state !== 'ready') return
      const A = T.A,
        S = []
      for (const c of T.cells) {
        if (c.x0 > p.x + 34 || c.x1 < p.x - 34 || c.z0 > p.z + 34 || c.z1 < p.z - 34) continue
        for (let i = c.a; i < c.b && S.length < 60; i++) {
          const x = A[i * 8],
            z = A[i * 8 + 2],
            d = hypot(x - p.x, z - p.z)
          if (T.H[i] > 11 && T.V[i] < 16 && d > 12 && d < 34) S.push([x, z, T.H[i]])
        }
      }
      if (S.length < 5) return
      const [x, z, h] = S[floor(R() * S.length)],
        a = R() * TAU,
        r = 0.7 + R(),
        y = this.ok(x + cos(a) * r, z + sin(a) * r)
      if (y !== null)
        this.L.push({
          k: 'squirrel',
          tx: x,
          tz: z,
          h,
          x: x + cos(a) * r,
          y,
          z: z + sin(a) * r,
          a: R() * TAU,
          t: 1 + 2 * R(),
          n: 0,
          f: 0
        })
    }
  }
  update(dt, p, S) {
    const nt = U.uNight.value,
      dusk = nt > 0.1 && nt < 0.97 && !(S.speed > 6)
    if ((this.t -= dt) < 0) {
      this.t = 1.6
      this.L = this.L.filter((c) => {
        const d = hypot(c.x - p.x, c.z - p.z)
        return !c.gone && d < 95 && ((c.k === 'hare') === nt > 0.08 || d < 40)
      })
      if (p.y - this.W.ground(p.x, p.z) < 12) this.spawn(p, dusk)
    }
    const N = { hare: 0, squirrel: 0 }
    for (const c of this.L) {
      if (c.gone) continue
      const H = c.k === 'hare',
        dx = p.x - c.x,
        dz = p.z - c.z,
        d = hypot(dx, dz)
      let pitch = 0,
        up = 0
      if (c.climb !== undefined) {
        c.climb += dt * 2.6
        const h = c.climb,
          a = c.ca + h * 0.9,
          r = 0.24
        c.x = c.tx + cos(a) * r
        c.z = c.tz + sin(a) * r
        c.a = atan2(c.tx - c.x, c.tz - c.z)
        up = h
        pitch = -1.45
        if (h > min(9, c.h * 0.6)) c.gone = true
      } else if (c.n > 0) {
        // in a hop
        const run = c.run > 0,
          T = run ? (H ? 0.26 : 0.17) : H ? 0.36 : 0.24,
          l = run ? (H ? 2.1 : 0.75) : H ? 0.55 : 0.28
        c.f += dt / T
        const x = c.x + (sin(c.a) * l * dt) / T,
          z = c.z + (cos(c.a) * l * dt) / T,
          y = this.ok(x, z, c.y)
        if (y === null) {
          c.a += 1.7
          c.f = 1
        } else {
          c.x = x
          c.z = z
          c.y += (y - c.y) * min(1, dt * 14)
        }
        if (c.f >= 1) {
          c.f = 0
          c.n--
          c.run--
          if (c.k === 'squirrel' && c.run > 0 && c.tree) {
            c.a = atan2(c.tx - c.x, c.tz - c.z)
            if (hypot(c.tx - c.x, c.tz - c.z) < 0.75) {
              c.climb = 0
              c.ca = atan2(c.z - c.tz, c.x - c.tx)
            }
          } else if (!c.run && R() < 0.5) c.a += (R() - 0.5) * 1.3
        }
        up = sin(c.f * PI) * (run ? (H ? 0.3 : 0.13) : H ? 0.13 : 0.07)
        pitch = -cos(c.f * PI) * (run ? 0.42 : 0.28)
      } else {
        c.t -= dt
        pitch = c.sit ? 0 : 0.1 + 0.05 * sin((c.ph = (c.ph || 0) + dt * 5))
        if (c.t < 0) {
          c.sit = R() < 0.4
          c.t = 0.8 + R() * (H ? 5 : 2.4)
          if (R() < 0.7) {
            c.n = 1 + floor(R() * 4)
            c.run = 0
            c.f = 0
            if (!H && hypot(c.tx - c.x, c.tz - c.z) > 6) c.a = atan2(c.tx - c.x, c.tz - c.z)
            else c.a += (R() - 0.5) * 1.8
          }
        }
      }
      if (c.climb === undefined && d < (H ? 13 : 7) && !(c.run > 0)) {
        c.n = H ? 26 : 30
        c.run = c.n
        c.f = 0
        if (H) c.a = atan2(-dx, -dz) + (R() - 0.5) * 0.8
        else {
          c.tree = true
          c.a = atan2(c.tx - c.x, c.tz - c.z)
        }
      }
      if (H && c.run > 0 && c.f === 0 && R() < 0.25) c.a += (R() - 0.5) * 1.1
      const M = this.m[c.k]
      if (N[c.k] >= 4) continue
      this.e.set(pitch, c.a, 0)
      this.q.setFromEuler(this.e)
      this.o.compose(this.v.set(c.x, c.y + up, c.z), this.q, this.one)
      this.o.toArray(M.instanceMatrix.array, N[c.k]++ * 16)
    }
    for (const k in this.m) {
      const M = this.m[k],
        g = this.g[k][U.uSnow.value > 0.5 ? 1 : 0]
      if (M.geometry !== g) M.geometry = g
      M.count = N[k]
      M.visible = N[k] > 0
      if (N[k]) M.instanceMatrix.needsUpdate = true
    }
  }
}
