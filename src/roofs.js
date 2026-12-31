import * as THREE from 'three'
import { U, patch } from './shared.js'
import { DISTANCE, QUAL } from './quality.js'
import { pause } from './gpuq.js'
import { BOX } from './solids.js'
// What stands on the roofs: lift houses, ventilation boxes, pipes, skylights, solar panels, chimneys and the metal edge round flat roofs. The places
// follow from the roof surfaces that are really drawn (after the hand-built models have taken theirs out of the mesh), so nothing hangs in the air.
// All pieces are one box; colour and size belong to the instance. Two meshes for each square of 512 m: large pieces, and small ones only near.
const LOW = QUAL.low,
  CS = 512,
  SOLAR = 1,
  GLASS = 2
const MET = [
    [0.3, 0.31, 0.32],
    [0.2, 0.21, 0.22],
    [0.42, 0.42, 0.41],
    [0.12, 0.125, 0.13]
  ],
  EDGE = [
    [0.34, 0.35, 0.36],
    [0.1, 0.1, 0.105],
    [0.17, 0.085, 0.06],
    [0.24, 0.25, 0.26],
    [0.1, 0.17, 0.14],
    [0.46, 0.46, 0.45]
  ],
  WALLS = [
    [0.4, 0.39, 0.37],
    [0.24, 0.25, 0.26],
    [0.3, 0.3, 0.3],
    [0.16, 0.095, 0.072],
    [0.34, 0.32, 0.28],
    [0.15, 0.155, 0.16],
    [0.22, 0.225, 0.23]
  ],
  CHIM = [
    [0.22, 0.095, 0.065],
    [0.17, 0.08, 0.06],
    [0.42, 0.39, 0.34],
    [0.09, 0.09, 0.095]
  ]
const rnd = (s) => () => {
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function roofMaterial() {
  const m = patch(
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    {
      vd: 'attribute float aT; varying vec3 vB_; flat varying vec4 vT_;',
      vb: 'vB_=position; vT_=vec4(aT,length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));',
      fd: 'varying vec3 vB_; flat varying vec4 vT_;',
      fm: `{ float n_=texture2D(tW,vW.xz*.31+vW.y*.17).b,t_=vT_.x; vec3 c=vec3(.82+.4*(n_-.2)); bool up_=gN.y>.5; if(!up_) c*=mix(.62,1.,smoothstep(0.,.35,vB_.y)); gR=.75;
 vec3 q_=vB_*vT_.yzw; if(t_<.5){ if(up_&&min(vT_.y,vT_.w)>1.8){ vec2 e_=min(q_.xz+vT_.yw*.5,vT_.yw*.5-q_.xz); c*=min(e_.x,e_.y)<.14?1.25:.45; } else if(!up_&&vT_.z>.7&&vT_.y<4.&&length(fwidth(vW))<.12) c*=.72+.28*step(.35,fract(vW.y*9.)); }
 else if(t_<1.5){ if(up_){ vec2 g_=abs(fract(q_.xz/vec2(1.05,1.6))-.5); float f_=length(fwidth(q_.xz)); c=vec3(.10,.13,.22)*(1.+smoothstep(.46,.49,max(g_.x,g_.y))*2.*smoothstep(.4,.05,f_)); gR=.18; } }
 else if(t_>2.5){ c=vec3(.93+.35*(n_-.2)); gR=.7; float l_=vT_.y>vT_.z?vB_.x*vT_.y:vB_.y*vT_.z; c*=.94+.12*textureLod(tW,vec2(l_*.13+vW.x,vB_.z+vB_.y),2.).a; } else if(up_){ c=vec3(1.); gR=.12; }
 if(up_) c=mix(c,t_>2.5?vec3(.85)/max(vColor.rgb,vec3(.02)):vec3(2.6),uSnow*(t_>1.5&&t_<2.5?.6:.9)); diffuseColor.rgb=c*(1.-.3*uWet*(1.-uSnow)); if(t_>2.5){ gE=diffuseColor.rgb*vColor.rgb*lampL(vW,1.5); if(t_>3.5) gE+=vColor.rgb*uNight*4.; } }`
    },
    'roofs'
  )
  m.name = 'roof pieces'
  return m
}
// height of the highest surface at a place when it is flat, else 0: triangles seen from above, in squares of 4 m
async function fromAbove(ms, wait) {
  const T = [],
    cell = new Map(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3(),
    M = new THREE.Matrix4()
  let k = 0
  for (const o of ms) {
    const g = o.geometry,
      P = g.attributes.position,
      I = g.index,
      cnt = I ? I.count : P.count,
      m = [].concat(o.material)[0],
      two = m.side === THREE.DoubleSide,
      back = m.side === THREE.BackSide
    for (let q = 0; q < (o.isInstancedMesh ? o.count : 1); q++) {
      M.copy(o.matrixWorld)
      if (o.isInstancedMesh) {
        o.getMatrixAt(q, M)
        M.premultiply(o.matrixWorld)
      }
      for (let i = 0; i + 2 < cnt; i += 3) {
        if (!(++k & 255)) await wait()
        const v = (j) => (I ? I.getX(i + j) : i + j)
        a.fromBufferAttribute(P, v(0))
        b.fromBufferAttribute(P, v(1))
        c.fromBufferAttribute(P, v(2))
        n.subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize()
        const up = n.y > 0.95
        a.applyMatrix4(M)
        b.applyMatrix4(M)
        c.applyMatrix4(M)
        const D = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
        if (Math.abs(D) < 1e-6 || (!two && (back ? D > 0 : D < 0))) continue
        const t = T.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, up]) - 1
        for (let x = Math.floor(Math.min(a.x, b.x, c.x) / 4); x <= Math.floor(Math.max(a.x, b.x, c.x) / 4); x++)
          for (let z = Math.floor(Math.min(a.z, b.z, c.z) / 4); z <= Math.floor(Math.max(a.z, b.z, c.z) / 4); z++) {
            const e = x * 65536 + z,
              l = cell.get(e)
            l ? l.push(t) : cell.set(e, [t])
          }
      }
    }
  }
  return (x, z) => {
    let y = -1e9,
      up = false
    for (const i of cell.get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || []) {
      const t = T[i],
        d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]),
        u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d,
        v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d
      if (u < 0 || v < 0 || u + v > 1) continue
      const h = t[1] * u + t[4] * v + t[7] * (1 - u - v)
      if (h > y && h < 190) {
        y = h
        up = t[9]
      }
    }
    return up ? y : 0
  }
}
export class Roofs {
  constructor(scene, camera, W, land) {
    Object.assign(this, { scene, cam: camera, W, land, state: 'waiting', cells: new Map(), n: 0 })
  }
  put(big, x, y, z, a, l, h, w, c, t = 0) {
    const k = Math.floor(x / CS) * 64 + Math.floor(z / CS)
    let q = this.cells.get(k)
    if (!q) this.cells.set(k, (q = [[], []]))
    q[big ? 0 : 1].push([x, y, z, a, l, h, w, c, t])
    // Keep broad-phase boxes consistent with the instances on this preset.
    if ((big || !LOW) && h > 0.46 && t < 3) this.W.solid?.add(BOX, x, z, a, l / 2, w / 2, 0.01, y, y + h)
  }
  async start() {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    let t0 = performance.now()
    const wait = async () => {
      if (performance.now() - t0 > 4) {
        await pause()
        t0 = performance.now()
      }
    }
    try {
      this.paint()
      for (const m of this.W.chunks) {
        await wait()
        await this.chunk(m.geometry, wait)
      }
      await this.station(wait)
      await this.build()
      this.state = 'ready'
      this.belt()
      await this.boats()
    } catch (e) {
      this.state = 'none'
      console.warn('roofs stay bare,', e.message)
    }
  }
  // houses whose colour the map does not know: the power station at Naistenlahti is a white metal box without windows, its thin chimney brown, the chimney of Tampella brick
  paint() {
    const L = [
      [771, 779, -1228, -1220, 1, [122, 92, 74]],
      [741, 753, -1303, -1291, 7, [222, 220, 214]],
      [69, 81, -847, -835, 1, [150, 78, 58]],
      [700, 805, -1345, -1190, 5, [226, 224, 218]]
    ]
    for (const m of this.W.chunks) {
      const g = m.geometry,
        b = g.boundingSphere,
        P = g.attributes.position.array,
        D = g.attributes.aD,
        C = g.attributes.aC
      let hit = 0
      for (const [x0, x1, z0, z1, st, c] of [...L].reverse()) {
        if (
          b.center.x + b.radius < x0 ||
          b.center.x - b.radius > x1 ||
          b.center.z + b.radius < z0 ||
          b.center.z - b.radius > z1
        )
          continue
        for (let i = 0; i < P.length / 3; i++) {
          const x = P[i * 3],
            z = P[i * 3 + 2],
            o = i * 4
          if (x < x0 || x > x1 || z < z0 || z > z1 || D.array[o + 2] > 7) continue
          D.array[o + 2] = st
          C.array[o] = c[0]
          C.array[o + 1] = c[1]
          C.array[o + 2] = c[2]
          if (st < 5 || st === 7 || C.array[o + 3] < 128) C.array[o + 3] = 0
          hit++
        }
      }
      if (hit) D.needsUpdate = C.needsUpdate = true
    }
  }
  // the railway station is a hand-built model: its flat roofs are felt out from above
  async station(wait) {
    const it = this.land?.items?.find((l) => l.name === 'station')
    if (!it) return
    const ms = []
    this.land.group.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return
      const b = (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere))
        .clone()
        .applyMatrix4(o.matrixWorld)
      if (b.radius < 200 && Math.hypot(b.center.x - it.origin[0], b.center.z - it.origin[2]) < b.radius + 30) ms.push(o)
    })
    if (!ms.length) return
    const at = await fromAbove(ms, wait),
      R = rnd(77),
      used = []
    for (const ring of it.footprint) {
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9
      for (const [x, z] of ring) {
        a = Math.min(a, x)
        b = Math.max(b, x)
        c = Math.min(c, z)
        d = Math.max(d, z)
      }
      for (let i = 0; i < 46; i++) {
        const x = a + R() * (b - a),
          z = c + R() * (d - c),
          big = i < 10,
          r = big ? 3 : 0.9,
          y = at(x, z)
        await wait()
        if (
          !y ||
          y - this.W.height(x, z) < 4.5 ||
          y > 125 ||
          used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r)
        )
          continue
        if (
          [
            [r, r],
            [-r, r],
            [r, -r],
            [-r, -r]
          ].some(([u, v]) => Math.abs(at(x + u, z + v) - y) > 0.15)
        )
          continue
        used.push([x, z, r])
        const w = it.yaw ?? 0
        if (big) this.put(1, x, y + 0.15, z, w + (i & 1 ? 0 : Math.PI / 2), 5, 0.55, 0.8, MET[i & 3])
        else if (i % 3 === 0) this.put(1, x, y, z, w, 1.1, 0.9, 1.1, MET[i & 3])
        else this.put(1, x, y, z, w, 0.34, 0.8, 0.34, MET[1])
      }
    }
  }
  // the slanting fuel conveyor of the power station, on legs
  belt() {
    const a = new THREE.Vector3(730, 146, -1220),
      b = new THREE.Vector3(771, 113, -1131),
      g = new THREE.BoxGeometry(1, 1, 1),
      m = patch(new THREE.MeshStandardMaterial({ color: 0xa9acae, roughness: 0.7 }), { fm: 'gR=.7;' }, 'farbelt'),
      G = [],
      add = (x, y, z, w, h, l) => {
        const o = new THREE.Object3D()
        o.position.set(x, y, z)
        o.scale.set(w, h, l)
        G.push(o)
        return o
      }
    const c = a.clone().lerp(b, 0.5),
      o = add(c.x, c.y, c.z, 3.6, 3.8, a.distanceTo(b))
    o.lookAt(b)
    for (const t of [0.3, 0.55, 0.8]) {
      const p = a.clone().lerp(b, t),
        y = this.W.height(p.x, p.z)
      for (const s of [-1.5, 1.5]) if (p.y - y > 3) add(p.x + s, (p.y + y) / 2 - 1, p.z, 0.7, p.y - y - 1.5, 0.7)
    }
    const q = new THREE.InstancedMesh(g, m, G.length)
    G.forEach((o, i) => {
      o.updateMatrix()
      q.setMatrixAt(i, o.matrix)
    })
    q.computeBoundingSphere()
    q.name = 'conveyor'
    q.receiveShadow = true
    q.matrixAutoUpdate = false
    this.scene.add(q)
    this.conv = q
  }
  // boats at the piers as they look from afar: the real ones (props3d.js) end at 420 m, these begin there. Away in winter
  async boats() {
    const J = await fetch(import.meta.env.BASE_URL + 'photo/trees/props.json').then((r) => r.json()),
      L = J.boat.filter(([x, z]) => this.W.water(x, z) > -90)
    if (!L.length) return
    const V = [],
      K = [],
      box = (x0, x1, y0, y1, z0, z1, c, tip = 0) => {
        const p = (x, y, z) => [z === z0 && tip ? x * 0.12 : x, y, z],
          a = [
            p(x0, y0, z0),
            p(x1, y0, z0),
            p(x1, y0, z1),
            p(x0, y0, z1),
            p(x0, y1, z0),
            p(x1, y1, z0),
            p(x1, y1, z1),
            p(x0, y1, z1)
          ]
        for (const f of [
          [4, 7, 6, 5],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0]
        ])
          for (const k of [0, 1, 2, 0, 2, 3]) {
            V.push(...a[f[k]])
            K.push(c)
          }
      }
    box(-1.25, 1.25, 0, 0.95, -4, 3.6, 0, 1)
    box(-0.8, 0.8, 0.95, 1.6, -1.6, 1.4, 1)
    box(-0.07, 0.07, 0.95, 11.5, -0.9, -0.76, 2)
    box(-0.06, 0.06, 2.1, 2.3, -0.8, 2.9, 3)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3))
    g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1))
    g.computeVertexNormals()
    const A = new Float32Array(L.length * 4),
      B = new Float32Array(L.length * 2)
    L.forEach(([x, z, a, k, c], i) => {
      A.set([x, this.W.water(x, z) - 0.1, z, a], i * 4)
      B.set([k * 8 + (c & 7), ((Math.imul(i + 3, 2654435) >>> 8) & 255) / 255], i * 2)
    })
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(A, 4))
    g.setAttribute('iQ', new THREE.InstancedBufferAttribute(B, 2))
    g.instanceCount = L.length
    const m = new THREE.Mesh(
      g,
      patch(
        new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }),
        {
          vd: 'uniform vec3 uDetail; attribute float aK; attribute vec4 iP; attribute vec2 iQ; flat varying vec2 vK_;',
          vn: '{ float c_=cos(iP.w),s_=sin(iP.w); objectNormal=vec3(objectNormal.x*c_+objectNormal.z*s_,objectNormal.y,-objectNormal.x*s_+objectNormal.z*c_); }',
          vb: `{ float c_=cos(iP.w),s_=sin(iP.w),z_=.62+.5*iQ.y,d_=distance(cameraPosition,iP.xyz); vec3 p_=position*vec3(z_,z_,z_); if(aK>1.5){ p_.x*=1.+d_*.0008; if(fract(iQ.y*7.7)>.48) p_*=0.; } if(distance(uDetail,iP.xyz)<414.) p_*=0.; transformed=vec3(p_.x*c_+p_.z*s_,p_.y,-p_.x*s_+p_.z*c_)+iP.xyz; vK_=vec2(aK,iQ.y); }`,
          fd: 'flat varying vec2 vK_;',
          fm: `{ float r_=fract(vK_.y*13.1); vec3 c=vK_.x<.5?(r_<.72?vec3(.62,.62,.60):r_<.84?vec3(.07,.10,.19):r_<.93?vec3(.22,.12,.06):vec3(.30,.05,.04)):vK_.x<1.5?vec3(.42,.43,.44):vK_.x<2.5?vec3(.40,.41,.42):mix(vec3(.10,.14,.26),vec3(.55),step(.5,r_)); if(vK_.x<.5&&gN.y>.6) c=mix(c,vec3(.36,.31,.25),.55); diffuseColor.rgb=c; gR=.5; }`
        },
        'farboats'
      )
    )
    m.name = 'far boats'
    {
      const b = new THREE.Box3(),
        v = new THREE.Vector3()
      for (let i = 0; i < A.length; i += 4) b.expandByPoint(v.set(A[i], A[i + 1], A[i + 2]))
      g.boundingSphere = b.getBoundingSphere(new THREE.Sphere())
      g.boundingSphere.radius += 15
      if (import.meta.env.DEV) console.log('boats', L.length, b.min.toArray(), b.max.toArray())
    }
    m.matrixAutoUpdate = false
    m.receiveShadow = true
    this.fleet = m
    this.scene.add(m)
  }
  // roof triangles of one square of the town, joined to whole roofs by their shared corners
  async chunk(g, wait) {
    const P = g.attributes.position.array,
      D = g.attributes.aD.array,
      N = g.attributes.normal.array,
      I = g.index.array,
      F = new Map(),
      T = [],
      up = []
    const find = (a) => {
        while (up[a] !== a) a = up[a] = up[up[a]]
        return a
      },
      id = (v) => {
        const k =
          Math.round(P[v * 3] * 20) +
          ',' +
          Math.round(P[v * 3 + 2] * 20) +
          ',' +
          Math.round(P[v * 3 + 1] * 5) +
          ',' +
          D[v * 4 + 3]
        let i = F.get(k)
        if (i === undefined) {
          F.set(k, (i = up.length))
          up.push(i)
        }
        return i
      }
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i],
        st = D[a * 4 + 2]
      if (st < 20 || st > 22 || N[a * 4 + 1] < 45) continue
      if (st === 21 && D[a * 4] < 32) continue
      const b = I[i + 1],
        c = I[i + 2]
      if (a === b || b === c || a === c) continue
      const x = P[a * 3],
        z = P[a * 3 + 2],
        ar = Math.abs((P[b * 3] - x) * (P[c * 3 + 2] - z) - (P[c * 3] - x) * (P[b * 3 + 2] - z)) / 2
      if (ar < 0.05) continue
      const p = id(a),
        q = id(b),
        r = id(c)
      T.push([a, b, c, ar, p, q, r])
      up[find(q)] = find(p)
      up[find(r)] = find(p)
      if (!(T.length & 511)) await wait()
    }
    const R = new Map()
    for (const t of T) {
      const k = find(t[4])
      let r = R.get(k)
      if (!r) R.set(k, (r = { t: [], A: 0, y1: -1e9, y0: 1e9 }))
      r.t.push(t)
      r.A += t[3]
      for (let j = 0; j < 3; j++) {
        const y = P[t[j] * 3 + 1]
        if (y > r.y1) r.y1 = y
        if (y < r.y0) r.y0 = y
      }
    }
    for (const r of R.values()) {
      if (r.A > 45) {
        this.roof(r, P, D)
        await wait()
      }
    }
  }
  roof(r, P, D) {
    const W = this.W,
      a0 = r.t[0][0],
      x0 = P[a0 * 3],
      z0 = P[a0 * 3 + 2],
      R = rnd((Math.round(x0 * 7) * 73856093) ^ (Math.round(z0 * 7) * 19349663)),
      h = r.y1 - W.height(x0, z0)
    if (h < 3) return
    const flat = r.y1 - r.y0 < 0.35,
      E = new Map(),
      pick = (l) => l[(R() * l.length) | 0],
      A = r.A
    for (const t of r.t)
      for (const [a, b, p, q] of [
        [t[0], t[1], t[4], t[5]],
        [t[1], t[2], t[5], t[6]],
        [t[2], t[0], t[6], t[4]]
      ]) {
        const k = p < q ? p * 1e6 + q : q * 1e6 + p
        E.has(k) ? E.set(k, null) : E.set(k, [P[a * 3], P[a * 3 + 2], P[b * 3], P[b * 3 + 2]])
      }
    const B = [...E.values()].filter(Boolean)
    if (B.length < 3) return
    let L = 0,
      ang = 0
    for (const [a, b, c, d] of B) {
      const l = Math.hypot(c - a, d - b)
      if (l > L) {
        L = l
        ang = Math.atan2(-(d - b), c - a)
      }
    }
    const edge = (x, z) => {
      let m = 1e9
      for (const [a, b, c, d] of B) {
        const dx = c - a,
          dz = d - b,
          t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))),
          q = (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2
        if (q < m) m = q
      }
      return Math.sqrt(m)
    }
    const used = [],
      spot = (rad, top, tries = 9) => {
        for (let i = 0; i < tries; i++) {
          let s = R() * A,
            t = r.t[0]
          for (const q of r.t) {
            s -= q[3]
            if (s <= 0) {
              t = q
              break
            }
          }
          let u = R(),
            v = R()
          if (u + v > 1) {
            u = 1 - u
            v = 1 - v
          }
          const [a, b, c] = t,
            f = (k) => P[a * 3 + k] + (P[b * 3 + k] - P[a * 3 + k]) * u + (P[c * 3 + k] - P[a * 3 + k]) * v,
            x = f(0),
            y = f(1),
            z = f(2)
          if (top && y < top) continue
          if (edge(x, z) < rad + 0.35) continue
          if (used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + rad)) continue
          if (W.house(x, z, y + 0.7)) continue
          used.push([x, z, rad])
          return [x, y, z]
        }
        return null
      }
    const q90 = () => ang + (R() < 0.5 ? 0 : Math.PI / 2),
      many = (n, max) => Math.min(max, Math.floor(n + R()))
    if (flat) {
      const y = r.y1,
        met = pick(MET),
        house = pick(WALLS)
      if (A > 150 && h > 9)
        for (let i = many(0.6 + A / 800, 4); i > 0; i--) {
          const p = spot(2.6, 0, 14)
          if (p) this.put(1, p[0], y - 0.05, p[2], q90(), 3 + R() * 2.6, 2.1 + R() * 1.1, 2.6 + R() * 1.2, house)
        }
      if (A > 520)
        for (let i = many(A / 900, 6); i > 0; i--) {
          const p = spot(3, 0, 14)
          if (!p) continue
          const a = q90(),
            l = 3.5 + R() * 3.5
          this.put(1, p[0], y + 0.25, p[2], a, l, 1.5 + R() * 0.8, 1.8 + R() * 0.7, pick(MET))
          const d = l / 2 + 2.6,
            e = [p[0] + Math.cos(a) * d, p[2] - Math.sin(a) * d]
          if (edge(...e) > 3 && !W.house(e[0], e[1], y + 0.7)) this.put(1, e[0], y + 0.3, e[1], a, 5, 0.6, 0.7, met)
        }
      if (A > 420 && R() < 0.13) {
        const s = Math.sin(ang),
          c = Math.cos(ang),
          p = spot(5, 0, 20)
        if (p)
          for (let i = -3; i < 4; i++)
            for (let j = -1; j < 2; j++) {
              const x = p[0] + s * i * 2.5 + c * j * 9.2,
                z = p[2] + c * i * 2.5 - s * j * 9.2
              if (edge(x, z) > 4.9 && !W.house(x, z, y + 0.7)) {
                this.put(1, x, y + 0.12, z, ang, 8.4, 0.34, 1.6, [1, 1, 1], SOLAR)
                used.push([x, z, 4.5])
              }
            }
      }
      if (h > 5.5)
        for (let i = many(A / 105, 22); i > 0; i--) {
          const p = spot(0.9)
          if (p) this.put(R() < 0.5, p[0], y, p[2], q90(), 0.8 + R() * 1.1, 0.7 + R() * 0.8, 0.8 + R() * 0.5, pick(MET))
        }
      if (h > 6 && R() < 0.32)
        for (let i = many(A / 75, 14); i > 0; i--) {
          const p = spot(0.9)
          if (p) this.put(0, p[0], y, p[2], ang, 1.3, 0.38, 1.3, [0.42, 0.47, 0.5], GLASS)
        }
      if (h > 5.5)
        for (let i = many(A / 42, 34); i > 0; i--) {
          const p = spot(0.3, 0, 4)
          if (p) this.put(0, p[0], y, p[2], ang, 0.32, 0.5 + R() * 0.6, 0.32, met)
        }
      if (A > 80) {
        const c = pick(EDGE)
        for (const [a, b, d, e] of B) {
          const l = Math.hypot(d - a, e - b)
          if (l > 1.6)
            this.put(0, (a + d) / 2, y - 0.08, (b + e) / 2, Math.atan2(-(e - b), d - a), l + 0.12, 0.36, 0.3, c)
        }
      }
    } else if (h > 6 && r.y0 - W.height(x0, z0) > 3.4 && A > 70) {
      const c = pick(CHIM),
        top = r.y1 - Math.min(2.2, (r.y1 - r.y0) * 0.45)
      for (let i = many(0.4 + A / 130, 7); i > 0; i--) {
        const p = spot(0.8, top, 24)
        if (p) {
          const H = r.y1 - p[1] + 0.9 + R() * 0.7
          this.put(1, p[0], p[1] - 0.5, p[2], q90(), 1 + R() * 1.1, H + 0.5, 0.75 + R() * 0.2, c)
          this.put(0, p[0], p[1] + H, p[2], ang, 1.5, 0.08, 1.1, [0.13, 0.135, 0.14])
        }
      }
      for (let i = many(A / 85, 14); i > 0; i--) {
        const p = spot(0.35)
        if (p) this.put(0, p[0], p[1] - 0.3, p[2], ang, 0.34, 1.0 + R() * 0.4, 0.34, [0.16, 0.165, 0.17])
      }
      if (R() < 0.22)
        for (let i = many(A / 90, 8); i > 0; i--) {
          const p = spot(1)
          if (p && p[1] < top) this.put(0, p[0], p[1] - 0.25, p[2], ang, 0.9, 0.5, 0.9, [0.3, 0.34, 0.37], GLASS)
        }
    }
  }
  async build() {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      I = [...box.index.array].filter((_, i) => !(i >= 18 && i < 24)),
      mat = roofMaterial(),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      p = new THREE.Vector3(),
      s = new THREE.Vector3(),
      c = new THREE.Color()
    this.mesh = []
    this.group = new THREE.Group()
    this.group.name = 'roofs' // no underside
    for (const [k, two] of this.cells)
      for (const small of LOW ? [0] : [0, 1]) {
        const L = two[small]
        if (!L.length) continue
        const g = new THREE.BufferGeometry()
        for (const a of ['position', 'normal']) g.setAttribute(a, box.attributes[a])
        g.setIndex(I)
        g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Uint8Array(L.map((o) => o[8])), 1))
        const m = new THREE.InstancedMesh(g, mat, L.length)
        L.forEach((o, i) => {
          M.compose(p.set(o[0], o[1], o[2]), q.setFromAxisAngle(up, o[3]), s.set(o[4], o[5], o[6]))
          m.setMatrixAt(i, M)
          m.setColorAt(i, c.setRGB(...o[7]))
        })
        m.computeBoundingSphere()
        m.matrixAutoUpdate = false
        m.receiveShadow = true
        m.castShadow = false
        m.visible = false
        this.group.add(m)
        this.mesh.push([m, small, m.boundingSphere.center, m.boundingSphere.radius])
        this.n += L.length
        await pause()
      }
    this.cells = null
    this.scene.add(this.group)
  }
  update() {
    if (this.state !== 'ready') return
    if (this.fleet) this.fleet.visible = U.uSnow.value < 0.5
    const focus = DISTANCE.focus,
      e = focus ?? this.cam.position,
      up = Math.min(1, Math.max(0, (e.y - this.W.height(e.x, e.z) - 12) / 50))
    if (this.conv) {
      const d = Math.hypot(e.x - 750, e.z + 1175)
      this.conv.visible = d < (900 + 2400 * up) * DISTANCE.facades
      this.conv.castShadow = d < 400
    }
    const z = focus ? 1 : this.cam.projectionMatrix.elements[5] / 1.6
    for (const [m, small, c, r] of this.mesh) {
      const d = Math.max(0, c.distanceTo(e) - r) / z,
        limit = LOW ? 260 : small ? 200 + 420 * up : 700 + 1700 * up,
        retain = !LOW && !focus && m.visible ? 1.06 : 1
      m.visible = d < limit * DISTANCE.facades * retain
      m.castShadow = !LOW && !small && d < 260 * DISTANCE.facades
    }
  }
}
