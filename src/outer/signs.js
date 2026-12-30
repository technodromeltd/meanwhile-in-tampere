// Names, shops and signs outside the centre. Lists by tile in photo/signs/<ti>_<tj>.json (tools/signs), made into one picture and up to three meshes by signs.work.js.
// Shop windows go into the walls through houses.js (fronts.js). One material for all, the same as the street name plates.
import * as THREE from 'three'
import { QUAL } from '../quality.js'
import { patch } from '../shared.js'
import { LAMPS } from '../lamps.js'
import { prime } from '../texgpu.js'
import { PLATE } from './plate.js'
const LOW = QUAL.low,
  URL_ = import.meta.env.BASE_URL + 'photo/signs/',
  FAR = LOW ? [380, 260, 90] : [850, 620, 170]
export class Signs {
  name = 'signs'
  constructor(O) {
    this.O = O
    O.signs = this
    this.on = false
    this.t = 0
    this.up_ = fetch(URL_ + 'index.json', { cache: 'no-cache' })
      .then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.json() : null))
      .then((J) => {
        this.ix = J && { v: J.v, has: new Set(J.has) }
        this.on = !!J
      })
      .catch(() => {})
  }
  // the list of a tile, once
  data(t) {
    return (t.sj ||= this.up_.then(() =>
      this.ix?.has.has(t.k)
        ? fetch(`${URL_}${t.ti}_${t.tj}.json?v=${this.ix.v}`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : null
    ))
  }
  async wait() {
    await this.up_
  }
  // the picture goes to the card in strips
  async picture(p, t) {
    const x = new THREE.DataTexture(null, p.W, p.H, THREE.RGBAFormat, THREE.UnsignedByteType)
    x.colorSpace = THREE.SRGBColorSpace
    x.generateMipmaps = true
    x.minFilter = THREE.LinearMipmapLinearFilter
    x.magFilter = THREE.LinearFilter
    x.wrapS = THREE.RepeatWrapping /* one-sided quads: u + 2, see plate.js */
    x.anisotropy = LOW ? 2 : 8
    x.source.dataReady = false
    x.needsUpdate = true
    const r = this.O.r,
      gl = r.getContext(),
      S = r.state,
      n = LOW ? 128 : 256,
      jobs = [this.O.lane.add(() => r.initTexture(x), 1e5)]
    const bind = () => {
      S.activeTexture(gl.TEXTURE0)
      S.bindTexture(gl.TEXTURE_2D, r.properties.get(x).__webglTexture)
      for (const [a, v] of [
        [gl.UNPACK_FLIP_Y_WEBGL, false],
        [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
        [gl.UNPACK_ALIGNMENT, 4],
        [gl.UNPACK_ROW_LENGTH, 0],
        [gl.UNPACK_IMAGE_HEIGHT, 0],
        [gl.UNPACK_SKIP_ROWS, 0],
        [gl.UNPACK_SKIP_PIXELS, 0],
        [gl.UNPACK_SKIP_IMAGES, 0],
        [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]
      ])
        S.pixelStorei(a, v)
    }
    for (let y = 0; y < p.H; y += n) {
      const h = Math.min(n, p.H - y),
        last = y + n >= p.H
      jobs.push(
        this.O.lane.add(
          () => {
            if (t.dead || !r.properties.get(x).__webglTexture) return
            bind()
            gl.texSubImage2D(
              gl.TEXTURE_2D,
              0,
              0,
              y,
              p.W,
              h,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              p.D.subarray(y * p.W * 4, (y + h) * p.W * 4)
            )
            if (last) gl.generateMipmap(gl.TEXTURE_2D)
          },
          h * p.W * 4
        )
      )
    }
    await Promise.all(jobs)
    return x
  }
  async add(t) {
    const J = await this.data(t)
    if (!J || t.dead || !t.g?.H) return
    const { O } = this,
      r = await O.work('signs.build', J, t.g.H, t.x0, t.z0, LOW)
    if (t.dead || !r.sets.some(Boolean)) return
    const own = (t.sg = { mesh: [], solid: [], glow: [] })
    own.tex = await this.picture(r.pic, t)
    if (t.dead) return
    own.mat = patch(
      new THREE.MeshStandardMaterial({ map: own.tex, roughness: 0.42, side: THREE.DoubleSide }),
      { fm: PLATE },
      'nameplates'
    )
    r.sets.forEach((s, k) => {
      if (!s) return
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(s.P, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(s.N, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(s.T, 2))
      g.setIndex(new THREE.BufferAttribute(s.I, 1))
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.s[0], s.s[1], s.s[2]), s.s[3])
      const m = new THREE.Mesh(g, own.mat)
      m.position.set(t.ox, 0, t.oz)
      m.updateMatrix()
      m.matrixAutoUpdate = false
      m.castShadow = k === 0
      m.receiveShadow = true
      m.visible = false
      m.name = 'outer signs ' + k
      m.far = FAR[k]
      m.at = [s.s[0] + t.ox, s.s[1], s.s[2] + t.oz, s.s[3]]
      own.mesh.push(m)
    })
    await prime(
      O.r,
      own.mesh.map((m) => m.geometry),
      O.lane
    )
    if (t.dead) return
    const S = O.G.solids
    if (S?.add) for (const s of r.solid) own.solid.push(S.add(...s))
    ;(t.lamps_ ||= []).push(...r.lamps)
    own.lights = r.glow
  }
  show(t) {
    const o = t.sg
    if (!o?.mesh) return
    for (const m of o.mesh) {
      this.O.group.add(m)
      m.updateMatrixWorld(true)
    }
    o.on = true
    for (const l of o.lights || []) {
      const k = Math.floor(l[0] / 64) * 4096 + Math.floor(l[1] / 64),
        g = LAMPS.glow.get(k)
      g ? g.push(l) : LAMPS.glow.set(k, [l])
      o.glow.push([k, l])
    }
    this.see(t)
  }
  hide(t) {
    const o = t.sg
    t.sg = null
    if (!o) return
    for (const [k, l] of o.glow) {
      const g = LAMPS.glow.get(k),
        i = g ? g.indexOf(l) : -1
      if (i >= 0) g.splice(i, 1)
    }
    for (const i of o.solid) this.O.G.solids.drop(i)
    for (const m of o.mesh) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    o.mat?.dispose()
    o.tex?.dispose()
  }
  see(t) {
    const e = this.O.cam.position,
      z = this.O.cam.projectionMatrix.elements[5] / 1.6
    for (const m of t.sg.mesh) {
      const d = Math.max(0, Math.hypot(m.at[0] - e.x, m.at[1] - e.y, m.at[2] - e.z) - m.at[3]) / z
      m.visible = d < m.far
      if (m.castShadow !== undefined && m.name.endsWith('0')) m.castShadow = d < 160
    }
  }
  update() {
    this.t++
    for (const t of this.O.tiles.values())
      if (t.sg?.on && t.state === 'shown' && (t.ti + t.tj * 3 + this.t) % 6 === 0) this.see(t)
  }
}
