import * as THREE from 'three'
import { QUAL } from './quality.js'
import { FAR } from './vehicles3d.js'
import { getJSON } from './crowdgpu.js'
// Taxis with a lamp on the roof, also waiting at the ranks, and delivery vans beside the shops of the centre. One instanced draw call.
const DATA = import.meta.env.BASE_URL + 'data/',
  MAX = QUAL.low ? 8 : 24,
  FIT = ['sedan', 'wagon', 'estate_sport', 'estate_old', 'suv_mid', 'suv_large'],
  RANK = [
    [166, 62],
    [508, -28],
    [-62, 42]
  ] // Koskipuisto, railway station, Keskustori
export class Extras {
  constructor(cars) {
    this.cars = cars
    const T = cars.T,
      D = [0, 5, 3],
      fit = FIT.map((n) => cars.types.findIndex((t) => t && t.name === n)).filter((k) => k >= 0),
      dress = (c, i) => {
        c.taxi = true
        cars.dress(c, fit[i % fit.length], D[i % 3])
        c.D = null
      }
    let i = 0
    for (const c of T.cars) if (!c.bus && i++ % 9 === 4) dress(c, i >> 1) // one in nine on the street
    const again = (c, f) => {
        f()
        c.e_[0][3] += 1
        cars.stand(c)
        if (!c.hide) this.mat(c)
        c.d = { m: c.m, e: c.e_ }
        c.s = 0
      },
      near = (x, z, r) =>
        T.parked
          .filter((c) => !c.hide && Math.hypot(c.x - x, c.z - z) < r)
          .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
    this.park = []
    for (const [x, z] of RANK)
      near(x, z, 90)
        .slice(0, QUAL.low ? 2 : 4)
        .forEach((c, k) => {
          again(c, () => dress(c, k))
          this.park.push(c)
        })
    this.vans = 0
    T.dirty = true
    getJSON(DATA + 'walls.json')
      .then((J) => {
        // delivery vans in the parking places right in front of a shop
        const van = cars.types.findIndex((t) => t && t.name === 'van'),
          used = []
        if (van < 0) return
        for (const [x, y, z, nx, nz, w, ti, sd] of J?.signs || []) {
          if (sd % 5 || this.vans > 60) continue
          const X = x + nx * 6,
            Z = z + nz * 6
          if (used.some((u) => Math.hypot(u[0] - X, u[1] - Z) < 60)) continue
          const c = near(X, Z, 13).find(
            (c) =>
              !c.taxi &&
              Math.abs(c.y - y) < 7 &&
              Math.hypot(c.x - cars.camera.position.x, c.z - cars.camera.position.z) > 25
          )
          if (!c) continue
          again(c, () => cars.dress(c, van, 5))
          used.push([X, Z])
          this.vans++
        }
        T.dirty = true
      })
      .catch(() => {})
    // the lamp: a small box, narrower at the top, TAXI to the front and to the back
    const cv = document.createElement('canvas'),
      g = cv.getContext('2d')
    cv.width = 128
    cv.height = 32
    g.fillStyle = '#ffd34a'
    g.fillRect(0, 0, 128, 32)
    g.fillStyle = '#141414'
    g.font = '800 27px "DIN Alternate","Arial Narrow",Arial,sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('TAXI', 64, 17.5, 96)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    const G = new THREE.BoxGeometry(0.46, 0.13, 0.15).translate(0, 0.065, 0),
      P = G.attributes.position,
      U = G.attributes.uv,
      N = G.attributes.normal
    for (let k = 0; k < P.count; k++) {
      if (P.getY(k) > 0.1) {
        P.setX(k, P.getX(k) * 0.86)
        P.setZ(k, P.getZ(k) * 0.6)
      }
      if (Math.abs(N.getZ(k)) < 0.5) U.setXY(k, 0.02, 0.5)
    }
    const m = (this.m = new THREE.InstancedMesh(G, new THREE.MeshBasicMaterial({ map: t }), MAX))
    m.name = 'taxi signs'
    m.frustumCulled = false
    m.count = 0
    m.visible = false
    cars.g.add(m)
    this.q = new THREE.Matrix4()
    this.roof = new Map()
  }
  mat(c) {
    const s = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(c.p, c.a, c.r || 0, 'YXZ'))
      .setPosition(c.x, c.y, c.z)
    c.m.set(s.elements)
  }
  top(t) {
    let r = this.roof.get(t)
    if (!r) {
      const f = FAR[t.name]
      let z = 0,
        h = 0
      for (let i = 1; f && i < f.length; i += 5)
        if (f[i + 1] > h) {
          h = f[i + 1]
          z = f[i]
        }
      r = f ? [-Math.min(0.1, z), h - 0.015] : [0, 1.46]
      this.roof.set(t, r)
    }
    return r
  }
  update(P, night) {
    let n = 0
    const m = this.m,
      put = (c) => {
        if (n >= MAX || c.hide || c.hit || !c.m || c.d?.w || c.D?.d.w) return
        const e = c.m,
          dx = e[12] - P.x,
          dz = e[14] - P.z
        if (dx * dx + dz * dz > 26000) return
        const [z, y] = this.top(c.kt)
        this.q.fromArray(e)
        this.q.elements[12] += e[4] * y + e[8] * z
        this.q.elements[13] += e[5] * y + e[9] * z
        this.q.elements[14] += e[6] * y + e[10] * z
        m.setMatrixAt(n++, this.q)
      }
    if (this.cars.me?.taxi && !(this.cars.S.mode === 'drive' && !this.cars.S.cam)) put(this.cars.me)
    for (const c of this.cars.T.cars) if (c.taxi && c.e) put(c)
    for (const c of this.park) put(c)
    m.visible = n > 0
    m.count = n
    if (n) {
      m.instanceMatrix.needsUpdate = true
      m.material.color.setScalar((0.62 + 0.5 * night) / Math.max(0.02, this.cars.r.toneMappingExposure || 1))
    }
  }
}
