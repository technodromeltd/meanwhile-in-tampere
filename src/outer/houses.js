// Houses of the outer tiles (section HOUS, format HS01): the two meshes of the centre (build + facade), rows of the facade table, balconies, and the
// small parts (gutters, porches, chimneys, ladders, boxes on the roofs) as one list of boxes. Everything in materials that the centre uses already.
import * as THREE from 'three'
import { QUAL } from '../quality.js'
import { prime } from '../texgpu.js'
import { propMat } from '../models.js'
import { balcGeo, balcKind, balcTint } from '../facades3d.js'
import { roofMaterial } from '../roofs.js'
const LOW = QUAL.low,
  ROW = 85,
  NT = 15,
  nap = (t) => new Promise((r) => setTimeout(r, t))
// what stands in the gardens already: no wooden terrace is built through a table. And the streets and footways (five numbers): no container on them
// a tree does not grow through a wall: stems in or at a house go, crowns end near the wall
const trim = (t, walls) => {
  const L = t.life,
    n = L?.nt || 0
  if (!n || !walls.length || t.has.has('trees')) return
  const A = L.trees,
    D = new DataView(A.buffer, A.byteOffset, A.length),
    B = walls.map((w) => {
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9
      for (let i = 1; i < w.length; i += 2) {
        a = Math.min(a, w[i])
        b = Math.max(b, w[i])
        c = Math.min(c, w[i + 1])
        d = Math.max(d, w[i + 1])
      }
      return [a - 4, b + 4, c - 4, d + 4, w]
    }),
    O = new Uint8Array(n * 10)
  let m = 0
  for (let i = 0; i < n; i++) {
    const o = i * 10,
      x = t.x0 + D.getUint16(o, true) / 16,
      z = t.z0 + D.getUint16(o + 2, true) / 16,
      h = A[o + 4] / 7,
      r = A[o + 5] / 25
    let e = 9
    for (const [a, b, c, d, w] of B) {
      if (x < a || x > b || z < c || z > d) continue
      let on = false,
        q = 9
      for (let k = 1, j = w.length - 2; k < w.length; j = k, k += 2) {
        const u = w[j],
          v = w[j + 1],
          dx = w[k] - u,
          dz = w[k + 1] - v,
          f = Math.max(0, Math.min(1, ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz || 1)))
        q = Math.min(q, Math.hypot(x - u - dx * f, z - v - dz * f))
        if (v > z !== w[k + 1] > z && x < u + (dx * (z - v)) / dz) on = !on
      }
      e = Math.min(e, on ? -q : q)
    }
    if (e < (A[o + 6] === 6 ? 0.35 : h > 3 ? 0.9 : 0.45)) continue
    O.set(A.subarray(o, o + 10), m * 10)
    if (h > 3 && r > e + 0.5) O[m * 10 + 5] = Math.max(r * 0.55, e + 0.5) * 25
    m++
  }
  L.trees = O.subarray(0, m * 10)
  L.nt = m
}
const spots = (t) => {
  const L = []
  for (const k of ['table', 'grill', 'bench', 'pot', 'tramp', 'wood', 'bin6', 'trailer', 'swing', 'lines', 'carpet'])
    for (const v of t.life?.yards?.[k] || []) L.push([v[0], v[1]])
  for (const r of [...(t.life?.roads || []).filter((r) => !r.t), ...(t.life?.walk || [])])
    for (let p = r.p || r, i = 0, w = (r.w || 2.4) / 2; i + 3 < p.length; i += 2)
      L.push([p[i], p[i + 1], p[i + 2], p[i + 3], r.c ? w + 3.6 : w])
  for (let w = t.yard?.w || [], i = 0; i < w.length; i += 5) L.push(w.slice(i, i + 5))
  return L
}
export class Houses {
  name = 'houses'
  constructor(O) {
    this.O = O
    this.lines = null
  }
  // the walls need the table and the material of the photographed facades; without them the painted walls are used
  async wait() {
    const f = this.O.G.facades
    for (let i = 0; i < 400 && f && (f.state === 'waiting' || f.state === 'loading'); i++) await nap(150)
    this.on = !!(f && f.state === 'on' && f.tt)
    if (this.on) this.lines = new Uint8Array(f.tt.image.height - f.row0)
    this.f = f
    this.mats()
  }
  mats() {
    if (this.pm) return
    this.pm = propMat()
    this.rm = roofMaterial()
    const b = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    this.box = b
    this.bg = [0, 1, 2, 3].map((k) => [balcGeo(k), balcGeo(k, true)])
  }
  // ---- whole lines of the table (85 walls each)
  take(n) {
    const L = this.lines
    for (let i = 0; i + n <= L.length; i++) {
      let k = 0
      while (k < n && !L[i + k]) k++
      if (k === n) {
        L.fill(1, i, i + n)
        return i
      }
      i += k
    }
    return -1
  }
  rows(y, h, d) {
    // y: line in the texture
    const r = this.O.r,
      gl = r.getContext(),
      S = r.state
    if (!r.properties.get(this.f.tt).__webglTexture) r.initTexture(this.f.tt)
    S.activeTexture(gl.TEXTURE0)
    S.bindTexture(gl.TEXTURE_2D, r.properties.get(this.f.tt).__webglTexture)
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
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, ROW * NT, h, gl.RGBA, gl.FLOAT, d)
  }
  boxes(q, name) {
    const g = new THREE.BufferGeometry()
    for (const a of ['position', 'normal']) g.setAttribute(a, this.box.attributes[a])
    g.setIndex(this.box.index)
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(q.T, 1))
    const m = new THREE.InstancedMesh(g, this.rm, 0)
    m.instanceMatrix = new THREE.InstancedBufferAttribute(q.M, 16)
    m.instanceColor = new THREE.InstancedBufferAttribute(q.C, 3)
    m.count = q.n
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.s[0], q.s[1], q.s[2]), q.s[3])
    m.receiveShadow = true
    m.castShadow = false
    m.name = name
    return m
  }
  async add(t) {
    if (!t.sec.HOUS || t.sec.HOUS.byteLength < 24) return
    const { O } = this,
      me = (t.houses = { mesh: [], geo: [], line: -1, n: 0, vis: [] })
    const sg = await O.signs?.data(t)
    let r = await O.work(
      'houses.build',
      t.sec.HOUS,
      t.g.H,
      !this.on,
      sg?.f || sg?.x ? { f: sg.f, x: sg.x } : null,
      spots(t)
    )
    if (t.dead) return
    let y = -1,
      n = 0
    if (this.on && r.rows) {
      n = Math.ceil(r.rows / ROW)
      y = this.take(n)
      if (y < 0) {
        this.full = (this.full || 0) + 1
        r = await O.work('houses.build', t.sec.HOUS, t.g.H, true, sg?.x ? { x: sg.x } : null, spots(t))
        if (t.dead) return
      } else {
        me.line = y
        me.n = n
      }
    }
    let t0 = performance.now()
    const cut = async () => {
      me.ms = Math.max(me.ms || 0, performance.now() - t0)
      await O.pause()
      t0 = performance.now()
    }
    await cut()
    const at = (o) => {
        o.position.set(t.ox, 0, t.oz)
        o.updateMatrix()
        o.matrixAutoUpdate = false
        me.mesh.push(o)
        return o
      },
      sph = (g, s) => {
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3])
        return g
      },
      jobs = []
    {
      const g = sph(new THREE.BufferGeometry(), r.sb)
      g.setAttribute('position', new THREE.BufferAttribute(r.P, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(r.T, 2))
      g.setAttribute('normal', new THREE.BufferAttribute(r.N, 4, true))
      g.setAttribute('aD', new THREE.BufferAttribute(r.D, 4))
      g.setAttribute('aC', new THREE.BufferAttribute(r.C, 4, true))
      g.setIndex(new THREE.BufferAttribute(r.I, 1))
      const m = at(new THREE.Mesh(g, O.buildMat))
      m.castShadow = m.receiveShadow = true
      m.name = 'outer roofs'
      me.geo.push(g)
    }
    if (y >= 0) {
      const f = this.f,
        b0 = (f.row0 + y) * ROW,
        V = r.V
      for (let i = 6; i < V.length; i += 7) V[i] += b0
      const F = new Float32Array(n * ROW * NT * 4)
      F.set(r.F)
      await cut()
      if (t.dead) return
      me.facade = { V, I: r.VI, F: r.F, row: b0, balconies: r.balc }
      for (let k = 0; k < n; k += 8) {
        const h = Math.min(8, n - k)
        jobs.push(
          O.lane.add(
            () => t.dead || this.rows(f.row0 + y + k, h, F.subarray(k * ROW * 60, (k + h) * ROW * 60)),
            h * ROW * 240
          )
        )
      }
      const g = sph(new THREE.BufferGeometry(), r.sf),
        ib = new THREE.InterleavedBuffer(V, 7)
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0))
      g.setAttribute('normal', new THREE.BufferAttribute(r.VN, 4, true))
      g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 2, 4))
      g.setAttribute('aR', new THREE.InterleavedBufferAttribute(ib, 1, 6))
      g.setIndex(new THREE.BufferAttribute(r.VI, 1))
      me.geo.push(g)
      const m = at(new THREE.Mesh(g, f.mat))
      m.castShadow = m.receiveShadow = true
      m.renderOrder = 5
      m.name = 'outer walls'
      const z = at(new THREE.Mesh(g, f.zm))
      z.renderOrder = -12
      z.name = 'outer walls depth'
      me.vis.push([z, r.sf, 140, 0])
    }
    jobs.push(prime(O.r, me.geo.slice(), O.lane))
    await cut()
    if (r.big.n) {
      const m = at(this.boxes(r.big, 'outer house parts'))
      me.vis.push([m, r.big.s, LOW ? 160 : 340, LOW ? 0 : 70])
      me.geo.push(m.geometry)
    }
    if (r.small.n && !LOW) {
      const m = at(this.boxes(r.small, 'outer small parts'))
      me.vis.push([m, r.small.s, 90, 0])
      me.geo.push(m.geometry)
    }
    // balconies: near and far form, one list a kind
    if (r.balc.length) {
      const M = new THREE.Matrix4(),
        q = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0),
        p = new THREE.Vector3(),
        s = new THREE.Vector3(),
        c = new THREE.Color()
      for (let k = 0; k < 4; k++) {
        const L = r.balc.filter((v) => balcKind(v) === k)
        if (!L.length) continue
        const m = new THREE.InstancedMesh(this.bg[k][1], this.pm, L.length)
        L.forEach((v, i) => {
          m.setMatrixAt(
            i,
            M.compose(p.set(v[0] - t.ox, v[1], v[2] - t.oz), q.setFromAxisAngle(up, v[3]), s.set(v[4], 1, 1))
          )
          m.setColorAt(i, c.setRGB(...balcTint(v)))
        })
        m.computeBoundingSphere()
        const b = m.boundingSphere
        m.receiveShadow = true
        m.castShadow = false
        m.name = 'outer balconies ' + k
        at(m)
        me.vis.push([m, [b.center.x, b.center.y, b.center.z, b.radius], LOW ? 220 : 520, LOW ? 0 : 60, this.bg[k]])
        await cut()
      }
    }
    if (r.stay?.length && t.life?.cars) t.life.cars = t.life.cars.concat(r.stay)
    t.doors_ = r.glow
    trim(t, r.coll.concat(r.pads || []))
    for (const w of r.coll) t.walls.push(w)
    me.stat = r.stat
    await cut()
    await Promise.all(jobs)
    if (t.state !== 'shown') t.sec.HOUS = null
  }
  show(t) {
    const me = t.houses
    if (!me?.mesh) return
    if (!me.releaseRoof && me.geo[0]?.index?.count) me.releaseRoof = this.O.parkourMap?.addRoofs(me.geo[0], t.ox, t.oz)
    if (me.facade && !me.grips) {
      const { V, I, F, row, balconies } = me.facade,
        owner = (me.grips = new Set())
      this.f.handholds.mesh(V, I, F, NT, { ox: t.ox, oz: t.oz, row, owner })
      this.f.handholds.balconies(balconies, balcKind, owner)
    }
    for (const m of me.mesh) {
      this.O.group.add(m)
      m.updateMatrixWorld(true)
    }
    me.on = true
    this.see(t)
  }
  hide(t) {
    const me = t.houses
    if (!me?.mesh) return
    me.releaseRoof?.()
    if (me.grips) this.f.handholds.remove(me.grips)
    for (const m of me.mesh) {
      m.removeFromParent()
      if (m.isInstancedMesh) {
        m.instanceMatrix = m.instanceMatrix
        m.dispose()
      }
    }
    for (const g of me.geo) {
      if (g.attributes.position === this.box?.attributes.position) {
        g.deleteAttribute('position')
        g.deleteAttribute('normal')
        g.index = null
      }
      g.dispose()
    }
    if (me.line >= 0) this.lines.fill(0, me.line, me.line + me.n)
    t.houses = null
  }
  // what is worth drawing from here
  see(t) {
    const c = this.O.cam,
      e = c.position,
      z = c.projectionMatrix.elements[5] / 1.6
    for (const [m, s, d, sh, lod] of t.houses.vis) {
      const k = Math.max(0, Math.hypot(s[0] + t.ox - e.x, s[1] - e.y, s[2] + t.oz - e.z) - s[3]) / z
      m.visible = k < d
      if (sh) m.castShadow = k < sh
      if (lod) {
        const g = lod[k < 45 ? 0 : 1]
        if (m.geometry !== g) m.geometry = g
      }
    }
  }
  update() {
    this.k = (this.k || 0) + 1
    for (const t of this.O.tiles.values())
      if (t.state === 'shown' && t.houses?.on && (t.ti + t.tj + this.k) % 4 === 0) this.see(t)
  }
}
