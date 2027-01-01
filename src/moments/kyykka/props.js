import * as T from 'three'
import { lit } from './light.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BACK, FRONT, HALF, SIDE } from './match.js'
import { BAT, PIN } from './physics.js'

// Pins, bats, the lines on the lawn, the crate, lanterns, mugs, and the grass or snow that flies. Everything is turned on a lathe or cut from boards, so it is built here.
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
    band = h * 0.22,
    c = 0.007,
    red = new T.Color(paint)
  return turned(
    [
      V2(0.0001, -k),
      V2(r - c, -k),
      V2(r - c * 0.3, -k + c * 0.3),
      V2(r, -k + c),
      V2(r, -k + band - 0.0001),
      V2(r, -k + band),
      V2(r, k - band),
      V2(r, k - band + 0.0001),
      V2(r, k - c),
      V2(r - c * 0.3, k - c * 0.3),
      V2(r - c, k),
      V2(0.0001, k)
    ],
    (y, d) => (d < r - c * 1.1 ? end : Math.abs(y) > k - band + 0.00005 ? red : birch),
    22
  )
}
function batShape(paint) {
  const red = new T.Color(paint),
    { r, grip, lo, neck, hi } = BAT
  return turned(
    [
      V2(0.0001, lo),
      V2(0.021, lo + 0.002),
      V2(0.027, lo + 0.014),
      V2(0.0255, lo + 0.032),
      V2(grip, lo + 0.055),
      V2(grip, lo + 0.25),
      V2(0.025, lo + 0.31),
      V2(0.041, neck - 0.01),
      V2(r, neck + 0.04),
      V2(r, -0.1399),
      V2(r, -0.14),
      V2(r, 0.24),
      V2(r, 0.2401),
      V2(r, hi - 0.018),
      V2(r - 0.003, hi - 0.007),
      V2(r - 0.01, hi),
      V2(0.0001, hi)
    ],
    (y, d) => (y > -0.14005 && y < 0.24005 ? red : d < r - 0.005 && y > hi - 0.005 ? end : birch),
    24
  )
}
export class Props {
  constructor(root, height, crate) {
    this.height = height // of the ground, at a place of the field
    this.at = crate
    this.map = [wood(false), wood(true)]
    this.mat = [
      new T.MeshStandardMaterial({
        map: this.map[0],
        vertexColors: true,
        roughness: 0.62
      }),
      new T.MeshStandardMaterial({ map: this.map[1], vertexColors: true, roughness: 0.55 })
    ]
    this.mat.forEach(lit)
    this.batGeo = batShape('#b02f22')
    this.own = batShape('#1f55a0')
    const many = (g, m, n) => {
      const o = new T.InstancedMesh(g, m, n)
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
      o.count = 0
      root.add(o)
      return o
    }
    this.pins = [many(pinShape('#c8321f'), this.mat[0], 16), many(pinShape('#1f5fae'), this.mat[0], 16)]
    this.bats = [many(this.own, this.mat[1], 16), many(this.batGeo, this.mat[1], 16)]
    this.lines = this.paint()
    root.add(this.lines)
    this.crate = this.box()
    this.crate.position.set(...this.spot(...crate))
    this.crate.rotation.y = 0.35
    root.add(this.crate)
    // a fast bat leaves a blur: fainter copies of itself a moment ago
    this.blur = [0.3, 0.2, 0.13, 0.08, 0.05].map((opacity) => {
      const o = new T.Mesh(
        this.own,
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity, depthWrite: false })
      )
      lit(o.material)
      o.visible = false
      o.frustumCulled = false
      root.add(o)
      return o
    })
    this.bits = new Bits(root, height)
    this.lamps = this.lanterns(root)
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
  /** the blur behind a bat that flies: past, the newest first, [x, y, z, [q]] */
  trail(list, far) {
    this.blur.forEach((o, i) => {
      const p = list[i]
      o.visible = !!p
      if (!p) return
      o.geometry = far ? this.batGeo : this.own
      const x = far ? -p[0] : p[0],
        z = far ? FRONT - p[2] : p[2]
      o.position.set(x, p[1] + this.height(x, z), z)
      o.quaternion.set(...p[3])
      if (far) o.quaternion.premultiply(HALFTURN)
    })
  }
  /** an enamel mug that is empty at the bottom and brown inside */
  mug(color) {
    const g = new T.Group(),
      m = lit(new T.MeshStandardMaterial({ color, roughness: 0.35, side: T.DoubleSide })),
      cup = new T.Mesh(
        new T.LatheGeometry(
          [V2(0.0001, -0.045), V2(0.034, -0.045), V2(0.039, 0.045), V2(0.0365, 0.046), V2(0.034, -0.03)],
          20
        ),
        m
      ),
      tea = new T.Mesh(
        new T.CircleGeometry(0.036, 16).rotateX(-Math.PI / 2).translate(0, 0.02, 0),
        new T.MeshStandardMaterial({ color: '#3a1d10', roughness: 0.1 })
      )
    cup.castShadow = true
    g.add(cup, tea)
    return g
  }
  lanterns(root) {
    const metal = lit(new T.MeshStandardMaterial({ color: '#31403a', roughness: 0.45, metalness: 0.4 })),
      glass = (this.glass = new T.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.25, emissive: '#ff9a3c' })),
      one = () => {
        const g = new T.Group(),
          add = (geo, m, y) => {
            const o = new T.Mesh(geo.translate(0, y, 0), m)
            o.castShadow = m === metal
            g.add(o)
          }
        add(
          mergeGeometries([
            new T.CylinderGeometry(0.075, 0.085, 0.07, 20).translate(0, 0.035, 0),
            new T.CylinderGeometry(0.03, 0.07, 0.05, 20).translate(0, 0.235, 0),
            new T.CylinderGeometry(0.03, 0.03, 0.035, 14).translate(0, 0.27, 0),
            new T.TorusGeometry(0.095, 0.0035, 6, 24, Math.PI).translate(0, 0.2, 0),
            ...[0, 1].map((i) =>
              new T.CylinderGeometry(0.004, 0.004, 0.17, 6).translate((i ? 1 : -1) * 0.078, 0.135, 0)
            )
          ]),
          metal,
          0
        )
        add(new T.SphereGeometry(0.056, 18, 12).scale(1, 1.3, 1), glass, 0.14)
        root.add(g)
        return g
      }
    const [a, b] = [one(), one()],
      pole = new T.Mesh(new T.CylinderGeometry(0.014, 0.018, 1.15, 8).translate(0, 0.575, 0), this.mat[1])
    pole.castShadow = true
    // one stands on the crate, one hangs on a stick beside the far square
    const [x, z] = this.at
    a.position.set(...this.spot(x + 0.08, z - 0.02, 0.255))
    b.position.set(...this.spot(-3.15, -9.3, 0.87))
    pole.position.set(...this.spot(-3.15, -9.42, 0))
    root.add(pole)
    return [
      [x + 0.08, 0.42, z - 0.02],
      [-3.15, 1.02, -9.3]
    ]
  }
  spot(x, z, y = 0) {
    return [x, this.height(x, z) + y, z]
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
    m.renderOrder = 0 // before the light of the lanterns, which then falls on the lines too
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
      o = new T.Mesh(g, lit(new T.MeshStandardMaterial({ map: this.map[1], color: '#9c7a52', roughness: 0.85 })))
    o.castShadow = o.receiveShadow = true
    return o
  }
  season(snow) {
    this.lines.material.color.set(snow ? '#d23c2a' : '#f4f3ec')
    this.bits.season(snow)
  }
}
const HALFTURN = new T.Quaternion(0, 1, 0, 0)

// What a bat throws up: blades of grass and crumbs of earth, or powder snow, and small chips of paint. One picture, one draw call.
const BITS = 300
class Bits {
  constructor(root, height) {
    this.height = height
    this.mesh = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      lit(new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide, transparent: true, depthWrite: false })),
      BITS
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.setColorAt(0, new T.Color(1, 1, 1))
    const cv = document.createElement('canvas')
    cv.width = cv.height = 32
    const g = cv.getContext('2d'),
      f = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    f.addColorStop(0, '#fff')
    f.addColorStop(0.4, '#fffc')
    f.addColorStop(1, '#fff0')
    g.fillStyle = f
    g.fillRect(0, 0, 32, 32)
    this.soft = new T.CanvasTexture(cv)
    root.add(this.mesh)
    this.list = []
    this.q = new T.Quaternion()
    this.back = new T.Quaternion()
    this.m = new T.Matrix4()
    this.p = new T.Vector3()
    this.s = new T.Vector3()
    this.e = new T.Euler()
    this.c = new T.Color()
    this.clear()
  }
  clear() {
    this.list.length = 0
    this.mesh.count = 0
  }
  season(snow) {
    this.snow = !!snow
    this.mesh.material.map = snow ? this.soft : null
    this.mesh.material.opacity = snow ? 0.55 : 1
    this.mesh.material.needsUpdate = true
  }
  /** n bits at a place, thrown along (vx, vz) and up; wood: chips of paint */
  burst(n, x, y, z, vx, vy, vz, wood = false) {
    const r = () => Math.random() - 0.5
    if (this.snow && !wood) n *= 2
    for (let i = 0; i < n; i++) {
      if (this.list.length >= BITS) this.list.shift()
      const k = 0.25 + Math.random() * 0.9,
        powder = this.snow && !wood
      this.list.push({
        x: x + r() * 0.35,
        y: y + Math.random() * 0.05,
        z: z + r() * 0.2,
        vx: vx * k + r() * 1.9,
        vy: vy * (0.3 + Math.random()),
        vz: vz * k + r() * 1.5,
        a: Math.random() * 6,
        b: Math.random() * 6,
        w: r() * 22,
        t: 0,
        life: powder ? 0.5 + Math.random() * 0.8 : 0.8 + Math.random() * 1.2,
        size: wood
          ? 0.009 + Math.random() * 0.014
          : powder
            ? 0.012 + Math.random() ** 5 * 0.045
            : 0.006 + Math.random() * 0.007,
        long: wood || powder ? 1 : 2 + Math.random() * 6,
        powder,
        color: wood
          ? Math.random() < 0.5
            ? 0xe3c79c
            : 0xc8452f
          : this.snow
            ? 0xffffff
            : GREEN_[(Math.random() * GREEN_.length) | 0]
      })
    }
  }
  /** look: how the picture is turned in the space of the field */
  update(dt, look) {
    let n = 0
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]
      if ((b.t += dt) > b.life) this.list.splice(i, 1)
    }
    for (const b of this.list) {
      const drag = Math.exp(-dt * (b.powder ? 3.4 : 1.5)),
        floor = this.height(b.x, b.z) + 0.006
      b.vx *= drag
      b.vz *= drag
      b.vy = b.vy * drag - (b.powder ? 2.6 : 9.81) * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.y < 0) {
        b.y = 0
        b.vx = b.vy = b.vz = b.w = 0
      }
      b.a += b.w * dt
      const u = b.t / b.life,
        k = b.powder ? b.size * (0.7 + 1.1 * u) * Math.min(1, (1 - u) * 2.4) : b.size * Math.min(1, (1 - u) * 5)
      if (b.powder) this.q.copy(look)
      else this.q.setFromEuler(this.e.set(b.a, b.b, b.a * 0.7))
      this.m.compose(this.p.set(b.x, b.y + floor, b.z), this.q, this.s.set(k, k * b.long, k))
      this.mesh.setMatrixAt(n, this.m)
      this.mesh.setColorAt(n++, this.c.set(b.color))
    }
    this.mesh.count = n
    if (!n) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true
  }
}
const GREEN_ = [0x5f8f2c, 0x77a63a, 0x4a7424, 0x8fb04a, 0x5a4630]
