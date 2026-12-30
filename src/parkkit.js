import * as THREE from 'three'
import { dress } from './props3d.js'
// Building kit of the amusement park: one growing list of triangles with colour and own light per vertex (the layout and the shader of props3d.js 'plain'), so that every ride is one draw call
const { sin, cos, PI, hypot, sqrt } = Math,
  V = THREE.Vector3,
  NEAR = new THREE.Vector4(0, 1e6, 1, 1)
export class Geo {
  constructor(o = [0, 0, 0]) {
    this.o = o
    this.p = []
    this.n = []
    this.c = []
    this.e = []
    this.i = []
    this.k = 0
  }
  v(x, y, z, a, b, c, col, e) {
    const o = this.o
    this.p.push(x - o[0], y - o[1], z - o[2])
    this.n.push(a, b, c)
    this.c.push(col[0], col[1], col[2])
    this.e.push(e)
    return this.k++
  }
  quad(a, b, c, d, col, e = 0, two = false) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    let x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    const l = hypot(x, y, z) || 1
    x /= l
    y /= l
    z /= l
    for (const s of two ? [1, -1] : [1]) {
      const k = this.k
      for (const q of [a, b, c, d]) this.v(q[0], q[1], q[2], x * s, y * s, z * s, col, e)
      s > 0 ? this.i.push(k, k + 1, k + 2, k, k + 2, k + 3) : this.i.push(k, k + 2, k + 1, k, k + 3, k + 2)
    }
  }
  // box around a middle with three half axes
  hull(m, X, Y, Z, col, e = 0) {
    const q = (s, t, u) => [
      m[0] + X[0] * s + Y[0] * t + Z[0] * u,
      m[1] + X[1] * s + Y[1] * t + Z[1] * u,
      m[2] + X[2] * s + Y[2] * t + Z[2] * u
    ]
    for (const [a, b, c, d] of [
      [
        [1, -1, 1],
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1]
      ],
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1]
      ],
      [
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
        [-1, 1, -1]
      ],
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1]
      ],
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1]
      ],
      [
        [1, -1, -1],
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1]
      ]
    ])
      this.quad(q(...a), q(...b), q(...c), q(...d), col, e)
  }
  box(w, h, d, x, y, z, col, e = 0, a = 0) {
    const c = cos(a),
      s = sin(a)
    this.hull([x, y, z], [(c * w) / 2, 0, (-s * w) / 2], [0, h / 2, 0], [(s * d) / 2, 0, (c * d) / 2], col, e)
  }
  // tube along points; r may change along it
  tube(P, r, n, col, e = 0, cap = false) {
    const R = Array.isArray(r) ? r : null,
      t = new V(),
      s = new V(1, 0, 0),
      b = new V()
    let k0 = -1
    if (P.length < 2) return
    for (let j = 0; j < P.length; j++) {
      const a = P[Math.max(0, j - 1)],
        c = P[Math.min(P.length - 1, j + 1)]
      t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
      if (!j) s.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0)
      s.addScaledVector(t, -s.dot(t)).normalize()
      b.crossVectors(t, s)
      const q = R ? R[j] : r,
        k = this.k
      for (let i = 0; i <= n; i++) {
        const f = (i / n) * 2 * PI,
          u = cos(f),
          w = sin(f),
          x = s.x * u + b.x * w,
          y = s.y * u + b.y * w,
          z = s.z * u + b.z * w
        this.v(P[j][0] + x * q, P[j][1] + y * q, P[j][2] + z * q, x, y, z, col, e)
        if (j && i < n) this.i.push(k0 + i, k0 + i + 1, k + i + 1, k0 + i, k + i + 1, k + i)
      }
      k0 = k
      if (cap && (j === 0 || j === P.length - 1)) {
        const m = j ? 1 : -1,
          c0 = this.v(...P[j], t.x * m, t.y * m, t.z * m, col, e),
          k1 = this.k
        for (let i = 0; i <= n; i++) {
          const f = (i / n) * 2 * PI,
            u = cos(f) * q,
            w = sin(f) * q
          this.v(
            P[j][0] + s.x * u + b.x * w,
            P[j][1] + s.y * u + b.y * w,
            P[j][2] + s.z * u + b.z * w,
            t.x * m,
            t.y * m,
            t.z * m,
            col,
            e
          )
          if (i) m > 0 ? this.i.push(c0, k1 + i - 1, k1 + i) : this.i.push(c0, k1 + i, k1 + i - 1)
        }
      }
    }
  }
  rod(a, b, r, n, col, e = 0, r1 = r, cap = false) {
    this.tube([a, b], r1 === r ? r : [r, r1], n, col, e, cap)
  }
  // turned shape: [radius, height] from bottom to top round an upright axis; cols: one colour or a function of the sector
  lathe(P, n, x, y, z, col, e = 0) {
    const f = typeof col === 'function' ? col : () => col
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI,
        b = ((i + 1) / n) * 2 * PI,
        c = f(i)
      for (let j = 0; j + 1 < P.length; j++) {
        const [r, h] = P[j],
          [q, g] = P[j + 1],
          l = hypot(q - r, g - h) || 1,
          ny = -(q - r) / l,
          nr = (g - h) / l,
          k = this.k
        for (const [t, R, Y] of [
          [a, r, h],
          [b, r, h],
          [b, q, g],
          [a, q, g]
        ])
          this.v(x + sin(t) * R, y + Y, z + cos(t) * R, sin(t) * nr, ny, cos(t) * nr, c, e)
        this.i.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
    }
  }
  // a cloth or flag that waves: free edge gets the negative light value
  flag(x, y, z, w, h, col, col2, a = 0, amp = 0.09) {
    const n = 6,
      c = cos(a),
      s = sin(a)
    for (const f of [1, -1])
      for (let i = 0; i < n; i++) {
        const k = this.k,
          C = col2 && i % 2 ? col2 : col
        for (const [t, q] of [
          [i / n, 0],
          [(i + 1) / n, 0],
          [(i + 1) / n, 1],
          [i / n, 1]
        ])
          this.v(x + c * w * t, y - h * (1 - q), z - s * w * t, s * f, 0, c * f, C, -amp * t - 1e-4)
        f > 0 ? this.i.push(k, k + 1, k + 2, k, k + 2, k + 3) : this.i.push(k, k + 2, k + 1, k, k + 3, k + 2)
      }
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3))
    g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(this.e), 1))
    g.setIndex(
      this.k > 65535
        ? new THREE.BufferAttribute(new Uint32Array(this.i), 1)
        : new THREE.BufferAttribute(new Uint16Array(this.i), 1)
    )
    g.computeBoundingSphere()
    return g
  }
}
let mat = null
// n pieces of a shape in the common material of the street furniture (no new state of the graphics card)
export function mesh(P, g, n, at, o = {}) {
  mat ||= dress(P.plain.clone(), NEAR, { aE: true, tint: true })
  const m = new THREE.InstancedMesh(g, mat, n)
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3)
  if (at) for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4().setPosition(...at))
  m.castShadow = o.shadow !== false
  m.receiveShadow = true
  m.matrixAutoUpdate = false
  m.frustumCulled = !!at
  if (at) m.computeBoundingSphere()
  m.userData.far = o.far || 1500
  m.userData.from = o.from || 0
  return m
}
// printed boards: one picture for all signs of the park
export class Signs {
  constructor(L) {
    this.L = L
    this.at = {}
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 1024
    const x = c.getContext('2d')
    let X = 0,
      Y = 0,
      H = 0
    for (const [k, t, w, h, bg, ink, font = 'Helvetica, Arial, sans-serif', wt = 800] of L) {
      if (X + w > 1024) {
        X = 0
        Y += H + 4
        H = 0
      }
      x.fillStyle = bg
      x.fillRect(X, Y, w, h)
      x.fillStyle = ink
      x.textAlign = 'center'
      const l = t.split('|')
      l.forEach((s, i) => {
        let f = (h / l.length) * (l.length > 1 ? 0.62 : 0.74)
        do x.font = `${wt} ${f}px ${font}`
        while (x.measureText(s).width > w - h * 0.24 && (f -= 1) > 8)
        x.fillText(s, X + w / 2, Y + (h / l.length) * (i + 0.5) + f * 0.36)
      })
      this.at[k] = [X, Y, w, h]
      X += w + 4
      H = Math.max(H, h)
    }
    this.t = new THREE.CanvasTexture(c)
    this.t.colorSpace = THREE.SRGBColorSpace
    this.t.anisotropy = 4
    this.P = []
    this.N = []
    this.U = []
    this.C = []
    this.E = []
  }
  add(k, w, h, x, y, z, a = 0, e = 0.25) {
    const [u, v, p, q] = this.at[k],
      c = cos(a),
      s = sin(a)
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1]
    ]) {
      const X = (i - 0.5) * w
      this.P.push(x + c * X, y + (j - 0.5) * h, z - s * X)
      this.N.push(s, 0, c)
      this.U.push((u + i * p) / 1024, 1 - (v + (1 - j) * q) / 1024)
      this.C.push(1, 1, 1)
      this.E.push(e)
    }
  }
  mesh(plain) {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.Float32BufferAttribute(a, n)
    g.setAttribute('position', f(this.P, 3))
    g.setAttribute('normal', f(this.N, 3))
    g.setAttribute('uv', f(this.U, 2))
    g.setAttribute('color', f(this.C, 3))
    g.setAttribute('aE', f(this.E, 1))
    g.computeBoundingSphere()
    const m = plain.clone()
    m.map = this.t
    const q = new THREE.InstancedMesh(g, dress(m, NEAR, { aE: true, tint: true }), 1)
    q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3)
    q.setMatrixAt(0, new THREE.Matrix4())
    q.computeBoundingSphere()
    q.castShadow = false
    q.receiveShadow = true
    q.matrixAutoUpdate = false
    q.userData.far = 260
    q.userData.from = 0
    return q
  }
}
export const COL = {
  white: [0.62, 0.65, 0.66],
  grey: [0.34, 0.37, 0.36],
  dark: [0.035, 0.038, 0.04],
  concrete: [0.36, 0.355, 0.34],
  floor: [0.27, 0.27, 0.26],
  red: [0.55, 0.03, 0.025],
  yellow: [0.85, 0.5, 0.02],
  blue: [0.02, 0.12, 0.42],
  cream: [0.78, 0.7, 0.52],
  wood: [0.34, 0.22, 0.12],
  green: [0.05, 0.28, 0.12],
  lamp: [1, 0.82, 0.55],
  steel: [0.45, 0.47, 0.48],
  pink: [0.75, 0.16, 0.3],
  turq: [0.03, 0.42, 0.45],
  gold: [0.72, 0.46, 0.08]
}
export const sm = (t) => {
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return t * t * (3 - 2 * t)
}
void sqrt
