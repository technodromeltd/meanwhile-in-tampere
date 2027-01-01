import * as T from 'three'
import { glow } from './glow.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BACK, FRONT, HALF, SIDE } from './match.js'
import { BAT, PIN } from './physics.js'

// Pins, bats, the lines on the lawn and the crate. Everything is turned on a lathe or cut from boards, so it is built here.
const V2 = (x, y) => new T.Vector2(x, y)

// light wood with long grain; worn: with scratches and dark spots
function wood(worn) {
  const s = 256,
    cv = document.createElement('canvas')
  cv.width = cv.height = s
  const g = cv.getContext('2d')
  let seed = worn ? 91 : 17
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  g.fillStyle = '#f1efeb'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${90 + r() * 40},${66 + r() * 30},${40 + r() * 20},${0.03 + r() * 0.1})`
    g.fillRect(r() * s, r() * s - 60, 0.6 + r() * 1.8, 60 + r() * 200)
  }
  if (worn)
    for (let i = 0; i < 90; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(52,40,30,${0.1 + r() * 0.3})` : `rgba(255,250,240,${0.2 + r() * 0.4})`
      const w = 2 + r() * 14
      g.fillRect(r() * s, r() * s, w, 0.8 + r() * 2.4)
    }
  const t = new T.CanvasTexture(cv)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// paint(y): the colour at a height of the lathe
function turned(points, paint, seg = 20) {
  const g = new T.LatheGeometry(points, seg),
    p = g.attributes.position,
    c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) paint(p.getY(i), Math.hypot(p.getX(i), p.getZ(i))).toArray(c, i * 3)
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  return g
}
const birch = new T.Color('#c9a67a'),
  end = new T.Color('#e3c79c')
function pinShape(paint) {
  const { r, h } = PIN,
    k = h / 2,
    red = new T.Color(paint)
  return turned(
    [
      V2(0.0001, -k),
      V2(r - 0.005, -k),
      V2(r, -k + 0.005),
      V2(r, -k + 0.0219),
      V2(r, -k + 0.022),
      V2(r, k - 0.022),
      V2(r, k - 0.0219),
      V2(r, k - 0.005),
      V2(r - 0.005, k),
      V2(0.0001, k)
    ],
    (y) => (Math.abs(y) > k - 0.02195 ? red : birch),
    18
  )
}
function batShape(paint) {
  const red = new T.Color(paint),
    R = BAT.r
  return turned(
    [
      V2(0.0001, -0.53),
      V2(0.019, -0.528),
      V2(0.023, -0.515),
      V2(0.021, -0.498),
      V2(0.0165, -0.48),
      V2(0.0165, -0.32),
      V2(0.021, -0.27),
      V2(0.034, -0.21),
      V2(R, -0.17),
      V2(R, -0.1199),
      V2(R, -0.12),
      V2(R, 0.2),
      V2(R, 0.2001),
      V2(R, 0.3),
      V2(R - 0.006, 0.317),
      V2(0.0001, 0.32)
    ],
    (y, r) => (y > -0.12005 && y < 0.20005 ? red : r < 0.02 && y > 0.3 ? end : birch),
    18
  )
}
export class Props {
  constructor(root, height) {
    this.height = height // of the ground, at a place of the field
    this.map = [wood(false), wood(true)]
    this.mat = [
      new T.MeshStandardMaterial({
        map: this.map[0],
        vertexColors: true,
        roughness: 0.62
      }),
      new T.MeshStandardMaterial({ map: this.map[1], vertexColors: true, roughness: 0.55 })
    ]
    glow(this.mat[0], 0.16)
    glow(this.mat[1], 0.07)
    this.batGeo = batShape('#8d2f28')
    this.own = batShape('#2c4f78')
    const many = (g, m, n) => {
      const o = new T.InstancedMesh(g, m, n)
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
      o.count = 0
      root.add(o)
      return o
    }
    this.pins = [many(pinShape('#a33a2c'), this.mat[0], 16), many(pinShape('#2f5a86'), this.mat[0], 16)]
    this.bats = [many(this.own, this.mat[1], 16), many(this.batGeo, this.mat[1], 16)]
    this.lines = this.paint()
    root.add(this.lines)
    this.crate = this.box()
    root.add(this.crate)
    this.m = new T.Matrix4()
    this.p = new T.Vector3()
    this.q = new T.Quaternion()
    this.s = new T.Vector3(1, 1, 1)
  }
  held(own = true) {
    const o = new T.Mesh(own ? this.own : this.batGeo, this.mat[1])
    o.castShadow = true
    return o
  }
  /** lay(mesh list, number, body, far): far: the field of the students, seen from their side */
  lay(mesh, i, b, far, dy = 0) {
    const x = far ? -b.x : b.x,
      z = far ? FRONT - b.z : b.z
    this.q.set(b.q[0], b.q[1], b.q[2], b.q[3])
    if (far) this.q.premultiply(HALFTURN)
    this.m.compose(this.p.set(x, b.y + dy + this.height(x, z), z), this.q, this.s)
    mesh.setMatrixAt(i, this.m)
  }
  done(mesh, n) {
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  }
  paint() {
    // chalk paint on grass, spray paint on snow: strips that follow the ground, with ragged edges
    const cv = document.createElement('canvas')
    cv.width = 256
    cv.height = 32
    const g = cv.getContext('2d'),
      d = g.createImageData(256, 32)
    let seed = 5
    for (let i = 0; i < 256 * 32; i++) {
      seed = (seed * 16807) % 2147483647
      const v = Math.abs(((i / 256) | 0) - 15.5) / 15.5,
        n = seed / 2147483647,
        a = Math.max(0, Math.min(1, (1.05 - v) * 2.4 - n * 0.9))
      d.data.set([255, 255, 255, a * 235], i * 4)
    }
    g.putImageData(d, 0, 0)
    const map = new T.CanvasTexture(cv)
    map.wrapS = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    const P = [],
      U = [],
      N = [],
      I = [],
      w = 0.045,
      strip = (ax, az, bx, bz) => {
        const l = Math.hypot(bx - ax, bz - az),
          n = Math.ceil(l / 0.4),
          dx = (bx - ax) / l,
          dz = (bz - az) / l
        for (let i = 0; i <= n; i++)
          for (const k of [-1, 1]) {
            const s = -w + ((l + 2 * w) * i) / n,
              x = ax + dx * s - dz * w * k,
              z = az + dz * s + dx * w * k
            P.push(x, this.height(x, z) + 0.014, z)
            N.push(0, 1, 0)
            U.push(s, k > 0 ? 1 : 0)
            if (i < n && k > 0) {
              const o = P.length / 3 - 2
              I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
            }
          }
      }
    for (const [z0, z1] of [
      [0, SIDE],
      [BACK, FRONT]
    ]) {
      strip(-HALF, z0, HALF, z0)
      strip(-HALF, z1, HALF, z1)
      strip(-HALF, z0, -HALF, z1)
      strip(HALF, z0, HALF, z1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
    geo.setIndex(I)
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        map,
        transparent: true,
        depthWrite: false,
        roughness: 1,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
    )
    m.receiveShadow = true
    m.renderOrder = 2
    return m
  }
  box() {
    const B = [],
      board = (w, h, d, x, y, z) => B.push(new T.BoxGeometry(w, h, d).translate(x, y, z))
    for (const s of [-1, 1]) {
      for (const y of [0.07, 0.19]) board(0.62, 0.095, 0.016, 0, y, s * 0.18)
      for (const y of [0.07, 0.19]) board(0.016, 0.095, 0.344, s * 0.3, y, 0)
      for (const t of [-1, 1]) board(0.03, 0.25, 0.03, s * 0.277, 0.125, t * 0.157)
    }
    board(0.58, 0.014, 0.34, 0, 0.03, 0)
    const g = mergeGeometries(B),
      o = new T.Mesh(g, glow(new T.MeshStandardMaterial({ map: this.map[1], color: '#9c7a52', roughness: 0.85 }), 0.05))
    o.castShadow = o.receiveShadow = true
    return o
  }
  season(snow) {
    this.lines.material.color.set(snow ? '#b5382d' : '#f4f3ec')
  }
}
const HALFTURN = new T.Quaternion(0, 1, 0, 0)
