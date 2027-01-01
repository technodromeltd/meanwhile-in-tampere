import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial } from 'three'
import { U } from '../../shared.js'
import { at } from './rules.js'

// What lies on the street for the driver: soft arrows along the next metres of the line, and the box of the next stop.
const ARROWS = 12,
  GAP = 6,
  NEAR = 10.5, // metres from the middle of the bus to the first arrow
  // one arrow in metres, to the right and ahead: two slanting strips
  SHAPE = [
    [-1.75, -1.05],
    [0, 0.5],
    [0, -0.12],
    [-1.75, -1.67],
    [1.75, -1.05],
    [1.75, -1.67]
  ],
  FACES = [0, 3, 2, 0, 2, 1, 1, 2, 5, 1, 5, 4],
  N = SHAPE.length
export class Paint {
  constructor(scene, W, line) {
    this.W = W
    this.line = line
    this.g = new Group()
    this.g.name = 'bus line'
    scene.add(this.g)
    const mat = (o) =>
      new MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
        ...o
      })
    const geo = new BufferGeometry(),
      attr = (n, size) => new BufferAttribute(new Float32Array(n * size), size).setUsage(DynamicDrawUsage)
    geo.setAttribute('position', attr(ARROWS * N, 3))
    geo.setAttribute('color', attr(ARROWS * N, 4))
    const index = []
    for (let i = 0; i < ARROWS; i++) for (const k of FACES) index.push(i * N + k)
    geo.setIndex(index)
    this.arrows = new Mesh(geo, mat({ vertexColors: true }))
    this.arrows.frustumCulled = false
    this.arrows.renderOrder = 4
    this.g.add(this.arrows)
    this.box = new Mesh(new BufferGeometry(), mat({ color: 0xffb020, opacity: 0.8 }))
    this.box.renderOrder = 4
    this.box.visible = false
    this.g.add(this.box)
    this.g.visible = false
    this.tone = ''
  }
  height(x, z, y) {
    return this.W.ground(x, z, y + 0.6) + (this.W.lift?.(x, z) || 0) + 0.05
  }
  /** the box of a stop: s metres along the line, half the width and length of the bus, door: where the front door has to be */
  stop(s, y0, half = 1.55, long = 7.35, door = -5.98) {
    const p = [],
      index = [],
      [X, Z, a] = at(this.line, s),
      sn = Math.sin(a),
      c = Math.cos(a)
    // strips are cut every metre so that they follow the street
    const strip = (x0, z0, x1, z1, w) => {
      const l = Math.hypot(x1 - x0, z1 - z0),
        n = Math.max(1, Math.round(l)),
        ux = ((z0 - z1) / l) * (w / 2),
        uz = ((x1 - x0) / l) * (w / 2)
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n,
          z = z0 + ((z1 - z0) * i) / n
        for (const k of [-1, 1]) {
          const u = x + ux * k,
            v = z + uz * k,
            wx = X + u * c + v * sn,
            wz = Z - u * sn + v * c
          p.push(wx, this.height(wx, wz, y0), wz)
        }
        if (i) {
          const b = p.length / 3
          index.push(b - 4, b - 2, b - 3, b - 3, b - 2, b - 1)
        }
      }
    }
    strip(-half, -long, -half, long, 0.2)
    strip(half, long, half, -long, 0.2)
    strip(-half, -long, half, -long, 0.32)
    strip(half, long, -half, long, 0.14)
    // the place of the front door, at the kerb
    for (const o of [-0.5, 0, 0.5]) strip(half + 0.08, door + o, half + 0.75, door + o, 0.16)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
    geo.setIndex(index)
    geo.computeBoundingSphere()
    this.box.geometry.dispose()
    this.box.geometry = geo
    this.box.material.side = 2
    this.box.visible = true
    this.color('')
  }
  color(tone) {
    if (this.tone === tone) return
    this.tone = tone
    this.box.material.color.set(tone === 'good' ? 0x54e39a : 0xffb020).multiplyScalar(tone === 'good' ? 1 : 1.25)
  }
  noStop() {
    this.box.visible = false
  }
  /** s: where the bus is, end: where the arrows stop (the box of the next stop) */
  update(s, end, y, time) {
    this.g.visible = true
    const night = U.uNight.value,
      P = this.arrows.geometry.attributes.position,
      C = this.arrows.geometry.attributes.color,
      first = Math.ceil((s + NEAR) / GAP) * GAP
    this.box.material.opacity = (0.86 - 0.42 * night) * (this.tone ? 1 : 0.85 + 0.15 * Math.sin(time * 3))
    let h = y
    for (let i = 0; i < ARROWS; i++) {
      const d = first + i * GAP,
        on = d < end && d < this.line.L - 1,
        [X, Z, a] = at(this.line, d),
        sn = Math.sin(a),
        c = Math.cos(a),
        far = d - s
      // they come out of nothing in front of the bus, fade into the distance, and a soft wave runs ahead
      const fade = Math.min(1, (far - NEAR + 3) / 6) * Math.max(0, 1 - far / (NEAR + ARROWS * GAP)) ** 0.45,
        wave = 0.72 + 0.28 * Math.sin(time * 3.2 - d * 0.32),
        o = on ? fade * wave * (1 - 0.45 * night) : 0
      for (let j = 0; j < N; j++) {
        const u = SHAPE[j][0],
          v = -SHAPE[j][1],
          x = X + u * c + v * sn,
          z = Z - u * sn + v * c,
          k = i * N + j
        if (on) {
          const g = this.height(x, z, h)
          if (j === 2) h = g
          P.setXYZ(k, x, g, z)
        } else P.setXYZ(k, X, h - 5, Z)
        C.setXYZW(k, 1.5 - 0.7 * night, 0.95 - 0.42 * night, 0.22, o)
      }
    }
    P.needsUpdate = C.needsUpdate = true
  }
  hide() {
    this.g.visible = false
  }
}
