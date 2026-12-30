import * as THREE from 'three'
import { build, ship, kit, SPOT } from './places.js'
import { Crews } from './shippaint.js'
import { U } from './shared.js'
import { key } from './keyname.js'
import { paintVert, paintFrag } from './boatpaint.js'
import { giveWay } from './berth.js'
Object.assign(U, { uRf: { value: new THREE.Vector4(0, 0, 1, 0) }, uRy: { value: 0 } }) // the awning keeps rain and snow off: place and direction of the boat, height of the cloth
// The harbour cruise: a passenger boat at the quay of Laukontori. Casts off with a passenger, sails under Laukonsilta out on Pyhäjärvi, turns and comes back.
const { sin, cos, hypot, atan2, max, min, abs, PI, floor } = Math,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI,
  sm = (t) => t * t * (3 - 2 * t)
const L = 27,
  B = 5.6,
  F = 1.4,
  Y1 = F + 0.06 + 2.32,
  W1 = B * 0.8 // the hull of places.js: length, beam, freeboard, height of the upper deck, width of the deck house
const SEATS = [],
  Z0 = -9.69,
  Z1 = 2.4,
  BOW = { x: 0, z: 9.3 }
for (let i = 0; i < 5; i++)
  for (const x of [-1.05, -0.35, 0.35, 1.05]) SEATS.push({ x, z: Z0 + 0.6 + (i * (Z1 - Z0 - 1)) / 6 }) // benches face the bow
const GUESTS = [
  [-1.05, 1],
  [-0.35, 1],
  [0.35, 3],
  [1.05, 3],
  [-1.05, 4],
  [1.05, 0],
  [0.35, 0]
] // other passengers: place on the bench, row
const solidAt = (x, z) => {
  if (abs(x) > W1 / 2 - 0.22 || z < -9.75 || z > 4.35) return true
  if (abs(x) < 1.42 && z > 2.35) return true
  if (abs(x) < 0.85 && z > -0.1 && z < 2.1) return true
  for (let i = 0; i < 6; i++) {
    const b = Z0 + 0.6 + (i * (Z1 - Z0 - 1)) / 6
    if (abs(x) < W1 * 0.31 + 0.2 && z > b - 0.5 && z < b + 0.42) return true
  }
  return false
}
// ROUTE: ahead out of the berth, under the bridge, round on the lake and back; then astern into the berth
export const OUT = [
    [-55.2, 400.8],
    [-48.1, 419.5],
    [-42.7, 433.5],
    [-40, 446],
    [-43, 466],
    [-54, 490],
    [-51.9, 505.6],
    [-78.6, 528.3],
    [-107, 544.9],
    [-135.7, 555.8],
    [-165.5, 569.3],
    [-190.6, 593.3],
    [-207.2, 625.5],
    [-217.4, 666],
    [-228.5, 716.4],
    [-232.5, 769.9],
    [-231.5, 830.3],
    [-225.5, 890.4],
    [-236, 920],
    [-240, 942],
    [-228, 961],
    [-209, 957],
    [-203, 932],
    [-208, 908],
    [-216.5, 889.6],
    [-222.5, 829.7],
    [-223.5, 770.1],
    [-219.5, 717.6],
    [-208.6, 668],
    [-198.8, 628.5],
    [-183.4, 598.7],
    [-160.5, 576.7],
    [-132.3, 564.2],
    [-103, 553.1],
    [-73.4, 535.7],
    [-46.1, 512.4],
    [-24, 485],
    [-11.5, 455],
    [-10.2, 426.5],
    [-15.2, 414.5],
    [-27, 410.5],
    [-37.6, 415.5],
    [-42.6, 425],
    [-42.2, 433],
    [-38.8, 443.8]
  ],
  BACK = [
    [-38.8, 443.8],
    [-48.1, 419.5],
    [-55.2, 400.8]
  ],
  QUAY = { x: -55.2, z: 400.8, px: -61.2, pz: 396.2, yaw: 0.36 }
const curve = (P, step = 1) => {
  const C = new THREE.CatmullRomCurve3(
      P.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal'
    ),
    n = Math.ceil(C.getLength() / step)
  C.arcLengthDivisions = n * 2
  C.updateArcLengths()
  return C.getSpacedPoints(n).map((v) => [v.x, v.z])
}
// own light at night (aE per vertex, as in props3d.js) and three lamps under the awning that light the upper deck
const lit = (m) => {
  m.customProgramCacheKey = () => 'cruise'
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight
    s.uniforms.uHzC = U.uHzC
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aE; varying float vE; varying vec3 vB,vBn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=aE; vB=position; vBn=normal;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight; varying float vE; varying vec3 vB,vBn;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  if(uNight>.01){ vec3 e_=vec3(1.,.72,.42)*vE*3.6; if(vB.y>${(Y1 - 0.02).toFixed(2)}) for(int i=0;i<3;i++){ vec3 l_=vec3(0.,${(Y1 + 2.05).toFixed(2)},-8.2+3.8*float(i))-vB; float q_=dot(l_,l_)+.35; e_+=vec3(1.,.72,.44)*.42*max(dot(normalize(vBn),l_/sqrt(q_)),0.)/q_*step(vE,.2); } totalEmissiveRadiance+=(vE>.2?gC:diffuseColor.rgb)*e_*uNight; }`
      )
    s.vertexShader = paintVert(s.vertexShader)
    s.fragmentShader = paintFrag(s.fragmentShader, F + 0.06, Y1)
  }
  return m
}
export { curve, L as SHIP_L, B as SHIP_B, F as SHIP_F, Y1 as SHIP_Y }
export class BoatTrip {
  static QUAY = QUAY
  // o: S, W, K, input, scene, sound, toast, quay(x, z) finds a dry free place on the quay
  constructor(o) {
    Object.assign(this, o)
    this.st = 'quay'
    this.t = 0
    this.d = 0
    this.v = 0
    this.me = { x: 1.9, z: -3, seat: null, ey: 1.66, bob: 0 }
    this.view = 0
    this.roll = 0
    this.g = new THREE.Group()
    this.g.rotation.order = 'YXZ'
    o.scene.add(this.g)
    const A = curve(o.out || OUT),
      R = curve(o.back || BACK),
      QUAY = (this.Q = o.at || BoatTrip.QUAY)
    this.P = A.concat(R.slice(1))
    this.nA = A.length - 1
    this.n = this.P.length - 1
    this.LV = o.W.water(QUAY.x, QUAY.z)
    this.H = new Float32Array(this.n + 1)
    for (let i = 0; i <= this.n; i++) {
      const back = i > this.nA,
        lo = back ? this.nA : 0,
        hi = back ? this.n : this.nA,
        p = this.P[max(lo, i - 5)],
        q = this.P[min(hi, i + 5)]
      this.H[i] = atan2(q[0] - p[0], q[1] - p[1]) + (back ? PI : 0)
    }
    for (let i = 1; i <= this.n; i++) this.H[i] = this.H[i - 1] + wrap(this.H[i] - this.H[i - 1])
    this.x = QUAY.x
    this.z = QUAY.z
    this.a = this.H[0]
    this.wake()
    this.place(0)
    build(
      o.W,
      () => {},
      (k, parts) => {
        for (const p of parts) {
          const m = new THREE.Mesh(p.g, p.g.attributes.aE ? lit(p.m.clone()) : p.m)
          m.castShadow = m.receiveShadow = !p.m.transparent
          this.g.add(m)
        }
      },
      {
        boat: {
          make: () => {
            const S = ship(L, B, {
              bow: 2,
              f: F,
              band: 0.15,
              low: [0.3, 0.03, 0.02],
              hull: kit.WHITE,
              deck: kit.WOOD,
              d1: 0.6,
              d2: 0,
              aw: kit.BLUE,
              low_mast: 1,
              name: 'RATINA',
              ...o.paint
            })
            return { S: [...S, ...this.extra()], P: S.P }
          }
        }
      },
      { boat: [[0, 0, 0]] }
    ).then(() => (this.ready = true))
  }
  extra() {
    const S = [],
      { rod, box, WHITE, WOOD, bare } = kit
    for (const s of [-1, 1]) S.push(rod([s * 0.95, F + 0.3, 11.2], [s * 0.6, F + 1.35, 11.9], 0.02, WHITE, 5))
    S.push(
      box(1.7, 0.06, 0.45, 0, F + 0.62, 6.75, WOOD),
      box(0.06, 0.4, 0.4, -0.7, F + 0.4, 6.75, WHITE),
      box(0.06, 0.4, 0.4, 0.7, F + 0.4, 6.75, WHITE),
      rod([0, Y1, -9.95], [0, Y1 + 1.9, -10.2], 0.025, WOOD, 5)
    )
    for (const z of [-8.2, -4.4, -0.6])
      S.push(
        bare(new THREE.SphereGeometry(0.07, 20, 12).scale(1, 0.72, 1).translate(0, Y1 + 2.215, z), kit.WARM, 1.6),
        bare(new THREE.CylinderGeometry(0.1, 0.086, 0.045, 20).translate(0, Y1 + 2.25, z), WHITE)
      )
    // frames of the benches, bows under the awning, a foot plate and a ladder at the funnel
    for (let i = 0; i < 6; i++) {
      const z = Z0 + 0.6 + (i * (Z1 - Z0 - 1)) / 6
      for (const x of [-1.15, 1.15])
        S.push(
          rod([x, Y1 + 0.42, z + 0.17], [x, Y1, z + 0.2], 0.018, WHITE, 6),
          rod([x, Y1 + 0.92, z - 0.262], [x, Y1, z - 0.2], 0.018, WHITE, 6),
          rod([x, Y1 + 0.4, z + 0.19], [x, Y1 + 0.4, z - 0.23], 0.016, WHITE, 6)
        )
    }
    for (const z of [Z0 + 0.02, -5.68, -1.66, 2.36])
      for (let i = 0; i < 6; i++) {
        const f = (j) => [(j / 6 - 0.5) * W1 * 0.94, Y1 + 2.02 + 0.24 * (1 - (j / 3 - 1) ** 2), z]
        S.push(rod(f(i), f(i + 1), 0.016, WHITE, 6))
      }
    S.push(
      bare(new THREE.CylinderGeometry(0.56, 0.58, 0.05, 32).scale(0.85, 1, 1.35).translate(0, Y1 + 0.03, 1.08), WHITE)
    )
    for (const x of [-0.13, 0.13]) S.push(rod([x, Y1 + 0.25, 0.28], [x, Y1 + 1.95, 0.24], 0.011, WHITE, 6))
    for (let i = 0; i < 6; i++)
      S.push(rod([-0.13, Y1 + 0.4 + i * 0.28, 0.28], [0.13, Y1 + 0.4 + i * 0.28, 0.28], 0.009, WHITE, 6))
    S.push(
      bare(new THREE.SphereGeometry(0.055, 18, 12).translate(-1.24, Y1 + 1.6, 3.9), [0.05, 0.7, 0.2], 1.4),
      bare(new THREE.SphereGeometry(0.055, 18, 12).translate(1.24, Y1 + 1.6, 3.9), [0.8, 0.04, 0.03], 1.4),
      bare(new THREE.SphereGeometry(0.055, 18, 12).translate(0, Y1 + 1.95, -10.2), kit.WARM, 1.6)
    )
    S.push(
      rod([0, F + 0.72, 13.3], [0, F + 1.42, 13.6], 0.13, WHITE, 8),
      box(4.42, 0.025, 14.1, 0, Y1 + 0.012, -2.72, [0.2, 0.215, 0.2])
    )
    for (let z = -9.2; z < 4.2; z += 1.2) S.push(box(4.4, 0.006, 0.03, 0, Y1 + 0.027, z, [0.13, 0.14, 0.13]))
    S.push(
      bare(
        new THREE.CylinderGeometry(0.42, 0.5, 1.7, 36)
          .scale(0.85, 1, 1.35)
          .rotateX(-0.1)
          .translate(0, Y1 + 0.85, 1),
        kit.BLUE
      ),
      bare(
        new THREE.CylinderGeometry(0.44, 0.45, 0.34, 36)
          .scale(0.85, 1, 1.35)
          .rotateX(-0.1)
          .translate(0, Y1 + 1.72, 0.91),
        kit.DARK
      ),
      bare(
        new THREE.CylinderGeometry(0.475, 0.48, 0.26, 36)
          .scale(0.86, 1, 1.36)
          .rotateX(-0.1)
          .translate(0, Y1 + 1.15, 0.97),
        WHITE
      )
    )
    return S
  }
  // two strips of foam behind the stern and a V from the bow
  guests() {
    const F = this.folk?.()
    if (!F?.still || !this.ready) return
    if (!this.gs || this.gl !== F.still) {
      this.gl = F.still
      this.gs = GUESTS.map(([x, i], k) => ({
        x: 0,
        y: 0,
        z: 0,
        a: 0,
        clip: k === 5 ? 'sit' : 'sit',
        ph0: (k * 0.137) % 0.5,
        still: true,
        bench: true,
        terr: true,
        lx: x,
        lz: Z0 + 0.62 + (i * (Z1 - Z0 - 1)) / 6,
        la: (k % 3) * 0.16 - 0.16
      }))
      F.still.push(...this.gs)
    }
    const q = (this.q ||= new THREE.Vector3())
    for (const c of this.gs) {
      this.world(c.lx, Y1 + 0.02, c.lz, q)
      c.x = q.x
      c.y = q.y
      c.z = q.z
      c.a = this.a + PI + c.la
    }
  }
  wake() {
    const N = (this.wn = 46),
      g = new THREE.BufferGeometry(),
      I = []
    this.wp = new Float32Array((N + 1) * 3 * 3)
    this.wa = new Float32Array((N + 1) * 3 * 3)
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 2; k++) {
        const a = i * 3 + k
        I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
      }
    g.setAttribute('position', new THREE.BufferAttribute(this.wp, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('q', new THREE.BufferAttribute(this.wa, 3).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(I)
    this.wm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      uniforms: { t: { value: 0 }, k: { value: 1 } },
      vertexShader:
        'attribute vec3 q; varying vec3 v; varying vec2 w; void main(){ v=q; w=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float t,k; varying vec3 v; varying vec2 w; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float s=abs(v.x), a=n(w*1.7+t*.15)*.55+n(w*4.6-t*.3)*.3+n(w*11.)*.15, mid=exp(-s*s*9.)*exp(-v.y*3.2), arm=exp(-pow((s-.86)/.09,2.))*exp(-v.y*2.4)*.8; float c=(mid*1.5+arm)*smoothstep(.28,.72,a+mid*.25)*v.z; gl_FragColor=vec4(vec3(.86,.91,.93)*k,min(.85,c)); }`
    })
    this.wk = new THREE.Mesh(g, this.wm)
    this.wk.frustumCulled = false
    this.wk.visible = false
    this.wk.renderOrder = 3
    this.o_ = []
    this.scene.add(this.wk)
  }
  foam(dt, hull = this, length = L, beam = B) {
    const { x, z, v } = hull,
      a = hull === this ? this.a : hull.a + PI,
      offset = length * 0.455
    const T = this.o_,
      f = v > 0.1 && (hull !== this || this.d < this.nA),
      sx = x - sin(a) * offset,
      sz = z - cos(a) * offset
    for (const p of T) p[4] += dt
    if (f && (!T.length || hypot(T[0][0] - sx, T[0][1] - sz) > min(2, beam * 0.47)))
      T.unshift([sx, sz, cos(a), -sin(a), 0, v])
    while (T.length && (T.at(-1)[4] > 26 || T.length > this.wn)) T.pop()
    this.wk.visible = T.length > 2
    if (!this.wk.visible) return
    this.wm.uniforms.t.value += dt
    this.wm.uniforms.k.value = 0.05 + 0.9 * (this.day?.() ?? 1)
    const y = hull.LV + 0.05
    for (let i = 0; i <= this.wn; i++) {
      const q = i === 0 && f ? [sx, sz, cos(a), -sin(a), 0, v] : T[min(T.length - 1, max(0, i - (f ? 1 : 0)))],
        w = beam * 0.43 + q[4] * min(0.62, beam * 0.24),
        e = cl(q[5] / min(4, beam)) * (i >= T.length - 1 ? 0 : 1)
      for (let k = 0; k < 3; k++) {
        const j = (i * 3 + k) * 3,
          s = k - 1
        this.wp[j] = q[0] + q[2] * w * s
        this.wp[j + 1] = y
        this.wp[j + 2] = q[1] + q[3] * w * s
        this.wa[j] = s
        this.wa[j + 1] = q[4] / 26
        this.wa[j + 2] = e
      }
    }
    const A = this.wk.geometry.attributes
    A.position.needsUpdate = A.q.needsUpdate = true
  }
  // the whole boat on its way: d metres along the route
  place(dt) {
    const i = min(this.n - 1, floor(this.d)),
      f = this.d - i,
      p = this.P[i],
      q = this.P[i + 1],
      T = this.S.time || 0,
      a = this.H[i] + (this.H[i + 1] - this.H[i]) * f,
      da = a - this.a
    this.x = p[0] + (q[0] - p[0]) * f
    this.z = p[1] + (q[1] - p[1]) * f
    this.a = a
    const go = cl(this.v / 4)
    if (dt)
      this.lean =
        (this.lean || 0) + (cl((da / dt) * this.v * 0.06, -0.035, 0.035) - (this.lean || 0)) * min(1, dt * 0.8)
    this.g.position.set(this.x, this.LV + 0.035 * sin(T * 0.9) + 0.02 * go * sin(T * 2.1), this.z)
    this.g.rotation.set(-0.006 * go + 0.004 * sin(T * 0.77), a, (this.lean || 0) + 0.008 * sin(T * 0.63))
    if (!this.dim) {
      U.uRf.value.set(this.x, this.z, cos(a), sin(a))
      U.uRy.value = this.LV + Y1 + 2.1
    }
    return da
  }
  world(x, y, z, o) {
    this.g.updateMatrixWorld()
    return o.set(x, y, z).applyMatrix4(this.g.matrixWorld)
  }
  get aboard() {
    return this.S.mode === 'boat' && (this.S.vessel || this.S.boat || this) === this
  }
  near() {
    const p = this.S.p,
      c = cos(this.a),
      s = sin(this.a),
      dx = p.x - this.x,
      dz = p.z - this.z,
      x = dx * c - dz * s,
      z = dx * s + dz * c
    return abs(x) < B / 2 + 4.5 && abs(z) < L / 2 + 3
  }
  // the use button
  offer() {
    if (this.S.mode === 'walk')
      return this.ready && this.st === 'quay' && this.near()
        ? { t: 'boat', do: 'in', s: this.S.snow ? 'ask about the boat trip' : 'board the boat, a trip of 5 minutes' }
        : null
    if (!this.aboard) return null
    if (this.st === 'quay' && this.t > 0) return { t: 'boat', do: 'off', s: 'get off at Laukontori' }
    if (this.view) return { t: 'boat', do: 'deck', s: 'back to the deck' }
    if (this.me.seat) return { t: 'boat', do: 'rise', s: 'stand up' }
    const q = this.seat()
    return q ? { t: 'boat', do: 'sit', q, s: 'sit down' } : null
  }
  seat() {
    const m = this.me,
      a = this.S.yaw - this.a
    let b = null,
      bd = 1.5
    for (const s of SEATS) {
      if (
        this.gs &&
        !(this.S.snow || this.S.weather === 2) &&
        this.gs.some((g) => g.lx === s.x && abs(g.lz - s.z) < 0.1)
      )
        continue
      const x = s.x - m.x,
        z = s.z - m.z,
        d = hypot(x, z)
      if (d < bd && (x * -sin(a) + z * -cos(a)) / (d || 1) > 0.35) {
        bd = d
        b = s
      }
    }
    return b
  }
  use(n) {
    const S = this.S,
      m = this.me
    if (n.do === 'in') {
      if (S.snow) {
        this.toast(
          'No boats in winter',
          'Lake Pyhäjärvi is frozen. The boats sail again in summer. Press ' + key('N') + ' to change the season.',
          7000
        )
        return
      }
      S.mode = 'boat'
      S.vessel = this
      S.cam = 0
      this.view = 0
      m.seat = null
      m.x = 1.9
      m.z = -2.6
      m.ey = 1.66
      S.speed = 0
      S.vy = 0
      S.wet = 0
      S.climb = null
      this.st = 'cast'
      this.t = 0
      this.d = 0
      S.yaw = this.a + PI
      S.pitch = -0.05
      this.sit_(0)
      this.toast(
        'Harbour cruise',
        `Under Laukonsilta and out on lake Pyhäjärvi. Walk on deck or take the helm with ${key('B')}.`,
        8000
      )
    }
    if (n.do === 'off') this.leave()
    if (n.do === 'deck') this.look(0)
    if (n.do === 'sit') {
      m.seat = n.q
      m.x = n.q.x
      m.z = n.q.z
      S.speed = 0
    }
    if (n.do === 'rise') this.rise()
  }
  rise() {
    const m = this.me,
      s = m.seat
    m.seat = null
    m.x = s.x < 0 ? -1.85 : 1.85
    m.push = 0
  }
  leave() {
    const S = this.S
    S.face = undefined
    S.mode = 'walk'
    S.cam = 0
    this.view = 0
    this.me.seat = null
    S.vy = 0
    S.speed = 0
    const q = this.quay(QUAY.px, QUAY.pz)
    S.p.set(...q)
    S.yaw = QUAY.yaw
    S.pitch = 0
    if (this.st !== 'quay') this.home()
  }
  home() {
    this.st = 'quay'
    this.t = 0
    this.d = 0
    this.v = 0
    this.o_.length = 0
    this.wk.visible = false
    this.a = this.H[0]
    this.place(0)
  } // the player went elsewhere: the boat lies at the quay again
  look(k) {
    this.view = k
    this.S.cam = k === 2 ? 1 : 0
    if (k === 1) {
      this.S.yaw = this.a + PI
      this.S.pitch = -0.06
    }
    if (k === 2) {
      this.S.yaw = this.a + PI - 0.7
      this.S.pitch = -0.16
      this.S.td = 26
    }
  }
  cycle() {
    this.look((this.view + 1) % 3)
  }
  walk(dt) {
    const S = this.S,
      K = this.K,
      I = this.input,
      m = this.me,
      an = hypot(I.x, I.y),
      f = an > 0.2 ? -I.y : (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0),
      s = an > 0.2 ? I.x : (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0),
      l = hypot(f, s)
    if (this.view || m.seat) {
      S.speed = 0
      if (l > 0.5) {
        if ((m.push = (m.push || 0) + dt) > 0.3 && this.view !== 2) {
          m.push = 0
          this.view ? this.look(0) : this.rise()
        }
      } else m.push = 0
      return
    }
    S.speed += ((l ? (K.ShiftLeft ? 2.4 : 1.4) : 0) - S.speed) * min(1, dt * 9)
    if (S.speed < 0.02) return
    const a = S.yaw - this.a
    if (l) {
      m.dx = (-sin(a) * f + cos(a) * s) / l
      m.dz = (-cos(a) * f - sin(a) * s) / l
    }
    const r = S.speed * dt,
      x = m.x + (m.dx || 0) * r,
      z = m.z + (m.dz || 0) * r,
      o = m.bob
    if (!solidAt(x, z)) {
      m.x = x
      m.z = z
    } else if (!solidAt(x, m.z)) m.x = x
    else if (!solidAt(m.x, z)) m.z = z
    else S.speed *= 0.5
    m.bob += r * 3.9
    if (floor(m.bob / PI) !== floor(o / PI)) this.sound?.step?.(0)
  }
  sit_() {
    const p = this.S.p,
      m = this.me
    this.view === 1 ? this.world(BOW.x, F + 0.35, BOW.z, p) : this.world(m.x, Y1, m.z, p)
  }
  update(dt) {
    ;(this.crews ||= new Crews(this.W, SPOT)).update(this.folk?.(), this.S.mount)
    if (this.manual) {
      const h = this.manual
      if (h.cruise) {
        this.x = h.x
        this.z = h.z
        this.a = h.a + PI
        this.v = h.v
        this.g.visible = true
        this.g.position.set(h.x, h.LV + h.bob, h.z)
        this.g.rotation.set(-h.pitch, this.a, -h.roll)
        this.guests()
      } else {
        this.g.visible = hypot(h.x - this.x, h.z - this.z) < 900
        if (this.g.visible) this.place(dt)
      }
      this.foam(dt, h, h.L, h.W)
      const pos = [h.x, h.LV + 1, h.z],
        rev = cl(abs(h.v) / (h.kind === 'row' ? 3 : 7))
      if (this.sound.x && this.sound.lp) {
        this.sound.loop(
          'cruise',
          'boat_engine',
          h.kind === 'row' ? 0 : h.kind === 'sail' ? 0.12 * h.aux : 0.12 + 0.23 * rev,
          { pos, rate: 0.72 + rev * 0.49, cut: 900 + 1500 * rev, fade: 0.25 }
        )
        this.sound.loop('cruisewash', 'river_calm', 0.28 * rev, { pos, rate: 0.85 + 0.35 * rev, fade: 0.3 })
      }
      return
    }
    const S = this.S
    if (this.aboard ? S.snow : this.st !== 'quay') {
      if (this.aboard) {
        this.leave()
        this.toast('No boats in winter', 'The lake froze over, so the trip ended at Laukontori.', 6000)
      } else this.home()
    }
    const D = hypot(S.p.x - this.x, S.p.z - this.z)
    if (this.st === 'quay' && D > 900) {
      this.g.visible = false
      return
    }
    this.g.visible = true
    this.t += dt
    if (this.st === 'cast') {
      if (this.t > 1.2 && !this.rang) {
        this.rang = 1
        this.sound.bell(0.07, [520, 1040])
      }
      if (this.t > 5) {
        this.st = 'sail'
        this.rang = 0
      }
    }
    if (this.st === 'sail') {
      // full speed out on the lake, slowly under the bridge and near the quay; a stop before it goes astern
      const ahead = this.d < this.nA,
        end = ahead ? this.nA - this.d : this.n - this.d,
        i = floor(this.d),
        near = hypot(this.x + 45, this.z - 420),
        slow = min(7.4, 2.8 + max(0, near - 22) * 0.06, 4.4 + max(0, hypot(this.x + 105, this.z - 550) - 16) * 0.08)
      let vm = ahead ? slow : 2.1
      vm = min(vm, Math.sqrt(2 * 0.16 * max(0, end)) + 0.08)
      const turn = abs(this.H[min(this.n, i + 12)] - this.H[i]) / 12
      if (ahead) vm = min(vm, 0.16 / max(0.02, turn))
      if (S.ferry?.st === 'sail' && giveWay(S.ferry, this) > 9) vm = min(vm, giveWay(this, S.ferry)) // the ferry waits first
      if (this.pause > 0) {
        this.pause -= dt
        vm = 0
      }
      this.v += cl(vm - this.v, -0.6 * dt, 0.42 * dt)
      this.d += this.v * dt
      if (ahead && this.nA - this.d < 0.25) {
        this.d = this.nA + 0.01
        this.v = 0
        this.pause = 1.6
      }
      if (!ahead && this.n - this.d < 0.25) {
        this.st = 'quay'
        this.t = 0
        this.d = 0
        this.v = 0
        this.o_.length = 0
        this.a = this.H[0] + wrap(this.a - this.H[0])
        this.sound.bell(0.07, [520, 1040])
        if (this.aboard)
          this.toast('Back at Laukontori', `Press ${key('E')} to get off. Stay on board for another round.`, 9000)
      }
    }
    if (this.st === 'quay' && this.aboard && this.t > 25) {
      this.st = 'cast'
      this.t = 0
    } // another round
    const da = wrap(this.place(dt))
    this.foam(dt)
    if (D < 200) this.guests()
    if (this.aboard) {
      S.yaw += da
      S.face = this.a + PI
      this.sit_()
    }
    const far = this.aboard ? 1 : cl(1 - D / 160),
      rev = this.st === 'sail' ? cl(this.v / 4.8) : 0,
      on = this.st === 'cast' || this.st === 'sail',
      vol = on ? far * (0.16 + 0.2 * rev) * (this.aboard && !this.view ? 0.8 : 1) : 0,
      p = [this.x - sin(this.a) * 5, this.LV + 1, this.z - cos(this.a) * 5]
    if (!this.sound.x || !this.sound.lp) return
    this.sound.loop('cruise', 'boat_engine', vol, {
      pos: p,
      ref: 9,
      rate: 0.72 + 0.28 * rev,
      cut: 900 + 1200 * rev,
      fade: 0.6
    })
    this.sound.loop('cruisewash', 'river_calm', on ? far * 0.22 * rev : 0, { pos: p, ref: 9, rate: 1.05, fade: 0.8 })
  }
  eye(cp, dt, third) {
    const m = this.me,
      S = this.S,
      T = S.time || 0
    if (this.view === 2) {
      this.roll = 0
      third(27, 3.2, 0)
      return
    }
    m.ey += ((m.seat ? 1.22 : 1.66) - m.ey) * min(1, dt * 6)
    if (this.view === 1) this.world(BOW.x, F + 0.35 + 1.62, BOW.z, cp)
    else this.world(m.x, Y1 + m.ey + (m.seat ? 0 : abs(sin(m.bob)) * 0.028 * min(1, S.speed)), m.z, cp)
    this.roll = -(this.g.rotation.z * cos(S.yaw - this.a - PI)) * 0.7
    void T
  }
  mini(g, MS) {
    const S = this.S,
      x = (this.x - S.p.x) * MS,
      y = (this.z - S.p.z) * MS
    if (hypot(x, y) > 122 || S.snow) return
    g.save()
    g.translate(x, y)
    g.rotate(PI - this.a)
    g.fillStyle = '#fff'
    g.beginPath()
    g.moveTo(0, -6)
    g.lineTo(3, -1)
    g.lineTo(3, 5)
    g.lineTo(-3, 5)
    g.lineTo(-3, -1)
    g.fill()
    g.restore()
  }
}
void sm
