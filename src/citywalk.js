import * as THREE from 'three'
import { ARRIVE } from './arrive.js'
import { key } from './keyname.js'
import { readJSON, write } from './store.js'
// A guided walk through the middle of the town, from the station to the harbour. Key K starts it, stops it and goes on where it was left.
export const STOPS = [
  [
    'Rautatieasema',
    'The railway came to Tampere in 1876. This station with its clock tower is from 1936. Hämeenkatu, the main street, begins right in front of it.'
  ],
  [
    'Tuomiokirkko',
    'Lars Sonck built the cathedral of grey granite in 1907. The paintings inside are by Hugo Simberg and Magnus Enckell. The door in the west front is open: go through the gate in the wall.'
  ],
  [
    'Vapriikki',
    'Engines, turbines and locomotives were made in these halls of the Tampella works. Today they hold the museums of Vapriikki.'
  ],
  [
    'Werstas',
    'The labour museum. Its steam engine, a Sulzer from 1900, drove the machines of the Finlayson cotton mill and is the largest ever used in Finland.'
  ],
  [
    'Plevna',
    'The great weaving hall of Finlayson. The first electric lamps of the Nordic countries were lit in this mill in 1882.'
  ],
  [
    'Vanha kirkko',
    'The oldest church in the centre, built of wood in 1824 after drawings by Carlo Bassi. The bell tower of 1829 is by C. L. Engel.'
  ],
  ['Raatihuone', 'The city hall by Georg Schreck was opened in 1890. It looks over Keskustori, the central square.'],
  [
    'Kauppahalli',
    'The largest market hall in the Nordic countries, open since 1901. Try mustamakkara, the black sausage of Tampere, with lingonberry jam.'
  ],
  [
    'Hämeensilta',
    'The bridge was finished in 1929. Its four bronze figures by Wäinö Aaltonen are the Hunter, the Tax Collector, the Merchant and the Maiden of Finland.'
  ],
  [
    'Laukontori',
    'The harbour square is named after the Laukko, the first steamship on lake Pyhäjärvi. This is the end of the walk. Boats leave from the quay.'
  ]
]
const AT = { Hämeensilta: [44.5, 71] } // where one stands on the walk, when it is not the place where the map puts one
const GOLD = new THREE.Color(1, 0.62, 0.08),
  VS =
    'varying vec2 u; varying float d; void main(){ u=uv; vec4 p=vec4(position,1.); \n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n p=modelViewMatrix*p; d=-p.z; gl_Position=projectionMatrix*p; }'
const mat = (fs, o) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { c: { value: GOLD }, t: { value: 0 }, k: { value: 1 } },
    vertexShader: VS,
    fragmentShader: `uniform vec3 c; uniform float t,k; varying vec2 u; varying float d; void main(){ ${fs} }`,
    ...o
  })
export class CityWalk {
  // o: S, W, M, scene, toast, bell(), line(text) writes the line at the top, busy() true while another task uses that line, net() the footpaths
  constructor(o) {
    Object.assign(this, o)
    const q = readJSON('tre-walk', {})
    this.i = Math.min(STOPS.length, Math.max(0, q.i | 0))
    this.on = false
    this.path = []
    this.n = 0
    this.t = 0
    this.re = 0
    this.said = ''
    const flat = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }
    this.g = new THREE.Group()
    this.g.visible = false
    o.scene.add(this.g)
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2),
      mat(
        'float r=length(u-.5)*2.,w=fwidth(r); float a=smoothstep(.74-w,.78,r)*(1.-smoothstep(.9,.94+w,r)); float q=fract(t*.35); a=max(a*.85,.5*(1.-q)*smoothstep(.09,.0,abs(r-q*.76))); gl_FragColor=vec4(c*k,a);',
        flat
      )
    )
    this.post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 1, 14, 1, true).translate(0, 0.5, 0),
      mat('gl_FragColor=vec4(c*k,.42*pow(1.-u.y,1.3)*smoothstep(3.,14.,d));')
    )
    this.dots = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.36, 0.36).rotateX(-Math.PI / 2),
      mat(
        'float r=length(u-.5)*2.; gl_FragColor=vec4(c*k,(1.-smoothstep(.8,1.,r))*.5*smoothstep(1.5,4.,d)*(1.-smoothstep(38.,56.,d)));',
        flat
      ),
      7
    )
    this.dots.frustumCulled = this.ring.frustumCulled = this.post.frustumCulled = false
    for (const m of [this.ring, this.post, this.dots]) {
      m.renderOrder = 6
      this.g.add(m)
    }
  }
  get next() {
    return this.on ? STOPS[this.i]?.[0] : null
  }
  save() {
    write('tre-walk', JSON.stringify({ i: this.i }))
  }
  stop(i) {
    const n = STOPS[i][0],
      a = AT[n] || ARRIVE[n],
      s = this.M.sights.find((q) => q[0] === n)
    return { n, x: a ? a[0] : s[1], z: a ? a[1] : s[2], s }
  }
  toggle() {
    if (this.on) {
      this.on = false
      this.g.visible = false
      this.line('')
      this.toast(
        'City walk paused',
        `You were on the way to stop ${this.i + 1} of ${STOPS.length}. Press ${key('K')} to go on.`,
        5000
      )
      return
    }
    if (this.i >= STOPS.length) this.i = 0
    this.on = true
    this.re = 0
    this.t = 0
    this.path = []
    const n = STOPS[this.i][0],
      new_ = !this.i
    this.toast(
      new_ ? 'City walk' : 'City walk goes on',
      new_
        ? `${STOPS.length} sights from the railway station to the harbour, about 3.5 km. Follow the yellow dots. First stop: ${n}.`
        : `Stop ${this.i + 1} of ${STOPS.length} is ${n}. Follow the yellow dots.`,
      8000
    )
    this.S.told = performance.now() + 8000 // names of other sights wait until this is read (sights.js)
  }
  // every corner of the footpaths and of the quieter streets is a node; what is not joined to the big net (yards, islands) is left out
  graph() {
    if (this.N) return this.N
    const M = this.M,
      K = new Map(),
      X = [],
      Z = [],
      E = [],
      id = (x, z) => {
        const k = Math.round(x * 2) * 65536 + Math.round(z * 2)
        let i = K.get(k)
        if (i === undefined) {
          i = X.length
          K.set(k, i)
          X.push(x)
          Z.push(z)
          E.push([])
        }
        return i
      }
    for (const [L, c] of [
      [M.walk, 1],
      [M.roads, 1.25]
    ])
      for (const q of L) {
        if (q.t || q.v > 50) continue
        const p = q.p
        let a = id(p[0], p[1])
        for (let i = 2; i < p.length; i += 2) {
          const b = id(p[i], p[i + 1]),
            l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) * c
          if (a !== b) {
            E[a].push(b, l)
            E[b].push(a, l)
          }
          a = b
        }
      }
    const C = new Int32Array(X.length).fill(-1),
      n = []
    for (let i = 0; i < C.length; i++) {
      if (C[i] >= 0) continue
      const c = n.length,
        Q = [i]
      C[i] = c
      for (let k = 0; k < Q.length; k++) {
        const e = E[Q[k]]
        for (let j = 0; j < e.length; j += 2)
          if (C[e[j]] < 0) {
            C[e[j]] = c
            Q.push(e[j])
          }
      }
      n.push(Q.length)
    }
    const big = n.indexOf(Math.max(...n))
    return (this.N = { X, Z, E, ok: (i) => C[i] === big })
  }
  route(x, z, tx, tz) {
    const { X, Z, E, ok } = this.graph()
    let a = 0,
      b = 0,
      da = 1e9,
      db = 1e9
    for (let i = 0; i < X.length; i++) {
      const u = (X[i] - x) ** 2 + (Z[i] - z) ** 2,
        v = (X[i] - tx) ** 2 + (Z[i] - tz) ** 2
      if (u < da && ok(i)) {
        da = u
        a = i
      }
      if (v < db && ok(i)) {
        db = v
        b = i
      }
    }
    if (Math.hypot(tx - x, tz - z) < 25)
      return [
        [x, z],
        [tx, tz]
      ]
    const D = new Float64Array(X.length).fill(1e9),
      F = new Int32Array(X.length).fill(-1),
      H = [[0, a]],
      push = (v) => {
        let i = H.push(v) - 1
        while (i) {
          const p = (i - 1) >> 1
          if (H[p][0] <= v[0]) break
          H[i] = H[p]
          i = p
        }
        H[i] = v
      },
      pop = () => {
        const r = H[0],
          v = H.pop()
        if (H.length) {
          let i = 0
          for (;;) {
            let c = i * 2 + 1
            if (c >= H.length) break
            if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++
            if (H[c][0] >= v[0]) break
            H[i] = H[c]
            i = c
          }
          H[i] = v
        }
        return r
      }
    D[a] = 0
    while (H.length) {
      const [d, n] = pop()
      if (n === b) break
      if (d > D[n]) continue
      const e = E[n]
      for (let j = 0; j < e.length; j += 2) {
        const v = d + e[j + 1]
        if (v < D[e[j]]) {
          D[e[j]] = v
          F[e[j]] = n
          push([v, e[j]])
        }
      }
    }
    const P = [[tx, tz]]
    for (let n = b; n >= 0; n = F[n]) P.push([X[n], Z[n]])
    P.push([x, z])
    return P.reverse()
  }
  // where the player is on the way: cuts off what lies behind
  trim(x, z) {
    const P = this.path
    let b = 1e9,
      bi = 0,
      bx = 0,
      bz = 0
    for (let i = 0, s = 0; i + 1 < P.length && s < 160; i++) {
      const [ax, az] = P[i],
        dx = P[i + 1][0] - ax,
        dz = P[i + 1][1] - az,
        l2 = dx * dx + dz * dz || 1,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)),
        px = ax + dx * t,
        pz = az + dz * t,
        d = Math.hypot(px - x, pz - z)
      if (d < b - 0.5) {
        b = d
        bi = i
        bx = px
        bz = pz
      }
      s += Math.sqrt(l2)
    }
    if (b < 1e9) {
      P.splice(0, bi + 1, [bx, bz])
    }
    return b
  }
  update(dt) {
    if (!this.on) return
    const S = this.S,
      T = this.ring.material.uniforms
    T.t.value += dt
    this.t -= dt
    this.re -= dt
    if (this.t > 0) return
    this.t = 0.2
    const q = this.stop(this.i),
      x = S.p.x,
      z = S.p.z,
      d = Math.hypot(q.x - x, q.z - z),
      W = this.W
    if (d < 9 && S.mode !== 'fly') return this.arrived(q)
    let off = this.path.length ? this.trim(x, z) : 1e9
    if (off > 25 && this.re <= 0) {
      this.path = this.route(x, z, q.x, q.z)
      this.re = 4
      this.trim(x, z)
    }
    const P = this.path
    let L = 0
    for (let i = 0; i + 1 < P.length; i++) L += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])
    this.L = L
    if (!this.busy())
      this.line(`City walk ${this.i + 1} of ${STOPS.length}: ${q.n}, ${Math.max(5, Math.round(L / 5) * 5)} m`)
    // markers: a ring at the stop, seven dots on the ground ahead
    this.g.visible = true
    const y = W.ground(q.x, q.z),
      k = 0.12 + 1.5 * (this.day?.() ?? 1)
    for (const m of [this.ring, this.post, this.dots]) m.material.uniforms.k.value = k
    this.ring.position.set(q.x, y + 0.05, q.z)
    this.post.position.set(q.x, y, q.z)
    this.post.scale.set(Math.max(0.6, d / 90), 4 + d / 14, Math.max(0.6, d / 90))
    this.ring.visible = d < 220
    const m = new THREE.Matrix4()
    let c = 0,
      s = 0,
      at = 5,
      gy = S.p.y - (S.mode === 'fly' ? 60 : 0)
    if (S.mode === 'walk' || S.mode === 'drive')
      for (let i = 0; i + 1 < P.length && c < 7; i++) {
        const dx = P[i + 1][0] - P[i][0],
          dz = P[i + 1][1] - P[i][1],
          l = Math.hypot(dx, dz)
        while (c < 7 && at <= s + l && l > 0) {
          const t = (at - s) / l,
            X = P[i][0] + dx * t,
            Z = P[i][1] + dz * t
          gy = W.ground(X, Z, gy + 0.4)
          if (Math.hypot(X - q.x, Z - q.z) > 2) this.dots.setMatrixAt(c++, m.makeTranslation(X, gy + 0.06, Z))
          at += 6
        }
        s += l
      }
    this.dots.count = c
    this.dots.instanceMatrix.needsUpdate = true
  }
  arrived(q) {
    const t = STOPS[this.i][1],
      last = this.i === STOPS.length - 1
    this.i++
    this.path = []
    this.re = 0
    this.t = 2
    this.save()
    this.found?.(q.n)
    this.bell()
    this.S.told = performance.now() + 13000
    this.toast(q.n, t + (last ? '' : ` Next: ${STOPS[this.i][0]}.`), 13000)
    if (last) {
      this.on = false
      this.g.visible = false
      this.line('')
    }
  }
  dot(g, x, y, r) {
    g.fillStyle = '#ffd23c'
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }
  way(g, f, w) {
    if (!this.on || this.path.length < 2) return
    g.strokeStyle = '#ffd23cd0'
    g.lineWidth = w
    g.lineJoin = g.lineCap = 'round'
    g.setLineDash([w * 0.1, w * 2.2])
    g.beginPath()
    this.path.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...f(p)))
    g.stroke()
    g.setLineDash([])
  }
  map(g, MS) {
    const M = this.M
    this.way(g, (p) => [(p[0] - M.x0) * MS, (p[1] - M.z0) * MS], 6)
  }
  mini(g, MS) {
    if (!this.on) return
    const S = this.S,
      q = this.stop(this.i)
    this.way(g, (p) => [(p[0] - S.p.x) * MS, (p[1] - S.p.z) * MS], 3.4)
    let x = (q.x - S.p.x) * MS,
      y = (q.z - S.p.z) * MS
    const l = Math.hypot(x, y)
    if (l > 112) {
      x *= 112 / l
      y *= 112 / l
    }
    g.fillStyle = '#12171c'
    g.beginPath()
    g.arc(x, y, 7.5, 0, 7)
    g.fill()
    this.dot(g, x, y, 5.6)
  }
}
