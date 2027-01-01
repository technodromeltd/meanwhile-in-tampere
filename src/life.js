import * as THREE from 'three'
import { QUAL } from './quality.js'
import { U } from './shared.js'
import { yards } from './yards.js'
import { Critters } from './critters.js'
// Birds: gulls over Laukontori and the rapids, pigeons on the squares, jackdaws and magpies in ordinary streets and yards, ducks on the river.
// One small mesh a kind with wings that the vertex shader beats or folds; up to 150 birds near the player, moved here, four draw calls at most.
const LOW = QUAL.low,
  { sin, cos, atan2, hypot, max, min, abs, PI, floor } = Math,
  TAU = PI * 2
let sd = 3301
const rnd = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
  wrap = (a) => a - Math.round(a / TAU) * TAU
const C = (r, g, b) => [r, g, b],
  WHITE = C(0.78, 0.78, 0.76),
  PEARL = C(0.42, 0.45, 0.49),
  BLACK = C(0.016, 0.016, 0.02)
// body length, half span, colours: body, back, head, wing, wing tip, beak, legs, tail; belly height of the standing bird
const KIND = {
  gull: {
    l: 0.42,
    s: 0.6,
    h: 0.13,
    c: {
      body: WHITE,
      back: PEARL,
      head: WHITE,
      wing: PEARL,
      tip: BLACK,
      beak: C(0.75, 0.42, 0.04),
      leg: C(0.55, 0.36, 0.1),
      tail: WHITE
    }
  },
  dove: {
    l: 0.31,
    s: 0.33,
    h: 0.075,
    c: {
      body: C(0.16, 0.18, 0.21),
      back: C(0.24, 0.27, 0.3),
      head: C(0.05, 0.085, 0.09),
      wing: C(0.27, 0.3, 0.33),
      tip: C(0.07, 0.08, 0.09),
      beak: C(0.05, 0.05, 0.05),
      leg: C(0.42, 0.09, 0.06),
      tail: C(0.13, 0.15, 0.17)
    }
  },
  daw: {
    l: 0.33,
    s: 0.35,
    h: 0.09,
    c: {
      body: C(0.03, 0.031, 0.036),
      back: C(0.02, 0.021, 0.026),
      head: C(0.1, 0.105, 0.115),
      wing: C(0.018, 0.019, 0.025),
      tip: BLACK,
      beak: BLACK,
      leg: BLACK,
      tail: BLACK
    }
  },
  duck: {
    l: 0.5,
    s: 0.44,
    h: 0.02,
    c: {
      body: C(0.36, 0.34, 0.31),
      back: C(0.14, 0.105, 0.08),
      head: C(0.012, 0.075, 0.035),
      wing: C(0.2, 0.17, 0.14),
      tip: C(0.06, 0.05, 0.05),
      beak: C(0.52, 0.42, 0.06),
      leg: C(0.6, 0.2, 0.02),
      tail: WHITE
    }
  },
  crow: {
    l: 0.47,
    s: 0.48,
    h: 0.11,
    c: {
      body: C(0.23, 0.23, 0.225),
      back: C(0.25, 0.25, 0.245),
      head: C(0.014, 0.014, 0.018),
      wing: C(0.02, 0.02, 0.026),
      tip: BLACK,
      beak: BLACK,
      leg: BLACK,
      tail: BLACK
    }
  },
  swan: {
    l: 1.12,
    s: 1.05,
    h: 0.0,
    neck: true,
    c: {
      body: C(0.8, 0.8, 0.78),
      back: C(0.84, 0.84, 0.82),
      head: C(0.8, 0.79, 0.74),
      wing: C(0.82, 0.82, 0.8),
      tip: C(0.82, 0.82, 0.8),
      beak: C(0.75, 0.5, 0.03),
      leg: BLACK,
      tail: WHITE
    }
  }
}
function shape({ l, s, h, c, neck }) {
  const P = [],
    K = [],
    N = [],
    A = [],
    tri = (a, b, d, col, w = [0, 0, 0]) => {
      const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),
        v = new THREE.Vector3(...d).sub(new THREE.Vector3(...a)),
        n = u.cross(v).normalize()
      ;[a, b, d].forEach((q, i) => {
        P.push(...q)
        K.push(...col)
        N.push(n.x, n.y, n.z)
        A.push(w[i])
      })
    }
  const blob = (x, y, z, rx, ry, rz, top, low, n = 8, m = 5, tilt = 0) => {
    const g = new THREE.SphereGeometry(1, n, m).toNonIndexed(),
      p = g.attributes.position,
      q = []
    const ct = cos(tilt),
      st = sin(tilt)
    for (let i = 0; i < p.count; i++) {
      let X = p.getX(i) * rx,
        Y = p.getY(i) * ry,
        Z = p.getZ(i) * rz
      if (Z < 0) {
        X *= 1 + (Z / rz) * 0.45
        Y *= 1 + (Z / rz) * 0.45
      }
      q.push([x + X, y + Y * ct + Z * st, z + Z * ct - Y * st, p.getX(i) / rx, p.getY(i) / ry, p.getZ(i) / rz])
    }
    for (const v of q) {
      P.push(v[0], v[1], v[2])
      const L = hypot(v[3], v[4], v[5]) || 1
      N.push(v[3] / L, v[4] / L, v[5] / L)
      K.push(...(v[4] > 0 ? top : low))
      A.push(0)
    }
  }
  const y = h + l * 0.2
  blob(0, y, 0, l * 0.17, l * 0.19, l * 0.4, c.back, c.body, 8, 6, 0.12)
  const headStart = A.length
  if (neck)
    for (let i = 0; i < 20; i++) {
      const t = i / 19
      blob(
        0,
        y + 0.02 + 0.6 * t,
        l * 0.36 + 0.1 * sin(t * 5.2) + 0.05 * t,
        0.06 - 0.024 * t,
        0.075,
        0.06 - 0.024 * t,
        c.head,
        c.head,
        7,
        4
      )
    }
  else {
    blob(0, y + l * 0.23, l * 0.36, l * 0.105, l * 0.115, l * 0.13, c.head, c.head, 7, 5)
    blob(0, y + l * 0.12, l * 0.28, l * 0.1, l * 0.14, l * 0.13, c.head === WHITE ? WHITE : c.body, c.body, 6, 4)
  }
  if (neck) blob(0, y + 0.655, l * 0.36 + 0.03, 0.042, 0.045, 0.085, c.head, c.head, 7, 5)
  const by = neck ? y + 0.65 : y + l * 0.22,
    bz = neck ? l * 0.36 + 0.1 : l * 0.47,
    bw = l * 0.035 * (neck ? 0.6 : 1),
    bl = neck ? 0.11 : l * 0.15
  tri([-bw, by, bz], [bw, by, bz], [0, by - bw * 0.5, bz + bl], c.beak)
  tri([bw, by, bz], [0, by - bw * 1.6, bz], [0, by - bw * 0.5, bz + bl], c.beak)
  tri([0, by - bw * 1.6, bz], [-bw, by, bz], [0, by - bw * 0.5, bz + bl], c.beak)
  const eye = neck ? 0.008 : l * 0.021
  for (const side of [-1, 1]) {
    const ex = side * (neck ? 0.039 : l * 0.097),
      ey = by + eye,
      ez = bz - (neck ? 0.05 : l * 0.076)
    blob(ex, ey, ez, eye * 0.62, eye, eye, c.leg, c.leg, 6, 4)
    blob(ex + side * eye * 0.35, ey, ez, eye * 0.55, eye * 0.72, eye * 0.72, BLACK, BLACK, 6, 4)
    blob(
      ex + side * eye * 0.82,
      ey + eye * 0.22,
      ez + eye * 0.14,
      eye * 0.18,
      eye * 0.18,
      eye * 0.18,
      WHITE,
      WHITE,
      4,
      3
    )
  }
  if (!neck) A.fill(2, headStart)
  if (c === KIND.dove.c)
    blob(0, y + l * 0.155, l * 0.3, l * 0.113, l * 0.071, l * 0.126, C(0.043, 0.16, 0.13), C(0.12, 0.06, 0.135), 9, 5)
  const tz = -l * 0.34
  for (const f of [1, -1]) {
    const a = [-l * 0.05, y + 0.01, tz],
      b = [l * 0.05, y + 0.01, tz],
      d = [l * 0.1, y - 0.005, tz - l * 0.3],
      e = [-l * 0.1, y - 0.005, tz - l * 0.3]
    f > 0 ? (tri(a, b, d, c.tail), tri(a, d, e, c.tail)) : (tri(a, d, b, c.tail), tri(a, e, d, c.tail))
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.035 * l,
      z = -l * (0.69 - 0.005 * i * i)
    tri([0, y, tz], [x - 0.027 * l, y, z], [x + 0.027 * l, y, z], i % 2 ? c.tail : c.tip)
  }
  // Round shanks remain visible in profile. The two feet have opposite stride phases.
  if (h > 0.03)
    for (const side of [-1, 1]) {
      const leg = A.length,
        x = side * l * 0.075
      blob(x, h * 0.6, 0, l * 0.012, h * 0.62, l * 0.013, c.leg, c.leg, 5, 4)
      for (const toe of [-1, 0, 1]) {
        const z = toe === 0 ? 0.135 : 0.096
        tri(
          [x - l * 0.016, 0.004, -0.012 * l],
          [x + toe * l * 0.068, 0.004, z * l],
          [x + l * 0.016, 0.004, -0.012 * l],
          c.leg
        )
      }
      A.fill(3 * side, leg)
    }
  // wings: root, wrist, tip; aW = share of the span with the side as its sign
  const ro = l * 0.1,
    wy = y + l * 0.1
  for (const x of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const t = 0.52 + i * 0.06,
        base = x * (ro + (t - 0.12) * s),
        tip = x * (ro + t * s)
      const a = [base, wy, 0.03 * l],
        b = [tip, wy - 0.012 * l, -(0.25 - i * 0.014) * l],
        d = [tip + x * s * 0.058, wy - 0.015 * l, b[2] + 0.012 * l]
      const color = i % 2 ? c.tip : c.tail
      tri(a, b, d, color, [x * (t - 0.12), x * t, x * (t + 0.058)])
      tri(a, d, b, color, [x * (t - 0.12), x * (t + 0.058), x * t])
    }
    const V = [
      [0, 0.16, -0.24],
      [0.45, 0.27, -0.13],
      [0.78, 0.14, -0.13],
      [1, -0.08, -0.12]
    ]
    for (let i = 0; i < 3; i++) {
      const [t0, f0, b0] = V[i],
        [t1, f1, b1] = V[i + 1],
        a = [x * (ro + t0 * s), wy, f0 * l],
        b = [x * (ro + t0 * s), wy, b0 * l],
        d = [x * (ro + t1 * s), wy, b1 * l],
        e = [x * (ro + t1 * s), wy, f1 * l],
        k = i > 1 ? c.tip : c.wing,
        q0 = x * (t0 + 0.001),
        q1 = x * t1
      for (const f of [1, -1])
        f * x > 0
          ? (tri(a, d, b, k, [q0, q1, q0]), tri(a, e, d, k, [q0, q1, q1]))
          : (tri(a, b, d, k, [q0, q0, q1]), tri(a, d, e, k, [q0, q1, q1]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3))
  g.setAttribute('aW', new THREE.Float32BufferAttribute(A, 1))
  return g
}
// flocks of known places: x, z, radius, kind, number, flying share
const FLOCK = [
  [-91, 412, 30, 'gull', 18, 0.6],
  [-20, 440, 45, 'gull', 12, 0.8],
  [-75, 384, 12, 'gull', 6, 0],
  [-90, 392, 14, 'dove', 9, 0],
  [-96, 60, 24, 'dove', 16, 0.1],
  [-70, 95, 14, 'dove', 8, 0],
  [735, -110, 26, 'dove', 14, 0],
  [690, -96, 16, 'dove', 9, 0],
  [600, 20, 16, 'dove', 9, 0]
]
export class Birds {
  constructor(scene, W) {
    this.W = W
    this.scene = scene
    this.b = []
    this.cells = new Map()
    this.t = 0
    this.m = {}
    this.o = new THREE.Matrix4()
    this.e = new THREE.Euler(0, 0, 0, 'YXZ')
    this.q = new THREE.Quaternion()
    this.v = new THREE.Vector3()
    this.one = new THREE.Vector3(1, 1, 1)
    this.done = new Set()
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true })
    mat.customProgramCacheKey = () => 'bird'
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aW; attribute vec4 iB;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
 if(abs(aW)==3.){
   float stride=sign(aW)*(iB.w>1.?0.:iB.w)*max(0.,1.-position.y/(iB.z*.26));
   transformed.y+=iB.z*(.21*(1.-iB.y)+.062*max(0.,stride));
   transformed.z+=iB.z*(.14*stride-.21*(1.-iB.y));
 }else if(aW==2.){
   transformed.y-=iB.z*.40*max(0.,iB.w-1.);
   transformed.z+=iB.z*(.14*max(0.,iB.w-1.)+.033*(iB.w>1.?0.:iB.w));
 }else if(aW!=0.){ float t_=abs(aW), s_=sign(aW), r_=abs(position.x), k_=iB.x*(1.-.23*t_)-.21*t_*t_*max(0.,-iB.x); vec3 f_=vec3(s_*r_*cos(k_),position.y+r_*sin(k_)-.12*t_*t_*r_,position.z); vec3 g_=vec3(s_*iB.z*(.18-.10*t_*t_),position.y-iB.z*(.095+.04*t_),position.z*.76+iB.z*(.10-.51*t_)); transformed=mix(f_,g_,iB.y); }`
        )
    }
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    depth.onBeforeCompile = mat.onBeforeCompile
    depth.customProgramCacheKey = () => 'bird-wings'
    this.cap = LOW ? 24 : 64
    for (const k in KIND) {
      const m = new THREE.InstancedMesh(shape(KIND[k]), mat, this.cap)
      m.count = 0
      m.visible = false
      m.frustumCulled = false
      m.name = 'bird_' + k
      m.receiveShadow = true
      m.castShadow = !LOW
      m.customDepthMaterial = depth
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4)
      a.setUsage(THREE.DynamicDrawUsage)
      m.geometry.setAttribute('iB', a)
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      scene.add(m)
      this.m[k] = { m, a, l: [] }
    }
    if (!LOW) this.cr = new Critters(W, scene, mat)
    this.roads = new Map()
    for (const r of W.meta.roads)
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [ax, az, bx, bz] = r.p.slice(i, i + 4),
          n = Math.ceil(hypot(bx - ax, bz - az) / 6) || 1
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n,
            z = az + ((bz - az) * k) / n,
            q = floor(x / 16) + ',' + floor(z / 16)
          ;(this.roads.get(q) || this.roads.set(q, []).get(q)).push([x, z, r.w / 2])
        }
      }
  }
  street(x, z, m = 1) {
    const u = floor(x / 16),
      v = floor(z / 16)
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const r of this.roads.get(u + i + ',' + (v + j)) || [])
          if (hypot(r[0] - x, r[1] - z) < r[2] + m) return true
    return !!this.W.street?.(x, z, m)
  }
  wet(x, z) {
    const w = this.W.water(x, z)
    return w > -90 && w > this.W.ground(x, z) - 0.05 ? w : null
  }
  land(x, z, r, water) {
    for (let k = 0; k < 14; k++) {
      const a = rnd() * TAU,
        d = Math.sqrt(rnd()) * r,
        X = x + cos(a) * d,
        Z = z + sin(a) * d,
        w = this.wet(X, Z)
      if (water) {
        if (w !== null) return [X, w, Z]
        continue
      }
      if (w !== null || this.street(X, Z)) continue
      const y = this.W.ground(X, Z, 1e4)
      if (this.W.inside(X, Z, y + 0.3) || abs(this.W.ground(X + 1, Z, y) - y) > 0.35) continue
      return [X, y, Z]
    }
    return null
  }
  flock(x, z, r, k, n, fly) {
    if (LOW) n = Math.ceil(n / 2)
    const F = { x, z, r, k, n: 0 }
    for (let i = 0; i < n; i++) {
      const up = rnd() < fly,
        water = k === 'duck' || k === 'swan' || (k === 'gull' && !up && rnd() < 0.4),
        q = up ? [x, 0, z] : this.land(x, z, r, water)
      if (!q) continue
      const y0 = max(this.W.ground(x, z), this.wet(x, z) ?? -1e4)
      F.n++
      this.b.push({
        k,
        F,
        s: 0.92 + rnd() * 0.16,
        x: q[0],
        y: up ? y0 + 6 + rnd() * 9 : q[1],
        z: q[2],
        a: rnd() * TAU,
        st: up ? 2 : 0,
        soar: up,
        water,
        t: rnd() * 6,
        ph: rnd() * TAU,
        r: 9 + rnd() * r * 0.7,
        w: rnd() < 0.5 ? 1 : -1,
        y0,
        p: 0,
        bank: 0,
        f: up ? 0 : 1,
        v: 0,
        sp: 1,
        h: 4.5 + rnd() * rnd() * 16
      })
    }
  }
  cell(i, j) {
    // an ordinary place: now and then a few jackdaws, a pair of magpies or pigeons on the ground; on the river ducks and a gull
    const k = i + ',' + j
    if (this.cells.has(k)) return
    const co = this.W.core?.(i * 70 + 35, j * 70 + 35) ?? true
    this.cells.set(k, co ? 1 : 2)
    sd = 1 + (abs((i * 73856093) ^ (j * 19349663)) % 2147483000)
    for (let n = 0; n < 5; n++) rnd()
    const x = (i + 0.2 + rnd() * 0.6) * 70,
      z = (j + 0.2 + rnd() * 0.6) * 70,
      w = this.wet(x, z),
      M = this.W.meta
    if (co ? x < M.x0 + 40 || z < M.z0 + 40 || x > M.x0 + 3800 || z > M.z0 + 3030 : !this.W.open?.(x, z)) return
    if (!co) this.shore(i, j)
    if (w !== null && !co) {
      if (rnd() < 0.22) this.flock(x, z, 26, 'gull', 2 + floor(rnd() * 3), 0.7)
      return
    }
    if (w !== null) {
      if (rnd() < 0.5) this.flock(x, z, 9, 'duck', 2 + floor(rnd() * 6), 0)
      if (rnd() < 0.5) this.flock(x, z, 26, 'gull', 2 + floor(rnd() * 4), 0.75)
      return
    }
    if (!co) {
      this.wild(x, z)
      return
    }
    if (rnd() < 0.62) this.flock(x, z, 7, rnd() < 0.7 ? 'daw' : 'dove', 2 + floor(rnd() * 6), 0.06)
  }
  // outside the centre: ducks and now and then a pair of swans keep to the shore, where reeds stand rather than elsewhere; crows and jackdaws walk on fields and lawns, hardly a bird on the floor of a wood
  shore(i, j) {
    for (let n = 0; n < 7; n++) {
      const x = (i + rnd()) * 70,
        z = (j + rnd()) * 70
      if (
        this.wet(x, z) === null ||
        ![
          [16, 0],
          [-16, 0],
          [0, 16],
          [0, -16]
        ].some(([a, b]) => this.wet(x + a, z + b) === null)
      )
        continue
      const e = window.G?.outer?.nature?.reedy?.(x, z) || 0,
        q = rnd()
      if (q < 0.1 + 0.25 * e) this.flock(x, z, 12, 'swan', 2, 0)
      else if (q < 0.55 + 0.2 * e) this.flock(x, z, 9, 'duck', 2 + floor(rnd() * 6), 0)
      return
    }
  }
  wild(x, z) {
    const f = window.G?.flora?.soil?.(x, z) ?? 0,
      q = rnd(),
      c = window.G?.outer?.nature?.at?.(x, z)?.code
    if (c >= 4 && c <= 6) return
    /* the corn stands high */ if (f > 0.55) {
      if (q < 0.07) this.flock(x, z, 7, 'crow', 1 + floor(rnd() * 2), 0)
      return
    }
    if (f > 0.2) {
      if (q < 0.3) this.flock(x, z, 14, 'crow', 2 + floor(rnd() * 4), 0.1)
      else if (q < 0.44) this.flock(x, z, 12, 'daw', 4 + floor(rnd() * 6), 0.1)
      else if (q < 0.52) this.flock(x, z, 16, 'gull', 5 + floor(rnd() * 7), 0.2)
      return
    }
    if (q < 0.16) this.flock(x, z, 8, 'crow', 1 + floor(rnd() * 3), 0.05)
    else if (q < 0.42) this.flock(x, z, 7, 'daw', 2 + floor(rnd() * 5), 0.06)
    else if (q < 0.54) this.flock(x, z, 7, 'dove', 2 + floor(rnd() * 4), 0.06)
  }
  // gulls hang behind a boat that is under way
  trail(S, p) {
    const B = S.boat,
      on = B && B.v > 1.2 && !S.snow && hypot(B.x - p.x, B.z - p.z) < 330
    if (!on) {
      if (this.tail) {
        this.b = this.b.filter((b) => b.F !== this.tail)
        this.tail = null
      }
      return
    }
    const l_ = (this.bp ||= [B.x, B.z, 0, 1]),
      ex = B.x - l_[0],
      ez = B.z - l_[1],
      el = hypot(ex, ez)
    if (el > 0.02) {
      l_[0] = B.x
      l_[1] = B.z
      l_[2] = ex / el
      l_[3] = ez / el
    }
    const x = B.x - l_[2] * 13,
      z = B.z - l_[3] * 13
    if (!this.tail) {
      const n = this.b.length
      this.flock(x, z, 12, 'gull', 6, 1)
      this.tail = this.b[n]?.F || null
      for (const b of this.b.slice(n)) {
        b.r = 3 + 6 * rnd()
        b.h = 1.5 + 5 * rnd()
      }
    } else {
      const dx = x - this.tail.x,
        dz = z - this.tail.z
      if (hypot(dx, dz) > 60) {
        this.b = this.b.filter((b) => b.F !== this.tail)
        this.tail = null
        return
      }
      this.tail.x = x
      this.tail.z = z
      for (const b of this.b)
        if (b.F === this.tail) {
          b.x += dx
          b.z += dz
        }
    }
  }
  offer(S) {
    if (!S.on || S.speed > 2 || S.time < this.nextFeed || S.pitch > 0.3) return null
    const W = this.W,
      p = S.p,
      sx = sin(S.yaw),
      sz = cos(S.yaw)
    const x = p.x - sx * 3.4,
      z = p.z - sz * 3.4
    const group = this.near?.filter(
      (b) =>
        (b.k === 'dove' || b.k === 'gull' || b.k === 'daw') &&
        !b.water &&
        !b.tail &&
        hypot(b.x - x, b.z - z) < 14 &&
        abs(b.y - p.y) < 16
    )
    if (!group?.length || this.street(x, z, 0.8)) return null
    const y = W.ground(x, z, p.y)
    if (abs(y - p.y) > 0.55 || this.wet(x, z) !== null) return null
    for (let d = 0.5; d <= 3.5; d += 0.5) if (W.inside(p.x - sx * d, p.z - sz * d, y + 0.4)) return null
    return { t: 'seed', s: 'scatter seeds for the birds', group, x, y, z }
  }

  scatter({ group, x, y, z }, S) {
    const from = S.p,
      W = this.W
    this.nextFeed = S.time + 18
    this.thrown = S.time
    this.from = [from.x + cos(S.yaw) * 0.25, from.y + 1.15, from.z - sin(S.yaw) * 0.25]
    if (!this.seeds) {
      this.seeds = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.026, 0),
        new THREE.MeshLambertMaterial({ color: 0xebbf73 }),
        24
      )
      this.seeds.frustumCulled = false
      this.scene.add(this.seeds)
    }
    this.grains = []
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4,
        d = 0.12 + rnd() * 0.8,
        X = x + sin(a) * d,
        Z = z + cos(a) * d
      this.grains.push([X, W.ground(X, Z, y) + 0.035, Z, 0.5 + rnd() * 0.24])
    }
    group.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))
    for (const [i, b] of group.slice(0, 7).entries()) {
      const a = i * 2.4,
        X = x + sin(a) * 0.76,
        Z = z + cos(a) * 0.76
      const Y = W.ground(X, Z, y)
      if (abs(Y - y) > 0.3 || W.inside(X, Z, Y + 0.2) || this.wet(X, Z) !== null) continue
      b.feed = { x: X, z: Z, end: S.time + 12 + rnd() * 5, start: S.time + rnd() * 0.65 }
      if (b.st || hypot(X - b.x, Z - b.z) > 6) {
        b.st = 3
        b.to = [X, Y, Z]
        b.y0 = Y
      }
    }
  }

  crumbs(time) {
    const t = time - this.thrown
    const m = this.seeds
    m.count = max(0, min(24, Math.ceil((15 - t) * 2)))
    m.visible = m.count > 0
    if (!m.visible || t > 1) return
    const [x, y, z] = this.from
    for (let i = 0; i < m.count; i++) {
      const [X, Y, Z, duration] = this.grains[i],
        u = min(1, t / duration)
      this.o.makeTranslation(x + (X - x) * u, y + (Y - y) * u + 1.9 * u * (1 - u), z + (Z - z) * u)
      m.setMatrixAt(i, this.o)
    }
    m.instanceMatrix.needsUpdate = true
  }

  update(dt, cam, S, folk, cars) {
    if (this.seeds) this.crumbs(S.time)
    if (!LOW) {
      this.trail(S, cam.position)
      this.cr?.update(min(0.05, dt), S.p && S.mode !== 'fly' ? S.p : cam.position, S)
    }
    const p = cam.position,
      R = LOW ? 90 : 170,
      snow = S.snow,
      night = U.uNight.value > 0.6
    this.tm = (this.tm || 0) + dt
    const T = this.tm
    const F = window.G?.crowd?.folk
    if (F?.still && F.on) {
      if (!this.yf) {
        this.yf = {}
        yards().then((Y) => (this.yf = new Yardfolk(this.W, Y, F)))
      }
      this.yf.update?.(dt, F, T)
    }
    if ((this.t -= dt) < 0 || this.snow !== snow) {
      this.snow = snow
      this.t = 0.5
      const u = floor(p.x / 70),
        v = floor(p.z / 70)
      let made = 0
      for (let i = -2; i < 3 && made < 2; i++)
        for (let j = -2; j < 3 && made < 2; j++)
          if (!this.cells.has(u + i + ',' + (v + j))) {
            this.cell(u + i, v + j)
            made++
          }
      for (const f of FLOCK)
        if (!this.done.has(f) && hypot(f[0] - p.x, f[1] - p.z) < 260) {
          this.done.add(f)
          this.flock(...f)
          break
        }
      if (this.b.length > 700) {
        for (const [k] of this.cells) {
          const [i, j] = k.split(',').map(Number)
          if (hypot(i * 70 + 35 - p.x, j * 70 + 35 - p.z) > 420) this.cells.delete(k)
        }
        this.b = this.b.filter((b) => {
          const f = hypot(b.x - p.x, b.z - p.z) < 420
          if (!f)
            this.done.forEach((q) => {
              if (q[0] === b.F.x && q[1] === b.F.z) this.done.delete(q)
            })
          return f
        })
      }
      this.near = this.b.filter(
        (b) =>
          (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.k === 'gull' && b.soar ? 2.2 : 1) * R * R &&
          !(snow && b.k === 'gull' && b.ph > 1.6) &&
          !(night && (b.k === 'dove' || b.k === 'daw' || b.k === 'crow')) &&
          !(snow && (b.water || b.k === 'duck' || b.k === 'swan'))
      )
      const run = (cars || []).filter((c) => c.v > 1.5 && hypot(c.x - p.x, c.z - p.z) < R)
      this.run = run
    }
    for (const k in this.m) this.m[k].l.length = 0
    for (const b of this.near || []) {
      const d = hypot(b.x - p.x, b.z - p.z)
      let flap = 0,
        pitch = 0
      if (b.feed && (S.time > b.feed.end || (d < 4 && S.speed > 2.6 && p.y - b.y < 4))) b.feed = null
      if (b.st === 0) {
        // on the ground or on the water
        if (b.water) {
          b.surface = this.wet(b.x, b.z) ?? b.surface ?? b.y
          b.y = b.surface
          b.y += sin(T * 1.3 + b.ph) * 0.008 - (b.k === 'duck' ? 0.05 : b.k === 'swan' ? 0.09 : 0.14)
          const dx = b.F.x - b.x,
            dz = b.F.z - b.z,
            far = hypot(dx, dz) > b.F.r
          b.t -= dt
          if (b.t < 0) {
            b.t = 2 + rnd() * 6
            b.go = far ? atan2(dx, dz) : b.a + (rnd() - 0.5) * 2.4
            b.v = rnd() < 0.7 ? 0.12 + rnd() * 0.3 : 0
          }
          b.a += wrap((b.go ?? b.a) - b.a) * min(1, dt * 0.8)
          const X = b.x + sin(b.a) * b.v * dt,
            Z = b.z + cos(b.a) * b.v * dt
          if (b.v && this.wet(X + sin(b.a), Z + cos(b.a)) !== null) {
            b.x = X
            b.z = Z
          } else if (b.v) {
            b.go = b.a + 2
            b.v *= 0.5
          }
        } else {
          b.t -= dt
          if (b.t < 0) {
            const q = rnd()
            b.act = q < 0.5 ? 1 : q < 0.8 ? 2 : 0
            b.t = b.act === 1 ? 0.7 + rnd() * 1.6 : b.act === 2 ? 0.4 + rnd() * 1.1 : 0.8 + rnd() * 3
            if (b.act === 2) {
              const dx = b.F.x - b.x,
                dz = b.F.z - b.z
              b.go = hypot(dx, dz) > b.F.r ? atan2(dx, dz) : b.a + (rnd() - 0.5) * 2.6
            }
          }
          if (b.feed && S.time >= b.feed.start) {
            const dx = b.feed.x - b.x,
              dz = b.feed.z - b.z
            b.act = hypot(dx, dz) > 0.22 ? 2 : 1
            if (b.act === 2) b.go = atan2(dx, dz)
            b.t = 0.25
          }
          if (b.act === 2) {
            b.a += wrap(b.go - b.a) * min(1, dt * 6)
            const v = (b.feed ? 0.93 : b.k === 'daw' ? 0.7 : 0.38) * dt,
              X = b.x + sin(b.a) * v,
              Z = b.z + cos(b.a) * v,
              y = this.W.ground(X, Z, b.y + 0.3)
            if (abs(y - b.y) < 0.1 && !this.W.inside(X, Z, y + 0.2)) {
              b.x = X
              b.z = Z
              b.y = y
            } else b.go += 1.5
            b.step = (b.step ?? b.ph) + v * 39
            pitch = sin(2 * b.step) * 0.035
          } else if (b.act === 1) pitch = 0.21 * max(0, sin(T * 7 + b.ph)) ** 2
          const lowDrone = S.mode === 'fly' && hypot(d, p.y - b.y) < 7
          let fear = S.mode === 'fly' ? lowDrone : d < (b.feed ? 1.25 : S.speed > 0.05 ? 4.2 : 1.8),
            fx = p.x,
            fz = p.z
          if (!fear)
            for (const c of this.run || [])
              if (hypot(c.x - b.x, c.z - b.z) < 5) {
                fear = 1
                fx = c.x
                fz = c.z
                break
              }
          if (fear || (!b.feed && b.F.up > T)) {
            b.feed = null
            if (fear) b.F.up = T + 0.6
            if (!b.wait) b.wait = rnd() * 0.45
            if ((b.wait -= dt) <= 0) {
              b.wait = 0
              b.st = 1
              b.t = 7 + rnd() * 8
              b.a = atan2(b.x - fx, b.z - fz) + (rnd() - 0.5) * 0.9
              b.v = 2
              b.y0 = b.y
              b.h = 7 + rnd() * 6
            }
          } else b.wait = 0
        }
        b.f = min(1, b.f + dt * 4)
      } else {
        // in the air: round the place, then down to a new spot of it
        b.f = max(0, b.f - dt * 6)
        b.t -= dt
        let tx,
          tz,
          ty,
          v = b.k === 'gull' ? 7.5 : 9.5
        if (b.st === 3) {
          tx = b.to[0]
          tz = b.to[2]
          const q = hypot(tx - b.x, tz - b.z)
          ty = b.to[1] + min(6, q * 0.42)
          v = min(v, 0.46 + q * 1.05)
          if (q < 0.5 && b.y < b.to[1] + 0.5) {
            b.st = 0
            b.soar = false
            b.x = tx
            b.y = b.to[1]
            b.z = tz
            b.t = 1
            b.bank = b.p = 0
            b.v = 0
            b.act = 0
            const M = this.m[b.k]
            if (M.l.length < this.cap) M.l.push([b, 0.1, 0, d])
            continue
          }
        } else {
          const a = atan2(b.x - b.F.x, b.z - b.F.z) + b.w * 0.7,
            r = b.r + 5 + sin(T * 0.13 + b.ph) * 6
          tx = b.F.x + sin(a) * r
          tz = b.F.z + cos(a) * r
          ty = b.y0 + b.h + sin(T * 0.31 + b.ph) * 2.2
          if (!b.soar && b.t < 0) {
            b.to = this.land(b.F.x, b.F.z, b.F.r, b.water)
            if (b.to && hypot(b.to[0] - p.x, b.to[2] - p.z) > 8) b.st = 3
            else b.t = 3
          }
        }
        const da = wrap(atan2(tx - b.x, tz - b.z) - b.a),
          tn = max(-1, min(1, da * 1.6)) * (b.st === 3 ? 3 : 1.5)
        b.a += tn * dt
        b.v += (v - b.v) * min(1, dt * (b.st === 3 ? 4 : 1.6))
        const vy = max(-3.2, min(3.4, (ty - b.y) * 0.9))
        b.y += vy * dt
        let X = b.x + sin(b.a) * b.v * dt,
          Z = b.z + cos(b.a) * b.v * dt
        if (b.st < 3 && this.W.inside(X + sin(b.a) * 3, Z + cos(b.a) * 3, b.y)) {
          b.y += 5 * dt
          b.y0 += 4 * dt
        }
        b.x = X
        b.z = Z
        b.bank += (-tn * 0.42 - b.bank) * min(1, dt * 3)
        pitch = -max(-0.35, min(0.55, vy * 0.13))
        const beat = b.k === 'gull' ? (vy > 0.4 || b.v < 5 ? 1 : max(0, sin(T * 0.6 + b.ph * 2)) ** 2) : 1
        b.wing =
          (b.wing ?? b.ph) +
          dt * (b.k === 'gull' ? 17 : b.k === 'duck' ? 42 : b.k === 'swan' ? 13 : 34) * (1 + 0.12 * Math.cos(b.ph))
        flap = 0.13 + sin(b.wing) * (b.k === 'gull' ? 0.62 : 0.85) * beat
      }
      const M = this.m[b.k]
      if (M.l.length < this.cap) M.l.push([b, flap, pitch, d])
    }
    for (const k in this.m) {
      const { m, a, l } = this.m[k]
      for (let i = 0; i < l.length; i++) {
        const [b, flap, pitch] = l[i]
        this.e.set(pitch, b.a, b.st ? b.bank : 0)
        this.q.setFromEuler(this.e)
        this.o.compose(this.v.set(b.x, b.y, b.z), this.q, this.one.setScalar(b.s))
        this.o.toArray(m.instanceMatrix.array, i * 16)
        a.setXYZW(
          i,
          flap,
          b.f,
          KIND[k].l,
          b.st || b.water ? 0 : b.act === 1 ? 1 + pitch * 4 : b.act === 2 ? sin(b.step || 0) : 0
        )
      }
      m.count = l.length
      m.visible = l.length > 0
      if (l.length) {
        m.instanceMatrix.needsUpdate = true
        a.needsUpdate = true
      }
    }
  }
}
// People of the yards (people3d.js draws them): at the bin shelters and letter boxes, on the benches of the tables, the men of the refuse lorry, children
// who stand in the sandboxes and playgrounds or run round them. Y: yards.json
export class Yardfolk {
  constructor(W, Y, F) {
    this.W = W
    this.run = []
    sd = 4477
    const add = (x, z, a, clip, o = {}) => {
        const y = W.ground(x, z, 1e4)
        if (W.inside(x, z, y + 0.5) || this.wet(x, z)) return null
        const c = { x, z, y: y + (o.dy || 0), a, clip, ph0: rnd() * 0.9, still: true, ...o }
        F.still.push(c)
        return c
      },
      loc = ([x, z, a], u, v) => [x + cos(a) * u + sin(a) * v, z - sin(a) * u + cos(a) * v],
      each = (k, p, f) => {
        for (const v of Y[k] || []) if (rnd() < p) f(v)
      },
      idle = () => ['wait', 'idle2', 'text', 'chat', 'call'][floor(rnd() * 5)]
    for (const k of ['shelter_a', 'shelter_b'])
      each(k, 0.22, (v) => add(...loc(v, (rnd() - 0.5) * 2, 1.9 + rnd()), v[2] + PI + rnd() - 0.5, 'wait', { day: 1 }))
    each('parcel', 0.8, (v) => add(...loc(v, 0.3, 1), v[2] + PI, 'text'))
    each('postbox', 0.4, (v) => add(...loc(v, 0.1, 0.8), v[2] + PI, 'wait'))
    each('charger', 0.3, (v) => add(...loc(v, -0.4, 1), v[2] + 2, 'text'))
    for (const k of ['shelter_a', 'carpet', 'board', 'bins', 'swing'])
      each(k, 0.16, (v) => {
        const [x, z] = loc(v, 3.4, 1.2),
          a = rnd() * TAU
        for (const s of [0, 1])
          add(x + sin(a + s * PI) * 0.55, z + cos(a + s * PI) * 0.55, a + s * PI, 'chat', { day: 1 })
      })
    each('table', 0.42, (v) => {
      for (const s of [1, -1])
        for (const u of [-0.42, 0.4])
          if (rnd() < 0.55)
            add(...loc(v, u, s * 0.74), v[2] + (s > 0 ? 0 : PI), 'sit', { dy: 0.02, bench: true, day: 1, in: true })
    })
    each('swing', 0.3, (v) => {
      for (const s of [1, -1])
        if (rnd() < 0.7)
          add(...loc(v, (rnd() - 0.5) * 0.6, s * 0.6), v[2] + (s > 0 ? 0 : PI), 'sit', {
            dy: 0.03,
            bench: true,
            day: 1,
            child: rnd() < 0.5
          })
    })
    for (const v of Y.lorry || []) {
      add(...loc(v, 1.75, -4.6), v[2] - 2, 'wait', { vis: 1, ph0: 0.01, day: 1 })
      add(...loc(v, -1.9, -5.4), v[2] + 0.6, 'idle2', { vis: 1, ph0: 0.02, day: 1 })
    }
    const kids = (x, z, r, n, rn) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU,
          d = r * (0.25 + rnd() * 0.75)
        add(x + cos(a) * d, z + sin(a) * d, rnd() * TAU, rnd() < 0.6 ? 'idle2' : 'chat', { child: 1, day: 1 })
      }
      for (let i = 0; i < rn; i++) {
        const c = add(x + r, z, 0, 'jog', { child: 1, day: 1, in: true })
        if (c) {
          c.run = { x, z, r: r * (0.6 + rnd() * 0.5), w: rnd() < 0.5 ? 1 : -1, a: rnd() * TAU }
          this.run.push(c)
        }
      }
    }
    each('sand', 0.45, (v) => kids(v[0], v[1], 1.7, 1 + floor(rnd() * 3), 0))
    each('tramp', 0.3, (v) => {
      const c = add(v[0], v[1], v[2], 'wait', { dy: 0.86, child: 1, day: 1, in: true })
      if (c) {
        c.hop = c.y
        this.run.push(c)
      }
    })
    for (const [x, z, r] of Y.kids || []) {
      kids(x, z, min(9, r * 0.7), 2 + floor(rnd() * 4), 1 + floor(rnd() * 3))
      for (let i = 0; i < 2; i++) {
        const a = rnd() * TAU
        add(x + cos(a) * r * 0.8, z + sin(a) * r * 0.8, a + PI / 2 + PI, idle(), { day: 1 })
      }
    }
  }
  wet(x, z) {
    const w = this.W.water(x, z)
    return w > -90 && w > this.W.ground(x, z) - 0.1
  }
  update(dt, F, t) {
    const act = F.act
    if (!act?.length) return
    for (const c of this.run) {
      if (!c.av || !act.includes(c)) continue
      if (c.hop !== undefined) {
        c.y = c.hop + abs(sin(t * 3.4 + c.ph0 * 9)) * 0.55
        continue
      }
      const q = c.run,
        k = F.clip[c.av.g][c.clip]
      if (!k?.speed) continue
      q.a += (q.w * k.speed * c.s * dt) / q.r
      const r = q.r * (1 + 0.16 * sin(q.a * 3 + c.ph0 * 9)),
        x = q.x + cos(q.a) * r,
        z = q.z + sin(q.a) * r,
        dx = x - c.x,
        dz = z - c.z
      if (hypot(dx, dz) > 1e-3) c.a = atan2(-dx, -dz)
      c.x = x
      c.z = z
      c.y = this.W.ground(x, z, c.y + 0.5)
    }
  }
}
