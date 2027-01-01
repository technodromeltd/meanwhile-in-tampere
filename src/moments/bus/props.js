import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataUtils,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DIM } from '../../wear.js'

// What the passengers carry, and what they leave on the dashboard: one small mesh each with the colours in its corners.
const col = new Color()
function part(geo, hex, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  const n = g.attributes.position.count,
    c = new Float32Array(n * 3),
    N = g.attributes.normal
  col.set(hex)
  for (let i = 0; i < n; i++) {
    // a little darker below: small things stand in their own shadow
    const k = 0.78 + 0.22 * N.getY(i)
    c.set([col.r * k, col.g * k, col.b * k], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(c, 3))
  return g
}
const ball = (r, d = 1) => new IcosahedronGeometry(r, d)
function flowerHead(l, x, y, z, hex, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    l.push(
      part(ball(r * 0.62, 1).scale(1, 0.55, 1), hex, {
        x: x + Math.cos(a) * r * 0.62,
        y: y + (i % 2) * r * 0.12,
        z: z + Math.sin(a) * r * 0.62
      })
    )
  }
  l.push(part(ball(r * 0.42, 1), 0xf2c230, { x, y: y + r * 0.2, z }))
}
function plate(l) {
  l.push(part(new CylinderGeometry(0.085, 0.06, 0.012, 24), 0xf2f0ea, { y: 0.006 }))
}
const MAKE = {
  bouquet() {
    const l = [
        part(new ConeGeometry(0.1, 0.3, 14, 1, true).rotateX(Math.PI), 0xe9d9bd, { y: 0.09 }),
        part(new CylinderGeometry(0.02, 0.028, 0.14, 8), 0x3f6b35, { y: -0.1 }),
        part(new TorusGeometry(0.036, 0.009, 6, 14), 0xb3262e, { y: 0, rx: Math.PI / 2 })
      ],
      C = [0xd8324a, 0xf3a6b8, 0xfff3ea, 0xe6546a, 0xf6c04a]
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.03 * Math.sqrt(i) * 1.15
      flowerHead(l, Math.cos(a) * r, 0.262 - r * 0.42, Math.sin(a) * r, C[i % 5], 0.036)
    }
    for (let i = 0; i < 7; i++)
      l.push(
        part(ball(0.045, 0).scale(0.45, 1, 0.16), 0x4f7f3c, {
          x: Math.cos(i * 0.9) * 0.098,
          y: 0.225,
          z: Math.sin(i * 0.9) * 0.098,
          ry: -i * 0.9
        })
      )
    return l
  },
  // one metre long from the hand down; it is stretched to the floor
  cane: () => [
    part(new CylinderGeometry(0.0105, 0.009, 0.96, 10), 0x5a3520, { y: -0.48 }),
    part(new CylinderGeometry(0.013, 0.014, 0.05, 10), 0x15130f, { y: -0.975 }),
    part(new CylinderGeometry(0.014, 0.014, 0.12, 10), 0x6b4127, { rx: Math.PI / 2, z: 0.02 }),
    part(ball(0.0155), 0x6b4127, { z: 0.08 })
  ],
  lunch: () => [
    part(new BoxGeometry(0.13, 0.15, 0.22), 0x2f5f86, { y: -0.16 }),
    part(new BoxGeometry(0.134, 0.012, 0.224), 0xc8cdd0, { y: -0.115 }),
    part(new BoxGeometry(0.014, 0.05, 0.03), 0xc8cdd0, { x: 0.07, y: -0.12 }),
    part(new TorusGeometry(0.05, 0.008, 6, 14, Math.PI), 0x1c1e20, { y: -0.085, ry: Math.PI / 2 })
  ],
  cake() {
    const l = [
      part(new CylinderGeometry(0.155, 0.155, 0.008, 28), 0xe8e4da, { y: 0 }),
      part(new CylinderGeometry(0.122, 0.125, 0.085, 28), 0xfff6e6, { y: 0.046 }),
      part(new CylinderGeometry(0.1265, 0.1265, 0.014, 28), 0xc94a55, { y: 0.046 })
    ]
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      l.push(part(ball(0.017, 1), 0xffffff, { x: Math.cos(a) * 0.102, y: 0.094, z: Math.sin(a) * 0.102 }))
      if (i % 2)
        l.push(
          part(ball(0.015, 1).scale(1, 1.2, 1), 0xd31f2c, { x: Math.cos(a) * 0.063, y: 0.1, z: Math.sin(a) * 0.063 })
        )
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4,
        x = Math.cos(a) * 0.033,
        z = Math.sin(a) * 0.033
      l.push(
        part(new CylinderGeometry(0.0045, 0.0045, 0.075, 6), [0x4c8fd0, 0xf0b429, 0x58a868, 0xe0607a][i], {
          x,
          y: 0.125,
          z
        })
      )
      l.push(part(ball(0.006, 0).scale(1, 1.7, 1), 0xffd27a, { x, y: 0.17, z }))
    }
    return l
  },
  guitar() {
    // the case from the front: a narrow neck, a small and a large belly
    const s = new Shape()
    s.moveTo(0.055, 1.02)
    s.lineTo(0.06, 0.52)
    s.bezierCurveTo(0.2, 0.52, 0.16, 0.36, 0.145, 0.32)
    s.bezierCurveTo(0.24, 0.24, 0.24, 0, 0.1, 0)
    s.lineTo(-0.1, 0)
    s.bezierCurveTo(-0.24, 0, -0.24, 0.24, -0.145, 0.32)
    s.bezierCurveTo(-0.16, 0.36, -0.2, 0.52, -0.06, 0.52)
    s.lineTo(-0.055, 1.02)
    const g = new ExtrudeGeometry(s, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.014,
      bevelSegments: 2,
      curveSegments: 8
    })
    return [
      part(g, 0x23262c, { z: -0.04 }),
      part(new BoxGeometry(0.2, 0.012, 0.012), 0x8d8f92, { y: 0.17, z: 0.058 }),
      part(new CylinderGeometry(0.035, 0.035, 0.006, 16), 0xd6a52a, { y: 0.4, z: 0.056, rx: Math.PI / 2 }),
      part(new CylinderGeometry(0.028, 0.028, 0.006, 16), 0xc2433a, { x: 0.07, y: 0.1, z: 0.056, rx: Math.PI / 2 })
    ]
  },
  scarf() {
    const l = [],
      C = [0x1f4fa8, 0xf4f4f0]
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      l.push(
        part(new SphereGeometry(0.04, 8, 6).scale(1, 0.95, 0.85), C[i % 2], {
          x: Math.sin(a) * 0.083,
          y: -0.012 - Math.cos(a) * 0.022,
          z: Math.cos(a) * 0.088,
          ry: a
        })
      )
    }
    for (let i = 0; i < 7; i++)
      l.push(
        part(new BoxGeometry(0.085, 0.056, 0.02), C[i % 2], {
          x: 0.05 + i * 0.002,
          y: -0.07 - i * 0.055,
          z: 0.125 + Math.min(i, 2) * 0.012,
          rx: i < 2 ? -0.25 : 0
        })
      )
    for (let i = 0; i < 5; i++)
      l.push(
        part(new BoxGeometry(0.08, 0.056, 0.02), C[i % 2], {
          x: -0.055,
          y: -0.07 - i * 0.055,
          z: 0.12 + Math.min(i, 2) * 0.012,
          rx: i < 2 ? -0.25 : 0
        })
      )
    return l
  },
  // ---- for the dashboard, standing on y = 0
  bun() {
    const l = []
    plate(l)
    for (let i = 0; i < 26; i++) {
      // rolled dough: two ears of a spiral
      const t = i / 25,
        a = t * 9.5,
        r = 0.046 * (1 - t * 0.82)
      for (const s of [-1, 1])
        l.push(
          part(ball(0.0135, 1), t > 0.85 ? 0x6e3f18 : i % 3 ? 0xb9722f : 0x8d501f, {
            x: Math.cos(a) * r,
            y: 0.032 + s * 0.011 + t * 0.006,
            z: Math.sin(a) * r * 0.9
          })
        )
    }
    for (let i = 0; i < 16; i++)
      l.push(
        part(ball(0.0028, 0), 0xffffff, {
          x: Math.cos(i * 2.4) * 0.011 * Math.sqrt(i),
          y: 0.0605,
          z: Math.sin(i * 2.4) * 0.01 * Math.sqrt(i)
        })
      )
    return l
  },
  flower() {
    const l = [
      part(new CylinderGeometry(0.027, 0.022, 0.07, 16), 0xaac4cc, { y: 0.035 }),
      part(new CylinderGeometry(0.003, 0.003, 0.15, 6), 0x3f6b35, { y: 0.12, rz: -0.14, x: 0.008 }),
      part(ball(0.03, 0).scale(1, 0.25, 0.5), 0x4f7f3c, { x: 0.03, y: 0.115, rz: 0.5 })
    ]
    flowerHead(l, 0.02, 0.198, 0, 0xe0405a, 0.034)
    return l
  },
  slice() {
    const l = []
    plate(l)
    const s = new Shape()
    s.moveTo(0, 0.06)
    s.lineTo(0.042, -0.045)
    s.lineTo(-0.042, -0.045)
    const layer = (hex, y, h) =>
      l.push(part(new ExtrudeGeometry(s, { depth: h, bevelEnabled: false }), hex, { rx: -Math.PI / 2, y }))
    layer(0xecc98a, 0.012, 0.022)
    layer(0xc94a55, 0.034, 0.006)
    layer(0xecc98a, 0.04, 0.018)
    layer(0xfff6e6, 0.058, 0.012)
    l.push(part(ball(0.013, 1).scale(1, 1.2, 1), 0xd31f2c, { y: 0.08, z: 0.015 }))
    return l
  }
}
const M = new Matrix4(),
  P = new Matrix4(),
  T = new Matrix4(),
  p = new Vector3(),
  q = new Quaternion(),
  s = new Vector3()
export class Props {
  constructor(scene, riders) {
    this.riders = riders
    this.scene = scene
    this.geo = {}
    this.l = new Map() // passenger → his mesh in the town and its twin in the mirror
    this.mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: 2 })
    this.flat = new MeshBasicMaterial({ vertexColors: true, side: 2 }) // the mirror has no lamps: see light()
    this.desk = new Group()
    this.desk.matrixAutoUpdate = false
    this.desk.visible = false
    scene.add(this.desk)
  }
  shape(kind) {
    return (this.geo[kind] ||= mergeGeometries(MAKE[kind]()))
  }
  /** r g b of the light in the saloon */
  light(r, g, b) {
    this.flat.color.setRGB(r, g, b)
  }
  twin(c, mirror) {
    let m = this.l.get(c)
    if (!m) {
      m = [new Mesh(this.shape(c.prop), this.mat), new Mesh(this.shape(c.prop), this.flat)]
      for (const o of m) {
        o.matrixAutoUpdate = false
        o.frustumCulled = false
      }
      m[0].castShadow = true
      this.scene.add(m[0])
      mirror.add(m[1])
      this.l.set(c, m)
    }
    return m
  }
  // where the thing is in the space of its figure (which looks along +z)
  hold(c, M) {
    const R = this.riders,
      d = DIM[c.av.g],
      kind = c.prop
    if (kind === 'scarf') return R.bone(c, 'neck', [0, d.neck[1] - 0.012, d.neck[2] + 0.03], M)
    if (kind === 'guitar') {
      if (c.sit) return M.makeRotationY(0.25).premultiply(T.makeTranslation(c.b.x > 0 ? 0.3 : -0.3, 0.02, 0.36))
      return R.bone(c, 'back', [0, c.av.f ? 0.74 : 0.78, c.av.f ? -0.235 : -0.2], M)
    }
    if (kind === 'cake') {
      if (c.sit) return M.makeTranslation(0, 0.875, 0.43)
      R.bone(c, 'right', d.gripR, M)
      p.setFromMatrixPosition(M)
      return M.makeScale(0.88, 0.88, 0.88).setPosition(p.x * 0.25, p.y - 0.03, p.z + 0.09)
    }
    const right = kind !== 'lunch'
    R.bone(c, right ? 'right' : 'left', right ? [-d.grip[0], d.grip[1], d.grip[2]] : d.grip, M)
    p.setFromMatrixPosition(M)
    if (kind === 'bouquet') return M.makeRotationX(0.32).setPosition(p.x, p.y + 0.02, p.z + 0.015)
    if (kind === 'lunch') return M.makeTranslation(p.x, Math.max(p.y, 0.25), p.z + 0.02)
    return M.makeRotationX(-0.07)
      .multiply(T.makeScale(1, Math.max(0.3, p.y / 0.998), 1))
      .setPosition(p.x, p.y, p.z)
  }
  update(mirror) {
    const R = this.riders,
      F = R.folk()
    if (!F?.on) return
    F.un_ ||= DataUtils.fromHalfFloat
    for (const [c, m] of this.l)
      if (!R.l.includes(c)) {
        for (const o of m) o.removeFromParent()
        this.l.delete(c)
      }
    for (const c of R.l) {
      if (!c.prop || !c.av || !c.e_[0][0]) continue
      const [a, b] = this.twin(c, mirror)
      this.hold(c, M)
      a.matrix.fromArray(c.m).multiply(M)
      a.matrixWorldNeedsUpdate = true
      a.visible = true
      a.castShadow = !c.on
      b.visible = !!c.L && !!c.on
      if (b.visible) {
        b.matrix.fromArray(c.L).multiply(M)
        b.matrixWorldNeedsUpdate = true
      }
    }
  }
  /** what earlier passengers left: kinds of things beside each other under the windscreen */
  gifts(list, room) {
    this.desk.clear()
    const ray = new Raycaster()
    for (const kind of list) {
      // each kind has its own place, where the gauges do not hide it
      const i = ['bun', 'flower', 'slice'].indexOf(kind)
      const o = new Mesh(this.shape(kind), this.mat)
      o.position.set([-0.16, -1.14, 0.42][i], 1.068, [-6.46, -6.36, -6.45][i])
      o.rotation.y = 0.5 - i * 0.7
      o.scale.setScalar(1.25)
      // the dashboard is not flat: each thing stands on what is under it
      ray.set(new Vector3(o.position.x, 1.5, o.position.z), new Vector3(0, -1, 0))
      o.position.y = ray.intersectObject(room)[0]?.point.y ?? o.position.y
      o.castShadow = o.receiveShadow = false
      this.desk.add(o)
      o.userData.at = o.position.y
    }
  }
  /** the newest one is set down: k 0..1 */
  drop(k) {
    const o = this.desk.children.at(-1)
    if (o) o.position.y = o.userData.at + 0.22 * (1 - k) ** 2
  }
  place(bus, inside) {
    this.desk.visible = inside
    if (!inside) return
    this.desk.matrix.copy(bus)
    this.desk.matrixWorldNeedsUpdate = true
  }
  clear() {
    for (const m of this.l.values()) for (const o of m) o.removeFromParent()
    this.l.clear()
    this.desk.visible = false
  }
}
