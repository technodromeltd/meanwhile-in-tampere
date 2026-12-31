// Landmarks of the districts (tools/acquire/landmarks): models made from laser points, outlines and photographs, in the one material of the centre's landmarks (src/landmarks.js).
// The simple form of every landmark stands from the start and is seen from far; the detailed one comes when the player is near. The plain houses in their place are left out by lmskip.js.
import * as THREE from 'three'
import { DISTANCE, QUAL } from '../quality.js'
import { landmarkRange } from '../landmarks.js'
import { prime } from '../texgpu.js'
const BASE = new URL(import.meta.env.BASE_URL + 'photo/landmarks2/', document.baseURI).href,
  LOW = QUAL.low,
  KEEP = LOW ? 260 : 900,
  nap = (t) => new Promise((r) => setTimeout(r, t))
export class OuterMarks {
  name = 'landmarks'
  constructor(O) {
    this.O = O
    this.L = []
    this.sq = new Map()
    this.load = 0
  }
  async wait() {
    const r = await fetch(BASE + 'index.json', { cache: 'no-cache' })
    if (!r.ok || /html/.test(r.headers.get('content-type') || '')) return
    const J = await r.json()
    this.v = J.v
    for (const l of J.list) {
      const k = this.O.tileOf(l.o[0], l.o[2]).join(',')
      l.lod = [null, null]
      l.cur = -1
      l.req = [0, 0]
      this.L.push(l)
      this.sq.has(k) ? this.sq.get(k).push(l) : this.sq.set(k, [l])
    }
    this.run().catch((e) => this.O.bad('landmarks', null, e))
  }
  add(t) {
    for (const l of this.sq.get(t.k) || []) for (const s of l.solid) t.walls.push(s)
  }
  // the material belongs to the centre: wait until it is there and translated
  async run() {
    const land = this.O.G.land
    for (let i = 0; i < 400 && land && !land.mat; i++) await nap(150)
    if (!land?.mat) return
    this.land = land
    await land.compiled()
    const p = this.O.last || { x: 0, z: 0 }
    for (const l of [...this.L].sort((a, b) => this.far(a, p) - this.far(b, p))) await this.get(l, 1)
    this.on = true
  }
  far(l, p) {
    return Math.hypot(l.o[0] - p.x, l.o[2] - p.z) - l.r
  }
  async get(l, k) {
    if (l.req[k]) return
    l.req[k] = 1
    const { O, land } = this
    try {
      const d = await O.work('landmarks.open', `${BASE}${l.name}.${k}.bin?v=${this.v}`, land.sets),
        g = new THREE.BufferGeometry(),
        f = new THREE.InterleavedBuffer(d.F, 5),
        u = new THREE.InterleavedBuffer(d.B, 12),
        I = (b, n, o, z) => new THREE.InterleavedBufferAttribute(b, n, o, z)
      g.setAttribute('position', I(f, 3, 0))
      g.setAttribute('uv', I(f, 2, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(d.N, 4, true))
      g.setAttribute('aK', I(u, 4, 0, true))
      g.setAttribute('aA', I(u, 4, 4, true))
      g.setAttribute('aB', I(u, 4, 8))
      g.setIndex(new THREE.BufferAttribute(d.I, 1))
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.s[0], d.s[1], d.s[2]), d.s[3])
      await Promise.all(l.sets.map((n) => land.layer(n)))
      await prime(O.r, [g], O.lane)
      const m = new THREE.Mesh(g, land.mat)
      m.name = l.name + k
      m.position.set(...l.o)
      m.receiveShadow = true
      m.visible = false
      m.updateMatrix()
      m.updateMatrixWorld(true)
      m.matrixAutoUpdate = false
      O.group.add(m)
      l.lod[k] = m
      l.req[k] = 2
    } catch (e) {
      l.req[k] = 0
      l.wait = performance.now() + 20000
      O.bad('landmark ' + l.name, null, e)
    }
  }
  update(p) {
    if (!this.land) return
    const near = landmarkRange(),
      eye = DISTANCE.focus ?? this.O.cam.position,
      now = performance.now()
    for (const l of this.L) {
      const range = this.far(l, p)
      if (range < KEEP && !l.req[0] && this.on && !(l.wait > now)) this.get(l, 0)
      else if (range > KEEP + 500 && l.lod[0] && l.cur !== 0) {
        const m = l.lod[0]
        m.removeFromParent()
        m.geometry.dispose()
        l.lod[0] = null
        l.req[0] = 0
      }
      const d = this.far(l, eye),
        k = l.lod[0] && (d < near * (l.cur ? 1 : 1.1) || !l.lod[1]) ? 0 : 1
      if (k !== l.cur && l.lod[k]) {
        if (l.lod[l.cur]) l.lod[l.cur].visible = false
        l.lod[k].visible = true
        l.cur = k
      }
      const m = l.lod[l.cur]
      if (m) {
        m.castShadow = d < 260
        m.visible = d < 60 * Math.max(l.r, 2 * (l.y[1] - l.y[0]))
      }
    }
  }
}
