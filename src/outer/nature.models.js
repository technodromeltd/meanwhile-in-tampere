// Shapes of nature.js: ant hill, bale of hay, basket and tee of disc golf, small things of allotment gardens. Plain shapes with a colour at every corner as in
// models.js. Names that begin with rock, log or snag get the rough material there.
import * as THREE from 'three'
import { rnd } from './trees.js'
const { sin, cos, PI, min, max, abs, hypot } = Math
const col = (g, c, e = 0) => {
  g = g.index ? g.toNonIndexed() : g
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    a.set(typeof c === 'function' ? c(g.attributes.position, g.attributes.normal, i) : c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
  g.deleteAttribute('uv')
  return g
}
const box = (w, h, d, x, y, z, c) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c),
  cyl = (r0, r1, h, n, x, y, z, c) => col(new THREE.CylinderGeometry(r1, r0, h, n, 1).translate(x, y + h / 2, z), c)
const rod = (a, b, r, c, n = 5) => {
  const A = new THREE.Vector3(...a),
    d = new THREE.Vector3(...b).sub(A),
    l = d.length()
  return col(
    new THREE.CylinderGeometry(r, r, l, n, 1)
      .translate(0, l / 2, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
      .translate(...a),
    c
  )
}
const n3 = (x, y, z, s) =>
  sin(x * 5.1 + s) * 0.35 + sin(y * 6.3 + s * 2.1 + z * 3) * 0.33 + sin(z * 7.7 + s * 1.3 + x * 4) * 0.32
const ZINC = [0.5, 0.52, 0.53],
  STEEL = [0.36, 0.38, 0.39],
  WOOD = [0.26, 0.21, 0.155],
  YEL = [0.8, 0.52, 0.03]
// a cone of spruce needles, twigs lie on it, the foot is grown over
const hill = () => {
  const g = new THREE.SphereGeometry(1, 22, 12, 0, PI * 2, 0, PI / 2),
    P = g.attributes.position
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i)
    const r = hypot(x, z),
      h = max(0, 1 - r) ** 0.82 * 0.72 + 0.05 * n3(x * 3, y, z * 3, 2) * (1 - r)
    P.setXYZ(i, x * 0.72 * (1 + 0.1 * n3(x, 0, z, 5)), h, z * 0.72 * (1 + 0.1 * n3(z, 0, x, 7)))
  }
  g.computeVertexNormals()
  const o = [
    col(g, (p, n, i) => {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        q = rnd(x * 31, z * 17 + y),
        f = min(1, max(0, 1 - y / 0.16)) * (0.6 + 0.4 * q)
      return [
        (0.125 + 0.075 * q) * (1 - f) + 0.07 * f,
        (0.08 + 0.048 * q) * (1 - f) + 0.095 * f,
        (0.046 + 0.026 * q) * (1 - f) + 0.028 * f
      ]
    })
  ]
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4,
      r = 0.12 + 0.5 * rnd(i, 3),
      y = max(0, 1 - r / 0.72) ** 0.82 * 0.72 + 0.012,
      b = rnd(i, 9) * 6.283,
      l = 0.05 + 0.09 * rnd(i, 5)
    o.push(
      rod(
        [cos(a) * r - cos(b) * l, y - 0.01, sin(a) * r - sin(b) * l],
        [cos(a) * r + cos(b) * l, y + 0.015, sin(a) * r + sin(b) * l],
        0.005,
        [0.16 + 0.1 * rnd(i, 1), 0.11 + 0.06 * rnd(i, 1), 0.07],
        3
      )
    )
  }
  return o
}
const straw = (p, n, i) => {
  const x = p.getX(i),
    y = p.getY(i),
    z = p.getZ(i),
    q = 0.5 + 0.5 * n3(x * 9, y * 9, z * 4, 3),
    k = 0.8 + 0.35 * q
  return [0.36 * k, 0.29 * k, 0.135 * k]
}
const bale = () => {
  const o = [col(new THREE.CylinderGeometry(0.66, 0.66, 1.2, 26, 3).rotateX(PI / 2).translate(0, 0.63, 0), straw)]
  for (const s of [-1, 1])
    for (let k = 1; k < 5; k++)
      o.push(col(new THREE.TorusGeometry(0.13 * k, 0.018, 4, 20).translate(0, 0.63, s * 0.602), [0.24, 0.19, 0.09]))
  for (const z of [-0.36, -0.12, 0.12, 0.36])
    o.push(col(new THREE.TorusGeometry(0.664, 0.006, 3, 26).translate(0, 0.63, z), [0.62, 0.62, 0.58]))
  return o
}
const basket = () => {
  const o = [
    cyl(0.03, 0.03, 1.42, 8, 0, 0, 0, ZINC),
    cyl(0.33, 0.33, 0.05, 20, 0, 1.36, 0, YEL),
    col(new THREE.TorusGeometry(0.33, 0.014, 5, 22).rotateX(PI / 2).translate(0, 0.8, 0), ZINC),
    col(new THREE.TorusGeometry(0.33, 0.014, 5, 22).rotateX(PI / 2).translate(0, 0.56, 0), ZINC),
    col(new THREE.TorusGeometry(0.16, 0.01, 4, 16).rotateX(PI / 2).translate(0, 0.56, 0), ZINC),
    cyl(0.05, 0.05, 0.02, 8, 0, 0.55, 0, ZINC)
  ]
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 2 * PI,
      c = cos(a),
      s = sin(a)
    o.push(rod([c * 0.33, 0.56, s * 0.33], [c * 0.33, 0.8, s * 0.33], 0.006, ZINC, 3))
    if (i % 2) o.push(rod([c * 0.03, 0.56, s * 0.03], [c * 0.33, 0.56, s * 0.33], 0.006, ZINC, 3))
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * PI,
      c = cos(a),
      s = sin(a)
    o.push(
      rod([c * 0.27, 1.36, s * 0.27], [c * 0.16, 1.05, s * 0.16], 0.006, STEEL, 3),
      rod([c * 0.16, 1.05, s * 0.16], [c * 0.05, 0.86, s * 0.05], 0.006, STEEL, 3)
    )
  }
  return o
}
export const NATURE = {
  rockhill: { far: 130, sh: 1, n: 1, make: hill },
  logbale: { far: 420, sh: 1, r: [2, 0, 0, 0.66, 1.28, 0], make: bale },
  basket: { far: 170, sh: 1, r: [2, 0, 0, 0.12, 1.4, 0], make: basket },
  tee: {
    far: 120,
    make: () => [
      box(3.0, 0.1, 1.5, 0, 0.02, 0, [0.16, 0.165, 0.16]),
      box(0.07, 1.5, 0.07, -1.2, 0.75, 1.05, WOOD),
      box(0.46, 0.62, 0.03, -1.2, 1.32, 1.1, [0.72, 0.72, 0.68]),
      box(0.4, 0.18, 0.034, -1.2, 1.5, 1.1, [0.06, 0.18, 0.09]),
      box(0.22, 0.3, 0.034, -1.2, 1.2, 1.1, [0.25, 0.42, 0.16])
    ]
  },
  logbed: {
    far: 110,
    make: () => [
      box(2.4, 0.26, 0.04, 0, 0.13, 0.6, WOOD),
      box(2.4, 0.26, 0.04, 0, 0.13, -0.6, WOOD),
      box(0.04, 0.26, 1.2, 1.2, 0.13, 0, WOOD),
      box(0.04, 0.26, 1.2, -1.2, 0.13, 0, WOOD),
      box(2.34, 0.04, 1.16, 0, 0.2, 0, [0.075, 0.055, 0.038])
    ]
  },
  snagpoles: {
    far: 110,
    make: () =>
      Array.from({ length: 6 }, (_, i) => {
        const x = (i - 2.5) * 0.55
        return [rod([x, 0, -0.32], [x, 1.9, 0.03], 0.014, WOOD, 4), rod([x, 0, 0.32], [x, 1.9, -0.03], 0.014, WOOD, 4)]
      })
        .flat()
        .concat([rod([-1.5, 1.78, 0], [1.5, 1.78, 0], 0.014, WOOD, 4)])
  },
  butt: {
    far: 110,
    r: [2, 0, 0, 0.3, 0.9, 0],
    make: () => [
      cyl(0.27, 0.3, 0.88, 14, 0, 0, 0, [0.03, 0.09, 0.22]),
      cyl(0.31, 0.31, 0.03, 14, 0, 0.62, 0, [0.03, 0.08, 0.19]),
      cyl(0.275, 0.275, 0.01, 14, 0, 0.84, 0, [0.02, 0.025, 0.03])
    ]
  }
}
