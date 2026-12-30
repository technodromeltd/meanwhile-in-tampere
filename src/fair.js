import * as THREE from 'three'
import { Geo, mesh, Signs, COL, sm } from './parkkit.js'
import { key } from './keyname.js'
import { logs, ship } from './fairmore.js'
import { pondWater, quay, soffits } from './parkground.js'
import { Rider } from './ridekit.js'
import { troika, xride, TRO, XX } from './thrill.js'
import { loc } from './hype.js'
import { Life } from './parklife.js'
import { Zoo } from './zoo.js'
import { vauhtimato } from './worm.js'
// The rest of the park: the drop tower Boom (one can ride it), swing carousel, tea cups and two merry-go-rounds with riders, the gate, stalls, benches, flags, lamps and visitors.
// Places are read from the aerial photograph of 2025 and the outlines of the city model, the looks from photographs in Wikimedia Commons.
const { sin, cos, hypot, min, max, abs, floor, ceil, round, PI, exp, atan2, sqrt } = Math,
  TAU = PI * 2,
  V3 = THREE.Vector3,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const M4 = THREE.Matrix4,
  T0 = new M4(),
  R0 = new M4(),
  Q0 = new M4()
// a person who sits in frame m (x right, y up, z ahead) at x, y, z, turned by a
const sitter = (m, x, y, z, a, o = {}) => ({
  x: 0,
  y: -900,
  z: 0,
  a: 0,
  clip: 'sit',
  ph0: abs(sin(x * 9 + z * 5)) * 0.45,
  still: true,
  bench: true,
  terr: true,
  m_: m,
  pl: [x, y, z, a],
  ...o,
  mx(c, M) {
    const e = c.m_.elements,
      [x, y, z, a] = c.pl,
      s = c.s,
      w = c.w,
      ca = cos(a),
      sa = sin(a)
    for (let i = 0; i < 3; i++) {
      M[i] = (e[i] * ca - e[8 + i] * sa) * w
      M[4 + i] = e[4 + i] * s
      M[8 + i] = (e[i] * sa + e[8 + i] * ca) * w
      M[12 + i] = e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i]
    }
    M[3] = M[7] = M[11] = 0
    M[15] = 1
  }
})
const follow = (c) => {
  const e = c.m_.elements,
    [x, y, z] = c.pl
  c.x = e[0] * x + e[4] * y + e[8] * z + e[12]
  c.y = e[1] * x + e[5] * y + e[9] * z + e[13]
  c.z = e[2] * x + e[6] * y + e[10] * z + e[14]
}
// rides turn for a while, then people get on and off
class Clock {
  constructor(run, stop, w, t = 0) {
    this.run = run
    this.stop = stop
    this.w = w
    this.t = t
    this.a = t
    this.k = 0
  }
  step(dt, shut) {
    this.t += dt
    const q = this.t % (this.run + this.stop),
      g = shut ? 0 : sm(q / 6) * sm((this.run - q) / 7)
    this.k += (g - this.k) * min(1, dt * 2)
    if (shut && this.k < 0.004) this.k = 0
    this.a += this.k * this.w * dt
  }
  // for whoever wants to board: it stands; seconds until it does; it starts in four seconds
  get q() {
    return this.t % (this.run + this.stop)
  }
  get open() {
    return this.q > this.run && this.k < 0.012
  }
  get rest() {
    return this.q < this.run ? this.run - this.q + 1.5 : 1.5
  }
  soon() {
    this.t += max(0, this.run + this.stop - 4 - this.q)
  }
}
const SW = { x: -882.5, z: -789 },
  CUP = { x: -911.5, z: -793.8 },
  BO = { x: -809.4, z: -843.4 },
  GATE = { x: -859.5, z: -761.5 }
const STRIPE = [COL.yellow, [0.22, 0.5, 0.62], [0.8, 0.76, 0.62]]
export class Fair {
  constructor(o) {
    Object.assign(this, o)
    this.moving = []
    this.riders = []
    this.crowd_ = []
  }
  async build(pause) {
    const { W, P } = this
    this.h = (x, z) => W.ground(x, z, W.height(x, z) + 1)
    this.old()
    const S = new Signs([
      ['sark', 'S  ä  r  k  ä  n  n  i  e  m  i', 1000, 96, '#a87442', '#24272a', 'Helvetica, Arial, sans-serif', 500],
      ['tornado', 'TORNADO', 420, 90, '#8d1512', '#fff3d8'],
      ['boom', 'BOOM', 380, 150, '#a01310', '#ffd23a'],
      ['liput', 'LIPUT  ·  INFO', 380, 60, '#5b2a1e', '#ffffff'],
      ['jaa', 'JÄÄTELÖ', 300, 60, '#f4efe6', '#c2255c'],
      ['hattara', 'HATTARA', 300, 60, '#e8578f', '#ffffff'],
      ['vohveli', 'VOHVELIT', 300, 60, '#e3a91c', '#3a2206'],
      ['kahvi', 'KAHVILA', 300, 60, '#1f5f4a', '#fff4e2'],
      ['onni', 'ONNENPYÖRÄ', 360, 60, '#17457e', '#ffd23a'],
      ['pallo', 'PALLONHEITTO', 360, 60, '#a01818', '#ffffff'],
      ['ankka', 'ONKI ONNEA', 360, 60, '#0f6f78', '#ffffff'],
      ['keinu', 'KEINUKARUSELLI', 420, 52, '#17457e', '#ffe9a8'],
      ['kupit', 'KAHVIKUPIT', 360, 52, '#8d1512', '#ffffff'],
      ['karam', 'KARAMELLI-KARUSELLI', 520, 52, '#7a4a12', '#fff0c8'],
      ['jarvi', 'JÄRVIKARUSELLI', 420, 52, '#0f4f78', '#ffffff'],
      ['vauhti', 'VAUHTIMATO', 420, 60, '#1f6b2c', '#ffe23a'],
      ['troika', 'TROIKA', 360, 70, '#6d1248', '#ffd9f0'],
      ['hype', 'HYPE', 300, 90, '#17171a', '#ff3b30'],
      ['shut', 'SULJETTU TALVIKAUDEN AJAN|Closed for the season', 620, 130, '#f6f4ee', '#1c2a3a']
    ])
    this.signs = S
    await pause()
    const G = (this.G = new Geo([-870, 100, -800]))
    this.boom(G, S)
    await pause()
    this.swing(G, S)
    await pause()
    this.cups(G, S)
    await pause()
    this.horses(G, S, -920.2, -829.7, 4.6, 12, 0, 'karam')
    await pause()
    this.horses(G, S, -974.4, -904.7, 5.7, 14, 1, 'jarvi')
    await pause()
    this.more((this.sh = ship(this, G)), 700)
    await pause()
    {
      const [x, z] = loc(-4, 6),
        a = Math.atan2(-0.0824, 0.9966)
      S.add('hype', 5.2, 1.5, x, 101.62, z, a, 1.1)
    }
    this.more(logs(this, G), 340)
    pondWater(G, this.h)
    this.qn = [quay(G, this.W), soffits(G, this.W)]
    await pause()
    for (const [k, r] of [
      ['tro', troika(this, G, S, Clock)],
      ['xr', xride(this, G, S, Clock)],
      ['wo', vauhtimato(this, G, S)]
    ]) {
      this[k] = r
      this.add({ x: r.x, z: r.z, ms: r.ms, far: r.far, step: r.put })
      for (const [m, x, y, z, a, o] of r.sit) this.sit(m, x, y, z, a, o)
      await pause()
    }
    this.gate(G, S)
    await pause()
    this.stalls(G, S)
    await pause()
    this.stat = mesh(P, G.build(), 1, G.o, { far: 1500 })
    await pause()
    this.scene.add(this.stat)
    const b = this.park.tornado?.board
    if (b) S.add('tornado', 3.4, 0.66, b.p[0], b.y + 0.42, b.p[2], b.a + PI, 0.5)
    this.sm = S.mesh(P.plain)
    this.scene.add(this.sm)
    {
      const T = new Signs(S.L)
      T.t.dispose()
      T.t = S.t
      for (const [x, z, a] of [
        [GATE.x, GATE.z + 1.4, 0],
        [-880.6, -735.4, 0.68]
      ])
        T.add('shut', 2.6, 0.62, x, this.h(x, z) + (x === GATE.x ? 1.75 : 1.5), z, a, 0.2)
      this.shut = T.mesh(P.plain)
      this.scene.add(this.shut)
      const g = new Geo([-870, 98, -750])
      for (const s of [-1, 1])
        for (const [x, z] of [[GATE.x + s * 1.2, GATE.z + 1.36]])
          g.rod([x, this.h(x, z), z], [x, this.h(x, z) + 2.1, z], 0.03, 6, COL.steel)
      g.box(9.3, 0.05, 0.05, GATE.x, this.h(GATE.x, GATE.z) + 1.1, GATE.z + 1.3, COL.steel)
      this.bar = mesh(P, g.build(), 1, g.o, { far: 200 })
      this.scene.add(this.bar)
    }
    this.people()
    this.board_()
    this.alive()
    await pause()
    this.zoo = new Zoo(this)
    this.zoo.build()
    this.ready = true
  }
  // the still models of town.js make room for the moving ones
  old() {
    const P = this.P
    for (const [k, L] of [
      ['swingc', [[-882.6, -789]]],
      [
        'carou',
        [
          [-920.2, -829.7],
          [-974.4, -904.7]
        ]
      ],
      ['viking', [[-1019.4, -843.1]]],
      ['troika', [[TRO.x, TRO.z]]],
      ['xride', [[-793, -884]]],
      ['swing', [[-907.8, -785.7]]] /* a garden swing stood through the fence of the cups */,
      ['table', [[-917.4, -790.5]]]
    ]) {
      for (const v of P.items?.[k] || []) if (L.some(([x, z]) => hypot(v[9] - x, v[11] - z) < 2)) v[10] = -500
      const M = P.pools?.[k]?.M
      if (M)
        for (let i = 9; i < M.length; i += 12)
          if (L.some(([x, z]) => hypot(M[i] - x, M[i + 2] - z) < 2)) M[i + 1] = -500
    }
    P.force = true
  }
  sit(m, x, y, z, a, o) {
    const c = sitter(m, x, y, z, a, o)
    this.riders.push(c)
    return c
  }
  add(o) {
    this.moving.push(o)
    for (const m of o.ms) {
      m.frustumCulled = false
      this.scene.add(m)
    }
    return o
  }
  // ---------------------------------------------------------------- Boom: seats round a lattice tower go up and fall
  boom(G, S) {
    const { x: X, z: Z } = BO,
      y = (this.by = this.h(X, Z)),
      H = 42,
      w = 0.82,
      band = (h) => {
        const t = h / H
        return t < 0.1 ? COL.red : t < 0.42 ? COL.yellow : t < 0.6 ? COL.red : t < 0.76 ? COL.yellow : COL.red
      }
    G.lathe(
      [
        [6.2, -0.6],
        [6.2, 0.32],
        [5.9, 0.4],
        [0, 0.4]
      ],
      8,
      X,
      y,
      Z,
      (i) => (i % 2 ? [0.03, 0.09, 0.22] : [0.035, 0.11, 0.27])
    )
    G.lathe(
      [
        [1.5, 0.4],
        [1.5, 0.9],
        [0, 0.9]
      ],
      8,
      X,
      y,
      Z,
      COL.concrete
    )
    for (let h = 0.4; h < H; h += 1.4) {
      const c = band(h),
        t = min(H, h + 1.4)
      for (let k = 0; k < 4; k++) {
        const a = [
            [-w, -w],
            [w, -w],
            [w, w],
            [-w, w]
          ],
          p = a[k],
          q = a[(k + 1) % 4]
        G.rod([X + p[0], y + h, Z + p[1]], [X + p[0], y + t, Z + p[1]], 0.085, 6, c)
        G.rod([X + p[0], y + h, Z + p[1]], [X + q[0], y + t, Z + q[1]], 0.04, 4, c)
        G.rod([X + q[0], y + h, Z + q[1]], [X + p[0], y + t, Z + p[1]], 0.04, 4, c)
        G.rod([X + p[0], y + t, Z + p[1]], [X + q[0], y + t, Z + q[1]], 0.04, 4, c)
      }
    }
    G.box(4.4, 0.16, 4.4, X, y + H + 0.08, Z, COL.white)
    for (const [a, b, c, d] of [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1]
    ])
      for (const h of [0.55, 1.1])
        G.rod([X + a * 2.15, y + H + h, Z + b * 2.15], [X + c * 2.15, y + H + h, Z + d * 2.15], 0.035, 5, COL.white)
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1])
        if (a || b)
          G.rod([X + a * 2.15, y + H, Z + b * 2.15], [X + a * 2.15, y + H + 1.1, Z + b * 2.15], 0.035, 5, COL.white)
    for (const s of [-1, 1]) G.rod([X + s * 1.6, y + H, Z], [X + s * 1.6, y + H + 4.6, Z], 0.09, 6, COL.steel)
    G.box(5.2, 2.5, 0.35, X, y + H + 3.3, Z, [0.35, 0.03, 0.03])
    S.add('boom', 5, 2.1, X, y + H + 3.3, Z + 0.19, 0, 1.1)
    S.add('boom', 5, 2.1, X, y + H + 3.3, Z - 0.19, PI, 1.1)
    for (let i = -4; i <= 4; i++)
      for (const q of [-1.2, 1.2])
        for (const s of [-1, 1]) G.box(0.14, 0.14, 0.1, X + i * 0.6, y + H + 3.3 + q, Z + s * 0.2, COL.lamp, 1.6)
    // fence, steps and a small booth
    const nF = 20
    for (let i = 0; i < nF; i++) {
      const a = (i / nF) * TAU,
        b = ((i + 1) / nF) * TAU,
        p = [X + sin(a) * 6.05, Z + cos(a) * 6.05],
        q = [X + sin(b) * 6.05, Z + cos(b) * 6.05]
      if (i === 0 || i === nF - 1) {
        G.rod([p[0], y + 0.3, p[1]], [p[0], y + 1.45, p[1]], 0.035, 6, COL.yellow)
        continue
      }
      for (const h of [0.55, 1, 1.45])
        G.rod([p[0], y + h, p[1]], [q[0], y + h, q[1]], h > 1.2 ? 0.03 : 0.018, 5, COL.yellow)
      G.rod([p[0], y + 0.3, p[1]], [p[0], y + 1.45, p[1]], 0.03, 5, COL.yellow)
      this.W.solid?.line?.(0, ...p, ...q, y, y, y + 1.45, y + 1.45, 0.04)
    }
    this.W.solid?.add?.(3, X, Z, 0, 1.5, 1.5, 0.05, y, y + 5)
    this.W.solid?.add?.(3, X + 4.6, Z + 6.6, 0, 0.85, 0.75, 0.02, y, y + 2.4)
    for (let k = 0; k < 2; k++) G.box(3.6, 0.2 - k * 0.0, 0.5, X, y + 0.24 - k * 0.17, Z + 6.3 + k * 0.4, COL.concrete)
    G.box(1.7, 2.3, 1.5, X + 4.6, y + 1.15, Z + 6.6, [0.03, 0.09, 0.22])
    G.box(2.1, 0.14, 1.9, X + 4.6, y + 2.37, Z + 6.6, COL.yellow)
    G.box(1.3, 0.8, 0.04, X + 4.6, y + 1.6, Z + 7.37, [0.12, 0.15, 0.17], 0.4)
    // the ring of seats
    const c = new Geo(),
      own =
        new Geo() /* the padded bar of the player's seat: from inside he sees the one of ridekit.js, this one would be cut open by the eye */
    for (const [a, r] of [
      [0, 1],
      [PI / 2, 1],
      [PI, 1],
      [-PI / 2, 1]
    ]) {
      const s = sin(a),
        q = cos(a),
        f = (u, h, v) => [q * u + s * v, h, -s * u + q * v]
      void r
      c.hull(f(0, 1.05, 1.18), f(1.4, 0, 0), [0, 0.95, 0], f(0, 0, 0.13), COL.red)
      c.hull(f(0, 2.12, 1.18), f(1.45, 0, 0), [0, 0.13, 0], f(0, 0, 0.2), COL.yellow)
      c.hull(f(0, 1.05, 0.98), f(1, 0, 0), [0, 0.6, 0], f(0, 0, 0.06), COL.dark)
      for (const u of [-0.92, 0, 0.92]) {
        c.hull(f(u, 0.92, 1.4), f(0.24, 0, 0), [0, 0.52, 0], f(0, 0, 0.09), COL.dark)
        c.hull(f(u, 0.42, 1.62), f(0.23, 0, 0), [0, 0.05, 0], f(0, 0, 0.23), COL.dark)
        const g = a === PI && !u ? own : c
        for (const e of [-0.15, 0.15])
          g.tube(
            [f(u + e, 1.5, 1.42), f(u + e, 1.52, 1.62), f(u + e, 1.3, 1.82), f(u + e * 0.8, 0.8, 1.86)],
            0.045,
            6,
            COL.yellow
          )
        g.tube([f(u - 0.15, 1, 1.86), f(u + 0.15, 1, 1.86)], 0.025, 5, COL.yellow)
      }
      for (const u of [-0.8, 0.8]) c.hull(f(u, 1.95, 1.33), f(0.07, 0, 0), [0, 0.05, 0], f(0, 0, 0.04), COL.lamp, 1.5)
    }
    const m = mesh(this.P, c.build(), 1, null, { far: 900 }),
      bow = mesh(this.P, own.build(), 1, null, { far: 200 }),
      mx = new M4(),
      o = this.add({ x: X, z: Z, ms: [m, bow], far: 900 })
    this.B = { st: 'load', t: 9, y: 0, v: 0, mx, m, bow, o }
    for (const [a, us] of [
      [0, [-0.92, 0.92]],
      [PI / 2, [-0.92, 0, 0.92]],
      [PI, [-0.92, 0.92]],
      [-PI / 2, [0, 0.92]]
    ])
      for (const u of us)
        this.sit(mx, cos(a) * u + sin(a) * 1.52, 0, -sin(a) * u + cos(a) * 1.52, a, { child: u === 0.92 && a > 0 })
    this.mine = this.sit(mx, 0, 0, -1.52, PI)
    this.ride = new Drop(this)
  }
  // ---------------------------------------------------------------- Keinukaruselli
  swing(G, S) {
    const { x, z } = SW,
      y = this.h(x, z),
      N = 20,
      R = 4.7,
      HT = 6.7,
      L = 5.25
    G.lathe(
      [
        [7.6, -0.6],
        [7.6, 0.12],
        [0, 0.12]
      ],
      40,
      x,
      y,
      z,
      [0.3, 0.29, 0.27]
    )
    G.lathe(
      [
        [2.1, 0.12],
        [2.1, 0.55],
        [1.9, 0.62],
        [0, 0.62]
      ],
      24,
      x,
      y,
      z,
      COL.blue
    )
    G.lathe(
      [
        [0.5, 0.6],
        [0.5, 5.8],
        [0, 5.8]
      ],
      14,
      x,
      y,
      z,
      COL.cream
    )
    this.fence(G, x, z, y, 7.7, 34, [0.8, 0.79, 0.74], COL.blue, 0.4)
    this.flags(G, x, z, y, 8.6, 6)
    const r = new Geo(),
      pal = (i) => STRIPE[floor(i / 2) % 3]
    r.lathe(
      [
        [5.95, 6.55],
        [3.2, 7.75],
        [0.5, 9.1],
        [0, 9.2]
      ],
      36,
      0,
      0,
      0,
      pal
    )
    r.lathe(
      [
        [0, 6.75],
        [5.9, 6.5]
      ],
      36,
      0,
      0,
      0,
      [0.6, 0.55, 0.42]
    )
    r.lathe(
      [
        [5.9, 5.95],
        [6.05, 6.1],
        [6.05, 6.6],
        [5.9, 6.65]
      ],
      36,
      0,
      0,
      0,
      (i) => (i % 6 < 3 ? COL.gold : COL.cream)
    )
    r.lathe(
      [
        [5.85, 6.6],
        [5.85, 5.95]
      ],
      36,
      0,
      0,
      0,
      COL.cream
    )
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU
      r.box(0.12, 0.12, 0.12, sin(a) * 6.1, 6.36, cos(a) * 6.1, COL.lamp, 1.5)
    }
    r.lathe(
      [
        [0.7, 1],
        [1.15, 2.6],
        [0.75, 4.6],
        [1.6, 6.5]
      ],
      18,
      0,
      0,
      0,
      (i) => (i % 3 ? COL.gold : [0.7, 0.2, 0.12])
    )
    r.lathe(
      [
        [0.28, 9.1],
        [0.34, 9.45],
        [0.1, 9.7],
        [0.02, 10.5],
        [0, 10.5]
      ],
      10,
      0,
      0,
      0,
      COL.gold
    )
    const c = new Geo()
    for (const s of [-1, 1]) {
      c.rod([s * 0.1, 0, 0], [s * 0.24, -L + 0.55, 0.16], 0.011, 3, COL.steel)
      c.rod([s * 0.1, 0, 0], [s * 0.24, -L + 0.2, -0.2], 0.011, 3, COL.steel)
      c.box(0.04, 0.26, 0.4, s * 0.25, -L + 0.14, -0.02, COL.red)
    }
    c.box(0.5, 0.05, 0.42, 0, -L, 0, COL.red)
    c.hull([0, -L + 0.27, 0.2], [0.25, 0, 0], [0, 0.26, 0.05], [0, 0, 0.02], COL.yellow)
    c.rod([-0.25, -L + 0.24, -0.24], [0.25, -L + 0.24, -0.24], 0.018, 5, COL.steel)
    c.box(0.36, 0.03, 0.14, 0, -L - 0.4, -0.34, COL.steel)
    const mr = mesh(this.P, r.build(), 1, null),
      mc = mesh(this.P, c.build(), N, null),
      ck = new Clock(58, 26, 0.98, 12),
      F = Array.from({ length: N }, () => new M4())
    for (let i = 0; i < N; i++)
      if (i % 5 !== 2 && i % 7 !== 3) this.sit(F[i], 0, -L - 0.43, -0.07, PI, { child: i % 3 === 0 })
    S.add('keinu', 3.4, 0.42, x + 1.9, y + 2.3, z + 8.1, 0, 0.5)
    for (const s of [-1.7, 1.7]) G.rod([x + 1.9 + s, y, z + 8.05], [x + 1.9 + s, y + 2.5, z + 8.05], 0.04, 6, COL.steel)
    this.sw = { F: F[3], ck, y, up: -L + 0.84 }
    this.add({
      x,
      z,
      ms: [mr, mc],
      far: 700,
      step: (dt, shut) => {
        ck.step(dt, shut)
        const w = ck.k * ck.w
        let f = this.sf || 0
        for (let k = 0; k < 4; k++) f = atan2(w * w * (R + L * sin(f)), 9.81)
        this.sf = f
        R0.makeRotationY(-ck.a).setPosition(x, y, z)
        mr.setMatrixAt(0, R0)
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU,
            q = i % 2 ? R : R - 0.95
          F[i].makeRotationY(a).setPosition(sin(a + PI / 2) * q, HT - 0.1, cos(a + PI / 2) * q)
          Q0.makeRotationZ(f * (1 + 0.02 * sin(ck.t * 1.3 + i)))
          F[i].multiply(Q0).premultiply(R0)
          mc.setMatrixAt(i, F[i])
        }
      }
    })
  }
  // ---------------------------------------------------------------- Kahvikupit
  cups(G, S) {
    const { x, z } = CUP,
      y = this.h(x, z),
      N = 7
    G.lathe(
      [
        [5.5, -0.6],
        [5.5, 0.2],
        [0, 0.2]
      ],
      36,
      x,
      y,
      z,
      [0.3, 0.29, 0.27]
    )
    this.fence(G, x, z, y, 6.2, 28, COL.white, COL.red, 2.3)
    const r = new Geo()
    r.lathe(
      [
        [5.1, 0.2],
        [5.1, 0.34],
        [4.6, 0.36],
        [2.4, 0.36],
        [0, 0.36]
      ],
      32,
      0,
      0,
      0,
      (i) => (i % 4 < 2 ? [0.05, 0.22, 0.5] : [0.1, 0.36, 0.6])
    )
    r.lathe(
      [
        [0.9, 0.36],
        [1.1, 0.8],
        [0.75, 1.5],
        [0.95, 1.9],
        [0.5, 2.15],
        [0, 2.2]
      ],
      20,
      0,
      0,
      0,
      COL.cream
    )
    r.tube(
      [
        [0.8, 1.6, 0],
        [1.3, 1.75, 0],
        [1.6, 2.2, 0]
      ],
      0.13,
      8,
      COL.cream
    )
    r.tube(
      [
        [-0.85, 1.7, 0],
        [-1.35, 1.6, 0],
        [-1.3, 1.05, 0],
        [-0.9, 0.9, 0]
      ],
      0.08,
      8,
      COL.gold
    )
    r.lathe(
      [
        [0.16, 2.15],
        [0.2, 2.35],
        [0, 2.45]
      ],
      10,
      0,
      0,
      0,
      COL.red
    )
    const c = new Geo(),
      cc = (i) => (floor(i / 2) % 2 ? COL.red : COL.white)
    c.lathe(
      [
        [1.15, 0],
        [1.2, 0.05],
        [0.5, 0.08],
        [0.5, 0.12]
      ],
      24,
      0,
      0,
      0,
      COL.white
    )
    c.lathe(
      [
        [0.55, 0.1],
        [0.85, 0.3],
        [0.98, 0.7],
        [1.02, 0.98],
        [0.97, 1]
      ],
      24,
      0,
      0,
      0,
      cc
    )
    c.lathe(
      [
        [0.95, 1],
        [0.9, 0.7],
        [0.8, 0.3]
      ],
      24,
      0,
      0,
      0,
      COL.cream
    )
    c.lathe(
      [
        [0.86, 0.44],
        [0.5, 0.44]
      ],
      24,
      0,
      0,
      0,
      COL.wood
    )
    c.lathe(
      [
        [0.5, 0.44],
        [0.5, 0.14]
      ],
      24,
      0,
      0,
      0,
      COL.wood
    )
    c.lathe(
      [
        [0.8, 0.14],
        [0, 0.14]
      ],
      16,
      0,
      0,
      0,
      COL.dark
    )
    c.lathe(
      [
        [0.05, 0.14],
        [0.05, 0.72],
        [0.27, 0.74],
        [0.27, 0.78],
        [0, 0.8]
      ],
      14,
      0,
      0,
      0,
      COL.steel
    )
    c.tube(
      [
        [1, 0.85, 0],
        [1.32, 0.8, 0],
        [1.34, 0.45, 0],
        [0.95, 0.35, 0]
      ],
      0.055,
      7,
      COL.white
    )
    const mr = mesh(this.P, r.build(), 1, null),
      mc = mesh(this.P, c.build(), N, null),
      ck = new Clock(50, 24, 0.62, 30),
      F = Array.from({ length: N }, () => new M4())
    for (let i = 0; i < N; i++)
      for (let k = 0; k < (i % 3 === 2 ? 0 : i % 2 ? 3 : 2); k++) {
        const a = k * 1.9 + i
        this.sit(F[i], sin(a) * 0.6, 0.0, cos(a) * 0.6, a + PI, { child: (k + i) % 2 === 0 })
      }
    S.add('kupit', 2.9, 0.4, x + 5.2, y + 2.3, z + 4.4, 0.8, 0.5)
    for (const s of [-1.4, 1.4])
      G.rod(
        [x + 5.17 + s * cos(0.8), y, z + 4.37 - s * sin(0.8)],
        [x + 5.17 + s * cos(0.8), y + 2.5, z + 4.37 - s * sin(0.8)],
        0.04,
        6,
        COL.steel
      )
    this.cu = { F: F[1], ck, y }
    this.add({
      x,
      z,
      ms: [mr, mc],
      far: 380,
      step: (dt, shut) => {
        ck.step(dt, shut)
        R0.makeRotationY(ck.a).setPosition(x, y, z)
        mr.setMatrixAt(0, R0)
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU
          F[i]
            .makeRotationY(-ck.a * (2.6 + (i % 3) * 0.7) + i)
            .setPosition(sin(a) * 3.55, 0.36, cos(a) * 3.55)
            .premultiply(R0)
          mc.setMatrixAt(i, F[i])
        }
      }
    })
  }
  // ---------------------------------------------------------------- merry-go-rounds
  horses(G, S, x, z, R, N, kind, sign) {
    const y = this.h(x, z),
      top = 3.9
    G.lathe(
      [
        [R + 0.5, -0.6],
        [R + 0.5, 0.18],
        [0, 0.18]
      ],
      36,
      x,
      y,
      z,
      [0.3, 0.29, 0.27]
    )
    this.fence(G, x, z, y, R + 1.5, round(R * 5.2), [0.8, 0.8, 0.77], COL.red, 0)
    const r = new Geo(),
      gold = COL.gold,
      roof = kind
        ? [
            [0.72, 0.2, 0.1],
            [0.8, 0.74, 0.58]
          ]
        : [
            [0.03, 0.16, 0.5],
            [0.8, 0.8, 0.76]
          ],
      n = 32
    r.lathe(
      [
        [R, 0.2],
        [R, 0.42],
        [0, 0.42]
      ],
      n,
      0,
      0,
      0,
      (i) => (i % 2 ? COL.wood : [0.4, 0.27, 0.15])
    )
    r.lathe(
      [
        [R + 0.35, top + 0.62],
        [R * 0.45, top + 1.55],
        [0.3, top + 2.1],
        [0, top + 2.15]
      ],
      n,
      0,
      0,
      0,
      (i) => roof[floor(i / 2) % 2]
    )
    r.lathe(
      [
        [1, top + 0.3],
        [R + 0.3, top + 0.1]
      ],
      n,
      0,
      0,
      0,
      [0.55, 0.42, 0.24]
    )
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU,
        b = ((i + 1) / 16) * TAU,
        m = (a + b) / 2,
        q = R + 0.36,
        e = (t, h, k = 0) => [sin(t) * (q + k), h, cos(t) * (q + k)],
        mid = q * cos(PI / 16)
      r.quad(e(a, top - 0.02), e(b, top - 0.02), e(b, top + 0.7), e(a, top + 0.7), i % 2 ? gold : COL.cream, 0, true)
      r.quad(e(a, top - 0.02, 0.01), e(m, top - 0.26, 0.01), e(b, top - 0.02, 0.01), e(b, top, 0.01), gold, 0, true)
      r.hull(
        [sin(m) * (mid + 0.02), top + 0.36, cos(m) * (mid + 0.02)],
        [cos(m) * 0.5, 0, -sin(m) * 0.5],
        [0, 0.2, 0],
        [sin(m) * 0.02, 0, cos(m) * 0.02],
        [
          [0.4, 0.6, 0.72],
          [0.65, 0.5, 0.42],
          [0.45, 0.6, 0.4]
        ][i % 3]
      )
      r.lathe(
        [
          [0.16, top + 0.7],
          [0.12, top + 0.86],
          [0, top + 0.95]
        ],
        6,
        sin(a) * q,
        0,
        cos(a) * q,
        gold
      )
      for (let k = 0; k < 4; k++) {
        const t = a + ((b - a) * (k + 0.5)) / 4
        r.box(0.08, 0.08, 0.08, sin(t) * (q + 0.02), top + 0.66, cos(t) * (q + 0.02), COL.lamp, 1.8)
        r.box(0.07, 0.07, 0.07, sin(t) * (q + 0.02), top + 0.02, cos(t) * (q + 0.02), COL.lamp, 1.8)
      }
    }
    r.lathe(
      [
        [1.15, 0.42],
        [1.15, top - 0.5],
        [1.7, top + 0.2]
      ],
      10,
      0,
      0,
      0,
      (i) => (i % 2 ? gold : [0.5, 0.33, 0.2])
    )
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU
      r.hull(
        [sin(a) * 1.13, 1.9, cos(a) * 1.13],
        [cos(a) * 0.24, 0, -sin(a) * 0.24],
        [0, 0.85, 0],
        [sin(a) * 0.02, 0, cos(a) * 0.02],
        [0.5, 0.56, 0.58]
      )
      r.box(0.08, 0.08, 0.08, sin(a) * 1.2, 3, cos(a) * 1.2, COL.lamp, 1.6)
    }
    r.lathe(
      [
        [0.3, top + 2.05],
        [0.42, top + 2.3],
        [0.2, top + 2.5],
        [0.06, top + 3],
        [0, top + 3.1]
      ],
      10,
      0,
      0,
      0,
      gold
    )
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU,
        q = i % 2 ? R - 0.75 : R - 1.95
      r.rod([sin(a) * q, 0.42, cos(a) * q], [sin(a) * q, top + 0.3, cos(a) * q], 0.026, 6, gold)
    }
    const h = new Geo(),
      W = kind ? [0.62, 0.58, 0.5] : [0.75, 0.74, 0.7],
      mane = [0.28, 0.27, 0.27]
    h.tube(
      [
        [0, 0.98, 0.5],
        [0, 1, 0.44],
        [0, 1.02, 0.2],
        [0, 0.99, -0.05],
        [0, 1.02, -0.3],
        [0, 1, -0.48],
        [0, 0.96, -0.56]
      ],
      [0.02, 0.15, 0.2, 0.19, 0.2, 0.15, 0.02],
      10,
      W
    )
    h.tube(
      [
        [0, 1.05, 0.34],
        [0, 1.32, 0.55],
        [0, 1.56, 0.62],
        [0, 1.62, 0.66]
      ],
      [0.17, 0.12, 0.09, 0.05],
      8,
      W
    )
    h.tube(
      [
        [0, 1.62, 0.58],
        [0, 1.57, 0.72],
        [0, 1.43, 0.9],
        [0, 1.4, 0.94]
      ],
      [0.07, 0.095, 0.06, 0.03],
      8,
      W
    )
    h.tube(
      [
        [0, 1.2, 0.26],
        [0, 1.45, 0.46],
        [0, 1.66, 0.54]
      ],
      [0.05, 0.07, 0.03],
      5,
      mane
    )
    h.tube(
      [
        [0, 1.05, -0.5],
        [0, 0.98, -0.68],
        [0, 0.66, -0.78]
      ],
      [0.04, 0.07, 0.02],
      6,
      mane
    )
    for (const s of [-1, 1]) {
      h.rod([s * 0.05, 1.63, 0.6], [s * 0.06, 1.73, 0.6], 0.025, 4, W, 0, 0.005)
      h.tube(
        [
          [s * 0.1, 0.92, 0.4],
          [s * 0.11, 0.66, 0.58],
          [s * 0.11, 0.5, 0.42]
        ],
        [0.07, 0.045, 0.035],
        6,
        W
      )
      h.tube(
        [
          [s * 0.1, 0.92, -0.42],
          [s * 0.11, 0.66, -0.52],
          [s * 0.11, 0.44, -0.72]
        ],
        [0.09, 0.05, 0.035],
        6,
        W
      )
    }
    h.hull([0, 1.19, -0.02], [0.17, 0, 0], [0, 0.035, 0], [0, 0, 0.24], COL.red)
    h.hull([0, 1.04, -0.02], [0.205, 0, 0], [0, 0.14, 0], [0, 0, 0.17], kind ? COL.turq : COL.blue)
    h.tube(
      [
        [0, 1.3, 0.17],
        [0, 1.2, 0.17]
      ],
      0.06,
      6,
      COL.gold
    )
    const mr = mesh(this.P, r.build(), 1, null),
      mh = mesh(this.P, h.build(), N, null),
      ck = new Clock(62, 24, 0.52, 20 + kind * 31),
      F = Array.from({ length: N }, () => new M4())
    for (let i = 0; i < N; i++) if ((i * 5 + kind) % 7 < 4) this.sit(F[i], 0, 0.78, -0.04, 0, { child: i % 4 !== 1 })
    {
      const a = 0.35,
        X = x + sin(a) * (R + 1.6),
        Z = z + cos(a) * (R + 1.6)
      S.add(sign, 3.2, 0.36, X, y + 2.2, Z + 0.06, a, 0.5)
      for (const s of [-1.5, 1.5])
        G.rod([X + s * cos(a), y, Z - s * sin(a)], [X + s * cos(a), y + 2.4, Z - s * sin(a)], 0.04, 6, COL.steel)
    }
    if (!kind) this.ho = { F: F[1], ck, y, x, z, R }
    this.add({
      x,
      z,
      ms: [mr, mh],
      far: 420,
      step: (dt, shut) => {
        ck.step(dt, shut)
        R0.makeRotationY(ck.a).setPosition(x, y, z)
        mr.setMatrixAt(0, R0)
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU,
            q = i % 2 ? R - 0.75 : R - 1.95
          F[i]
            .makeRotationY(a + PI / 2)
            .setPosition(sin(a) * q, 0.2 + 0.2 * sin(ck.a * 4.2 + i * 2.4), cos(a) * q)
            .premultiply(R0)
          mh.setMatrixAt(i, F[i])
        }
      }
    })
  }
  // ---------------------------------------------------------------- the rides one can board: which seat, from where, and where one gets off
  board_() {
    const p = this.park,
      T = new M4(),
      Y = new M4(),
      L = (this.rides = []),
      put = (o, F, x, y, z, a, seat) => {
        const r = new Rider(p, {
          frame: (M) => {
            M.copy(F)
              .multiply(T.makeTranslation(x, y, z))
              .multiply(Y.makeRotationY(a))
          },
          near: (q) => hypot(q.x - o.c[0], q.z - o.c[1]) < o.r && abs(q.y - o.y) < 1.7,
          ...o
        })
        if (seat) r.me_ = this.sit(F, ...seat)
        L.push(r)
        return r
      },
      ck = (k) => ({ open: () => k.open, wait: () => k.rest, go: () => k.soon() }),
      out = (x, z, a, r) => [x + sin(a) * r, z + cos(a) * r, a + PI],
      mid = (x, y, z) => (v) => v.set(x, y, z)
    const s = this.sw,
      c = this.cu,
      h = this.ho,
      t = this.tro,
      x = this.xr,
      v = this.sh
    put(
      {
        name: 'the swing carousel',
        text: 'Round and round above the square.',
        c: [SW.x, SW.z],
        r: 10.6,
        y: s.y,
        out: out(SW.x, SW.z, 0.49, 8.9),
        mid: mid(SW.x, s.y + 3.4, SW.z),
        D: 14,
        side: 1.35,
        tilt: -0.16,
        ...ck(s.ck)
      },
      s.F,
      0,
      s.up,
      -0.12,
      0,
      [0, -5.25 - 0.43, -0.07, PI]
    )
    put(
      {
        name: 'the tea cups',
        many: true,
        text: 'The floor turns one way and your cup the other.',
        c: [CUP.x, CUP.z],
        r: 8.6,
        y: c.y,
        out: out(CUP.x, CUP.z, 2.41, 7.4),
        mid: mid(CUP.x, c.y + 1.4, CUP.z),
        D: 11,
        tilt: -0.2,
        ...ck(c.ck)
      },
      c.F,
      sin(6.05) * 0.66,
      1.24,
      cos(6.05) * 0.66,
      6.05,
      [sin(6.05) * 0.6, 0, cos(6.05) * 0.6, 6.05 + PI]
    )
    L[1].body = null
    put(
      {
        name: 'the merry-go-round',
        text: 'Karamelli-karuselli, a ride for all ages.',
        c: [h.x, h.z],
        r: 7.6,
        y: h.y,
        out: out(h.x, h.z, 0.06, 7),
        mid: mid(h.x, h.y + 2, h.z),
        D: 11,
        ...ck(h.ck)
      },
      h.F,
      0,
      2.05,
      0.06,
      PI,
      [0, 0.78, -0.04, 0]
    )
    L[2].body = null
    put(
      {
        name: 'Troika',
        text: 'Three stars turn round each other and rise.',
        c: [TRO.x, TRO.z],
        r: 13,
        y: t.y,
        out: out(TRO.x, TRO.z, 2.97, 11.7),
        mid: mid(TRO.x, t.y + 3, TRO.z),
        D: 18,
        tilt: -0.14,
        ...ck(t.ck)
      },
      t.F,
      0.31,
      1.17,
      -0.18,
      PI,
      [0.31, -0.1, -0.33, 0]
    )
    put(
      {
        name: 'X',
        text: 'The wheel turns while the arm swings higher and higher.',
        c: [XX.x, XX.z],
        r: 9.6,
        y: x.y,
        out: out(XX.x, XX.z, 2, 8.6),
        mid: mid(XX.x, x.y + 9, XX.z),
        D: 24,
        tilt: -0.1,
        body: 'horns',
        ...ck(x.ck)
      },
      x.F,
      0,
      -0.02,
      x.RW + 0.6,
      PI,
      [0, -1.27, x.RW + 0.42, 0]
    )
    const w = this.wo
    put(
      {
        name: 'Vauhtimato',
        text: 'Three rounds with the speedy worm.',
        c: w.c,
        r: 5.4,
        y: w.y,
        out: w.out,
        mid: mid(w.x, w.y + 1.5, w.z),
        D: 17,
        side: -2.2,
        tilt: -0.1,
        open: w.open,
        wait: w.wait,
        go: w.go
      },
      w.F,
      0.2,
      1.24,
      -0.16,
      PI,
      [0.2, -0.12, -0.24, 0]
    )
    if (v)
      put(
        {
          name: 'Viikinkilaiva',
          text: 'The ship swings from side to side.',
          c: [v.x, v.z],
          r: 10.4,
          y: this.h(v.x, v.z),
          out: [v.gate[0], v.gate[1], v.gate[2]],
          mid: mid(v.x, v.y + 4.5, v.z),
          D: 17,
          tilt: -0.12,
          open: v.open,
          wait: v.wait,
          go: v.go
        },
        v.F,
        0.45,
        -5.74,
        4.02,
        0,
        [0.45, -7.01, 4.2, PI]
      )
  }
  offer() {
    for (const r of this.rides || []) {
      const o = r.offer()
      if (o) return o
    }
    return null
  }
  fence(G, x, z, y, r, n, c, c2, gap) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + gap,
        b = ((i + 1) / n) * TAU + gap,
        p = [x + sin(a) * r, z + cos(a) * r],
        q = [x + sin(b) * r, z + cos(b) * r]
      G.rod([p[0], y, p[1]], [p[0], y + 1.08, p[1]], 0.035, 6, c2)
      if (i === 0) continue
      const Y = max(0, 0)
      void Y
      for (const h of [0.14, 1]) G.rod([p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.024, 5, c2)
      for (let k = 1; k < 7; k++) {
        const t = k / 7
        G.rod(
          [p[0] + (q[0] - p[0]) * t, y + 0.14, p[1] + (q[1] - p[1]) * t],
          [p[0] + (q[0] - p[0]) * t, y + 1, p[1] + (q[1] - p[1]) * t],
          0.016,
          4,
          c
        )
      }
      this.W.solid?.line?.(0, ...p, ...q, y, y, y + 1.05, y + 1.05, 0.04)
    }
  }
  flags(G, x, z, y, r, n) {
    const C = [COL.red, COL.yellow, COL.blue, COL.green, COL.pink, COL.turq]
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.5,
        X = x + sin(a) * r,
        Z = z + cos(a) * r,
        Y = this.h(X, Z)
      if (this.W.inside(X, Z, Y + 1)) continue
      this.pole(G, X, Y, Z, C[i % 6])
    }
  }
  pole(G, x, y, z, c, h = 6.5) {
    G.rod([x, y - 0.2, z], [x, y + h, z], 0.05, 7, [0.7, 0.7, 0.68], 0, 0.03)
    G.lathe(
      [
        [0.07, h],
        [0.07, h + 0.1],
        [0, h + 0.14]
      ],
      8,
      x,
      y,
      z,
      COL.gold
    )
    G.flag(x + 0.04, y + h - 0.1, z, 1.7, 1, c, null, 0, 0.32)
    this.W.solid?.add?.(2, x, z, 0, 0, 0, 0.08, y, y + 4)
  }
  // ---------------------------------------------------------------- main gate: a long wooden wall with the name, an opening with turnstiles, ticket windows
  gate(G, S) {
    const { x: X, z: Z } = GATE,
      y = this.h(X, Z),
      wood = [0.36, 0.185, 0.078],
      wood2 = [0.31, 0.155, 0.062],
      tilt = (u) => -Math.atan((3.2 * u) / 144),
      H = 5.1,
      bend = (u) => -((u / 12) ** 2) * 1.6,
      P = (u, h, f = 0) => [X + u, y + h, Z - bend(u) + f] /* the ends come towards the visitor */,
      open = 4.7,
      U0 = -13.4,
      U1 = 9.6,
      wall = (a, b, lo, hi) => {
        const n = ceil((b - a) / 1.2)
        for (let i = 0; i < n; i++) {
          const u = a + ((b - a) * i) / n,
            v = a + ((b - a) * (i + 1)) / n,
            m = ceil((hi - lo) / 0.3)
          for (let k = 0; k < m; k++) {
            const p = lo + ((hi - lo) * k) / m,
              q = lo + ((hi - lo) * (k + 1)) / m
            const c = (k % 2 ? wood : wood2).map(
              (e) => e * (0.9 + 0.2 * abs(sin(k * 7.3 + ((i + (k % 3)) >> 1) * 3.1)))
            )
            G.quad(P(u, p, 0.2), P(v, p, 0.2), P(v, q, 0.2), P(u, q, 0.2), c)
          }
          G.quad(P(v, lo, -0.2), P(u, lo, -0.2), P(u, hi, -0.2), P(v, hi, -0.2), wood2)
          G.quad(P(u, hi, 0.24), P(v, hi, 0.24), P(v, hi, -0.24), P(u, hi, -0.24), [0.22, 0.22, 0.2], 0, true)
          G.quad(P(v, lo, 0.22), P(u, lo, 0.22), P(u, lo, -0.2), P(v, lo, -0.2), wood2, 0, true)
        }
      }
    wall(U0, -open, -0.4, H)
    wall(open, U1, -0.4, H)
    wall(-open, open, 3.1, H)
    for (const u of [U0, U1, -open, open])
      G.quad(
        P(u, -0.4, 0.22),
        P(u, -0.4, -0.2),
        P(u, u === U0 || u === U1 ? H : 3.1, -0.2),
        P(u, u === U0 || u === U1 ? H : 3.1, 0.22),
        wood2,
        0,
        true
      )
    for (const u of [-open, -1.6, 1.6, open]) G.rod(P(u, -0.2, 0.05), P(u, 3.1, 0.05), 0.09, 8, [0.03, 0.08, 0.2])
    for (const u of [-3.1, 0, 3.1]) {
      G.box(0.5, 1.02, 1.5, X + u, y + 0.5, Z - bend(u) - 0.1, COL.steel)
      for (const k of [0, 2.1, 4.2])
        G.rod(
          [X + u + 0.25, y + 0.85, Z - bend(u) - 0.1],
          [X + u + 0.25 + 0.5, y + 0.85 + sin(k) * 0.24, Z - bend(u) - 0.1 + cos(k) * 0.3],
          0.02,
          5,
          COL.steel
        )
    }
    G.box(8.9, 1.02, 0.34, X, y + 4.13, Z + 0.4, wood2)
    S.add('sark', 8.7, 0.84, X, y + 4.13, Z + 0.58, 0, 0.55)
    // ticket windows under a small roof
    for (const u of [-10.6, -8.4]) {
      const p = P(u, 1.65, 0.24)
      G.box(1.86, 1.26, 0.06, p[0], p[1], p[2] + 0.02, COL.white, 0, tilt(u))
      G.box(1.7, 1.1, 0.08, p[0], p[1], p[2] + 0.03, [0.1, 0.13, 0.15], 0.5, tilt(u))
      G.box(1.9, 0.07, 0.4, p[0], p[1] - 0.6, p[2] + 0.16, COL.steel, 0, tilt(u))
    }
    {
      const p = P(-9.5, 2.62, 0.5)
      G.box(5, 0.1, 1, p[0], p[1], p[2] + 0.1, [0.16, 0.09, 0.05], 0, tilt(-9.5))
      S.add('liput', 2.9, 0.4, p[0], p[1] - 0.2, p[2] + 0.52, 0, 0.6)
    }
    for (const u of [-6.4, 7.2]) {
      const p = P(u, 1.6, 0.27)
      G.box(1.4, 2.0, 0.08, p[0], p[1], p[2], COL.white, 0, tilt(u))
      G.box(1.26, 1.86, 0.1, p[0], p[1], p[2] + 0.02, [0.02, 0.2, 0.24], 0, tilt(u))
    }
    for (const u of [-12.4, -5.6, 5.6, 8.8]) {
      const p = P(u, 0, 1.1)
      this.tub(G, p[0], this.h(p[0], p[2]), p[2])
    }
    const C = [COL.red, COL.yellow, COL.blue, COL.green, COL.pink]
    for (let i = 0; i < 5; i++) {
      const p = P(-12 + i * 4.6 + (i > 1 ? 2 : 0), 0, -1)
      this.pole(G, p[0], y, p[2], C[i], 8.6)
    }
    for (let u = -12.4; u < 9; u += 2.6) {
      const p = P(u, 4.86, 0.42)
      G.box(0.16, 0.14, 0.3, p[0], p[1], p[2], COL.lamp, 1.7)
    }
    const W = this.W
    for (const [a, b] of [
      [U0, -open],
      [open, U1]
    ])
      for (let u = a; u < b - 0.01; u += (b - a) / 3) {
        const v = u + (b - a) / 3,
          p = P(u, 0),
          q = P(v, 0)
        W.addWall?.([y + H, p[0], p[2] - 0.2, q[0], q[2] - 0.2, q[0], q[2] + 0.2, p[0], p[2] + 0.2])
      }
    for (const u of [-3.1, 0, 3.1]) W.solid?.add?.(3, X + u, Z - bend(u) - 0.1, 0, 0.25, 0.75, 0.02, y, y + 1.02)
  }
  tub(G, x, y, z) {
    G.lathe(
      [
        [0.3, 0],
        [0.42, 0.55],
        [0.36, 0.55],
        [0, 0.5]
      ],
      12,
      x,
      y,
      z,
      [0.42, 0.16, 0.07]
    )
    const C = [COL.pink, COL.white, COL.yellow, COL.red]
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4,
        r = 0.4 * sqrt(i / 22),
        h = 0.6 + 0.24 * (1 - r) + 0.05 * sin(i * 3)
      G.lathe(
        [
          [0.1, -0.05],
          [0.09, 0.03],
          [0, 0.07]
        ],
        5,
        x + sin(a) * r,
        y + h,
        z + cos(a) * r,
        i % 3 ? C[i % 4] : [0.05, 0.16, 0.04]
      )
    }
    this.W.solid?.add?.(2, x, z, 0, 0, 0, 0.4, y, y + 0.7)
  }
  // ---------------------------------------------------------------- stalls, benches, lamps
  stalls(G, S) {
    const L = [
      [-872.6, -803.6, 0, 'onni', COL.blue, 1],
      [-866.2, -803.6, 0, 'pallo', COL.red, 1],
      [-859.8, -803.6, 0, 'ankka', COL.turq, 1],
      [-903.4, -803.6, 0.42, 'jaa', COL.pink, 0],
      [-852.5, -775.4, -PI / 2, 'hattara', COL.pink, 0],
      [-852.5, -782.4, -PI / 2, 'vohveli', COL.yellow, 0],
      [-822.5, -838.5, 0.3, 'kahvi', COL.green, 0]
    ]
    this.st = L
    for (const [x, z, a, k, c, game] of L) {
      const y = this.h(x, z),
        s = sin(a),
        q = cos(a),
        p = (u, h, v) => [x + q * u + s * v, y + h, z - s * u + q * v],
        B = (w, h, d, u, t, v, col, e) => {
          const m = p(u, t, v)
          G.box(w, h, d, m[0], m[1], m[2], col, e, a)
        },
        w = game ? 5 : 3.4,
        d = 2.5,
        cr = [0.8, 0.76, 0.66]
      B(w, 0.3, d, 0, 0, 0, COL.concrete)
      B(w, 2.7, 0.1, 0, 1.45, -d / 2 + 0.05, cr)
      for (const i of [-1, 1]) B(0.1, 2.7, d, i * (w / 2 - 0.05), 1.45, 0, cr)
      B(w, 0.95, 0.12, 0, 0.6, d / 2 - 0.06, c)
      B(w + 0.1, 0.06, 0.55, 0, 1.1, d / 2 + 0.1, COL.wood)
      B(w, 0.1, d, 0, 2.8, 0, [0.5, 0.48, 0.42])
      B(w - 0.4, 0.05, 0.12, 0, 2.7, 0.3, COL.lamp, 1.4)
      const n = round(w / 0.5)
      for (let i = 0; i < n; i++) {
        const u0 = -w / 2 - 0.1 + ((w + 0.2) * i) / n,
          u1 = u0 + (w + 0.2) / n,
          C = i % 2 ? c : [0.82, 0.8, 0.74]
        G.quad(
          p(u0, 2.35, d / 2 + 1),
          p(u1, 2.35, d / 2 + 1),
          p(u1, 2.86, d / 2 - 0.02),
          p(u0, 2.86, d / 2 - 0.02),
          C,
          0,
          true
        )
        G.quad(p(u0, 2.1, d / 2 + 1), p(u1, 2.1, d / 2 + 1), p(u1, 2.35, d / 2 + 1), p(u0, 2.35, d / 2 + 1), C, 0, true)
      }
      B(w * 0.8, 0.6, 0.06, 0, 3.05, d / 2 + 0.25, [0.12, 0.12, 0.12])
      {
        const m = p(0, 3.05, d / 2 + 0.29)
        S.add(k, w * 0.76, 0.52, m[0], m[1], m[2], a, 0.9)
      }
      for (let i = 0; i <= n; i++) B(0.07, 0.07, 0.07, -w / 2 + (w * i) / n, 2.06, d / 2 + 1, COL.lamp, 1.8)
      if (game)
        for (let i = 0; i < 26; i++) {
          const C = [COL.pink, COL.yellow, COL.turq, COL.white, [0.3, 0.17, 0.08], COL.green][i % 6],
            u = -w / 2 + 0.35 + (i % 13) * ((w - 0.7) / 12),
            t = i < 13 ? 2.2 : 1.65,
            m = p(u, t, -d / 2 + 0.28)
          G.lathe(
            [
              [0.05, -0.17],
              [0.13, -0.1],
              [0.12, 0.03],
              [0.07, 0.08],
              [0.1, 0.16],
              [0.07, 0.24],
              [0, 0.26]
            ],
            8,
            m[0],
            m[1],
            m[2],
            C
          )
        }
      else {
        B(0.6, 0.45, 0.4, -w / 2 + 0.6, 1.35, d / 2 - 0.3, COL.steel)
        B(1, 0.7, 0.06, w / 2 - 0.8, 2, -d / 2 + 0.13, [0.05, 0.06, 0.07], 0.3)
      }
      if (k === 'hattara')
        for (let i = 0; i < 5; i++) {
          const m = p(-0.9 + i * 0.4, 1.62, d / 2 + 0.05)
          G.lathe(
            [
              [0.02, -0.2],
              [0.13, -0.05],
              [0.16, 0.08],
              [0.1, 0.2],
              [0, 0.23]
            ],
            9,
            m[0],
            m[1],
            m[2],
            i % 2 ? [0.85, 0.45, 0.6] : [0.55, 0.72, 0.85]
          )
          G.rod([m[0], m[1] - 0.45, m[2]], [m[0], m[1] - 0.1, m[2]], 0.012, 4, COL.white)
        }
      if (k === 'vohveli' || k === 'kahvi') {
        const a0 = p(-1.1, 2.6, -0.5),
          a1 = p(-1.1, 3.75, -0.5)
        G.rod(a0, a1, 0.09, 10, COL.steel)
        G.lathe(
          [
            [0.17, 1.2],
            [0, 1.32]
          ],
          10,
          ...a0,
          COL.steel
        )
      }
      const f = p(0, 0, 0)
      this.W.solid?.add?.(3, f[0], f[2], a, w / 2, d / 2, 0.02, y, y + 2.9)
    }
    // benches: two boards for the seat, two for the back
    this.bn = [
      [-874.5, -797.6, PI],
      [-889.6, -779.6, 0.3],
      [-878, -778.6, 0],
      [-855.6, -790, PI / 2 + PI],
      [-905.5, -811.5, 0.45],
      [-912.6, -821.3, 0.5],
      [-921.5, -822.3, 0.2],
      [-899.5, -787, -PI / 2],
      [-816.4, -836.2, 0.9],
      [-801.2, -836.8, -0.8],
      [-870.6, -772.5, PI / 2],
      [-889.5, -806, 0.3]
    ]
    for (const [x, z, a] of this.bn) {
      const y = this.h(x, z),
        s = sin(a),
        q = cos(a),
        B = (w, h, d, u, t, v, c, e = 0) => G.box(w, h, d, x + q * u + s * v, y + t, z - s * u + q * v, c, e, a)
      for (const v of [-0.13, 0.05, 0.22]) B(1.8, 0.045, 0.15, 0, 0.44, v, COL.wood)
      for (const t of [0.66, 0.84]) B(1.8, 0.13, 0.04, 0, t, -0.27, COL.wood)
      for (const u of [-0.7, 0.7]) {
        B(0.06, 0.44, 0.44, u, 0.22, 0.04, COL.dark)
        B(0.05, 0.5, 0.05, u, 0.68, -0.3, COL.dark)
      }
      this.W.solid?.add?.(3, x, z, a, 0.9, 0.28, 0.02, y, y + 0.9)
    }
    // strings of lamps from post to post
    const run = (P) => {
      let o = null
      for (const [x, z] of P) {
        const y = this.h(x, z)
        if (!this.W.inside(x, z, y + 1)) {
          G.rod([x, y - 0.3, z], [x, y + 4.6, z], 0.06, 7, [0.05, 0.13, 0.3])
          G.lathe(
            [
              [0.1, 4.6],
              [0.16, 4.75],
              [0.1, 4.9],
              [0, 4.95]
            ],
            8,
            x,
            y,
            z,
            COL.lamp,
            1.8
          )
          this.W.solid?.add?.(2, x, z, 0, 0, 0, 0.09, y, y + 4)
        }
        const p = [x, y + 4.5, z]
        if (o) {
          const n = ceil(hypot(p[0] - o[0], p[2] - o[2]) / 0.9),
            Q = []
          for (let i = 0; i <= n; i++) {
            const t = i / n,
              v = [
                o[0] + (p[0] - o[0]) * t,
                o[1] + (p[1] - o[1]) * t - 1.1 * 4 * t * (1 - t) * 0.6,
                o[2] + (p[2] - o[2]) * t
              ]
            Q.push(v)
            if (i && i < n)
              G.box(
                0.09,
                0.13,
                0.09,
                v[0],
                v[1] - 0.09,
                v[2],
                [
                  [1, 0.8, 0.5],
                  [1, 0.35, 0.25],
                  [0.4, 0.75, 1],
                  [1, 0.85, 0.2]
                ][i % 4],
                2.2
              )
          }
          G.tube(Q, 0.012, 3, COL.dark)
        }
        o = p
      }
    }
    run([
      [-868.5, -766.5],
      [-868.6, -777],
      [-868.8, -787],
      [-877, -799.6],
      [-888, -804.4],
      [-899, -810],
      [-910.6, -816.8]
    ])
    run([
      [-852, -768],
      [-851.8, -779],
      [-852, -788.5],
      [-845.8, -800.5]
    ])
  }
  // ---------------------------------------------------------------- visitors
  // rides of fairmore.js: m the moving pieces, put(dt, shut) moves them, sit = who sits where
  more(o, far) {
    if (!o) return
    this.add({ x: o.x, z: o.z, ms: [o.m], far, step: o.put })
    for (const [m, x, y, z, a, k] of o.sit) this.riders.push(sitter(m, x, y, z, a, k))
  }
  people() {
    const add = (x, z, a, clip, o = {}) => {
        const y = this.h(x, z)
        this.crowd_.push({
          x,
          y: o.y ?? y,
          z,
          a,
          clip,
          ph0: abs(sin(x * 12.9 + z * 78.2)) * 0.45,
          still: true,
          terr: true,
          ...o
        })
      },
      K = { child: true },
      to = (x, z, X, Z) => atan2(-(X - x), -(Z - z)),
      grp = (x, z, n, r = 0.62, kids = 0) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + x,
            X = x + sin(a) * r,
            Z = z + cos(a) * r
          add(X, Z, to(X, Z, x, z), ['chat', 'idle2', 'hip', 'chat', 'fold'][i % 5], i < kids ? K : {})
        }
      }
    // on the benches
    this.bn.forEach(([x, z, a], i) => {
      const y = this.h(x, z),
        s = sin(a),
        q = cos(a)
      for (const u of i % 3 === 0 ? [-0.45, 0.4] : i % 3 === 1 ? [0.35] : [])
        add(x + q * u + s * 0.06, z - s * u + q * 0.06, a + PI, 'sit', { y, bench: true, child: i % 3 === 0 && u > 0 })
    })
    // queues: Tornado's stairs, Boom, the gate, stalls
    for (let i = 0; i < 9; i++) {
      const x = -879.4 + i * 0.95 + (i % 2) * 0.35,
        z = -735.6 + i * 0.3 + (i % 3) * 0.25
      if (this.W.solid?.free && !this.W.solid.free(x, z, this.h(x, z), 0.3)) continue
      add(x, z, to(x, z, -882, -738), ['wait', 'chat', 'text', 'idle2', 'pocket'][i % 5], i % 4 === 3 ? K : {})
    }
    for (let i = 0; i < 5; i++)
      add(
        GATE.x - 9.6 + (i % 2) * 0.5,
        GATE.z + 2.6 + i * 0.95,
        0,
        ['pocket', 'chat', 'wait', 'idle2', 'text'][i],
        i % 2 ? K : {}
      )
    for (const [x, z, a, , , game] of this.st) {
      const s = sin(a),
        q = cos(a)
      if (game)
        for (let i = 0; i < (abs(x) % 2 < 1 ? 3 : 2); i++) {
          const u = (i - 0.8) * 0.95,
            v = 2.15 + (i % 2) * 0.55
          add(
            x + q * u + s * v,
            z - s * u + q * v,
            a + (i - 1) * 0.25,
            ['pocket', 'chat', 'idle2'][i],
            i === 1 ? K : {}
          )
        }
      add(x + s * 0.2, z + q * 0.2, a + PI, 'idle2', { y: this.h(x, z) + 0.15 })
    }
    // watching the rides, talking, waiting for the children
    for (const [x, z, r, n, a0] of [
      [SW.x, SW.z, 8.5, 5, 0.2],
      [CUP.x, CUP.z, 7, 4, 0.9],
      [-920.2, -829.7, 6.9, 5, -0.3],
      [-974.4, -904.7, 8, 4, 0.1]
    ])
      for (let i = 0; i < n; i++) {
        const a = a0 + i * 0.27 + (i % 2) * 0.08,
          X = x + sin(a) * (r + (i % 3) * 0.3),
          Z = z + cos(a) * (r + (i % 3) * 0.3)
        if (!this.W.inside(X, Z, this.h(X, Z) + 1))
          add(X, Z, to(X, Z, x, z), ['wait', 'call', 'chat', 'fold', 'text'][i], i === 2 ? K : {})
      }
    grp(-861.5, -791.5, 4, 0.7, 2)
    grp(-894, -807.8, 3, 0.6, 1)
    grp(-863, -775.5, 3, 0.62, 1)
    grp(-857, -751.5, 4, 0.7, 2)
    grp(-864.5, -754.8, 2, 0.5, 1)
    grp(-905.5, -820.5, 3, 0.6, 2)
    grp(-829.5, -807, 3, 0.62, 1)
    grp(-932, -833, 2, 0.5, 1)
  }
  alive() {
    const L = (this.life = new Life(this)),
      at = ([x, z, a], u, v) => [x + cos(a) * u + sin(a) * v, z - sin(a) * u + cos(a) * v],
      shop = (q, n, every, m = 1) =>
        L.line(
          [
            [2.6 * m, 7],
            [0.4 * m, 5.6],
            [0.05, 2.05],
            [-1.3 * m, 2.5],
            [-3 * m, 5.5],
            [-1.2 * m, 8.6]
          ].map(([u, v]) => at(q, u, v)),
          2,
          n,
          { every, kids: 1 }
        ),
      st = this.st
    shop(st[3], 5, 11)
    shop(st[4], 4, 13, -1)
    shop(st[5], 5, 9)
    shop(st[6], 3, 14)
    // Boom, the swing carousel, X and Troika let a group in when they stand
    L.line(
      [
        [BO.x - 3.4, BO.z + 15.4],
        [BO.x - 0.4, BO.z + 14.4],
        [BO.x + 0.1, BO.z + 7.1],
        [BO.x - 2, BO.z + 7.6],
        [BO.x - 5, BO.z + 11]
      ],
      2,
      7,
      { ride: () => this.B.st === 'load', take: 5, kids: 1 }
    )
    {
      const s = sin(0.49),
        c = cos(0.49),
        q = (r, u) => [SW.x + s * r + c * u, SW.z + c * r - s * u]
      // whoever comes back joins behind the last one and does not turn on the spot into those who wait
      L.line([q(16.2, 0.1), q(8.6, 0), q(8.8, -1.2), q(10, -2.2), q(13, -2.7), q(16.6, -1.6)], 1, 6, {
        ride: () => this.sw.ck.open,
        take: 5,
        kids: 1
      })
    }
    {
      const s = sin(2),
        c = cos(2),
        q = (r, u) => [XX.x + s * r + c * u, XX.z + c * r - s * u]
      L.line([q(16.4, 0.1), q(8.3, 0), q(8.5, -1.2), q(9.7, -2.3), q(13.5, -2.9), q(16.8, -1.6)], 1, 7, {
        ride: () => this.xr.ck.open,
        take: 5
      })
    }
    {
      const s = sin(2.97),
        c = cos(2.97),
        q = (r, u) => [TRO.x + s * r + c * u, TRO.z + c * r - s * u]
      L.line([q(18.4, 0.1), q(11.4, 0), q(11.6, -1.2), q(12.8, -2.2), q(15.5, -2.8), q(18.8, -1.6)], 1, 6, {
        ride: () => this.tro.ck.open,
        take: 4,
        kids: 1
      })
    }
    // families on a stroll: to the side, along the way, child, with a balloon
    const A = [
        [-865.3, -768],
        [-865.5, -786],
        [-863.5, -795.5],
        [-867, -796.8],
        [-869, -786],
        [-868.6, -769.5]
      ],
      B = [
        [-896.5, -807],
        [-906, -813.5],
        [-912.2, -820.4],
        [-909.6, -830.5],
        [-903, -826],
        [-897, -815.5]
      ],
      C = [
        [-826, -817],
        [-814, -816.5],
        [-809, -820],
        [-808.7, -824.3],
        [-815, -826],
        [-824, -826]
      ]
    L.family(A, 5, 1, [
      [-0.42, 0, false],
      [0.36, 0.1, true, true],
      [1.0, -0.15, false]
    ])
    L.family(A, 40, 1, [
      [0, 0, false],
      [0.62, 0.2, true]
    ])
    L.family(B, 4, 1, [
      [-0.4, 0, false],
      [0.4, 0.05, true, true]
    ])
    L.family(B, 30, 1, [
      [-0.7, 0, false],
      [0, 0.25, true],
      [0.65, -0.1, false]
    ])
    L.family(C, 8, 1, [
      [-0.4, 0, false],
      [0.4, 0.05, true, true],
      [1.05, 0.3, true]
    ])
    L.family(C, 38, 1, [
      [0, 0, false],
      [0.62, -0.1, false]
    ])
    L.puffs = () => window.G?.wreck
    L.steam = []
    for (const i of [5, 6]) {
      const [x, z, a] = st[i],
        q = (u, h, v) => [x + cos(a) * u + sin(a) * v, this.h(x, z) + h, z - sin(a) * u + cos(a) * v, 0]
      L.steam.push(q(0.7, 1.3, 0.75))
      L.steam.push(q(-1.1, 3.85, -0.5))
    }
    L.sell = [-862.1, -782.6]
    this.crowd_.push(
      { x: -862.1, y: this.h(-862.1, -782.3), z: -782.25, a: 0.5, clip: 'hip', ph0: 0.1, still: true, terr: true },
      {
        x: -863.05,
        y: this.h(-863.05, -783.75),
        z: -783.75,
        a: PI + 0.59,
        clip: 'wait',
        ph0: 0.2,
        still: true,
        terr: true,
        child: true
      }
    )
    L.build()
  }
  update(dt) {
    const S = this.S,
      p = S.p,
      e = this.park.eyeAt || p,
      shut = S.snow,
      F = this.folk?.()
    this.shut.visible = this.bar.visible = !!shut && hypot(e.x - GATE.x, e.z - GATE.z) < 300
    if (F?.still && this.gl !== F.still) {
      this.gl = F.still
      F.still.push(...this.riders, ...this.crowd_)
    }
    const view = F?.cars?.view
    for (const o of this.moving) {
      const d = hypot(e.x - o.x, e.z - o.z),
        on = d < o.far,
        see = on && (d < 45 || !view || view.has(o.x, this.by + 18, o.z, 38)) /* not what is behind the player's back */
      for (const m of o.ms) m.visible = see
      if (!on || !o.step) continue
      if (d > 260 && (o.sk = !o.sk)) {
        o.dt = dt
        continue
      }
      o.step(min(0.1, dt + (o.dt || 0)), shut)
      o.dt = 0
      for (const m of o.ms) m.instanceMatrix.needsUpdate = true
    }
    this.life?.update(dt, e, shut)
    this.zoo?.update(dt, e)
    this.ride.move(dt)
    if (hypot(p.x + 880, p.z + 810) < 330)
      for (const c of this.riders) {
        follow(c)
        if (c !== this.mine && hypot(c.x - e.x, c.z - e.z) > 110) c.x = 1e6 /* too small to be seen in a moving seat */
      }
    for (const r of this.rides) {
      r.tick()
      if (r.me_ && !(r.me && r.view)) r.me_.x = 1e6
    }
    if (this.ride.me && !this.ride.view) {
      this.mine.y = -900
      this.B.bow.visible = false
    }
    const s = this.sound
    if (s?.lp) {
      const d = hypot(p.x + 880, p.z + 795)
      s.loop('parkvoices', 'crowd_square', !shut && S.hour > 10 && S.hour < 22.5 && d < 170 ? 0.4 * (1 - d / 170) : 0, {
        pos: [-878, 101, -795],
        ref: 30,
        roll: 0.8,
        rate: 1.12,
        fade: 1
      })
    }
  }
  show(d) {
    this.stat.visible = d < 1500
    this.sm.visible = d < 330
  }
}
// ---------------------------------------------------------------- riding Boom
class Drop {
  constructor(f) {
    this.f = f
    this.S = f.S
    this.park = f.park
    this.me = false
    this.view = 0
    this.look = { x: 0, y: 0 }
    this.fov = 76
    this.place()
  }
  place() {
    const f = this.f,
      B = f.B
    B.mx.makeTranslation(BO.x, f.by + 0.42 + B.y, BO.z)
    B.m.setMatrixAt(0, B.mx)
    B.bow.setMatrixAt(0, B.mx)
    B.m.instanceMatrix.needsUpdate = B.bow.instanceMatrix.needsUpdate = true
  }
  move(dt) {
    const B = this.f.B,
      shut = this.S.snow,
      TOP = 37.2,
      s = this.f.sound
    dt = min(dt, 0.06)
    if (B.st === 'load') {
      if (!shut) B.t -= dt
      B.v = 0
      if (B.t <= 0 && !shut) {
        B.st = 'up'
        this.done = false
      }
    } else if (B.st === 'up') {
      B.v += (3.6 * min(1, (TOP - B.y) / 2.5 + 0.12) - B.v) * min(1, dt * 2)
      B.y += B.v * dt
      if (B.y >= TOP - 0.03) {
        B.st = 'top'
        B.t = 2.2 + Math.random() * 1.6
        B.v = 0
      }
    } else if (B.st === 'top') {
      B.t -= dt
      if (B.t < 0) {
        B.st = 'fall'
        const p = this.S.p
        hypot(p.x - BO.x, p.z - BO.z) < 160 &&
          s?.shot?.('crowd_square', this.me ? 0.7 : 0.8, {
            pos: this.me && !this.view ? undefined : [BO.x, this.f.by + 25, BO.z],
            rate: 1.7,
            dur: 2.6,
            ref: 20
          })
      }
    } else {
      if (B.y > 12.5) B.v -= 9.5 * dt
      else {
        const w = -max(0.7, sqrt(2 * 21 * max(0, B.y - 1.4)))
        B.v = max(B.v, w)
        if (B.v > -0.7) B.v = -0.7
      }
      B.y += B.v * dt
      if (B.y <= 0) {
        B.y = 0
        B.v = 0
        B.st = 'load'
        B.t = 15
        this.done = true
      }
    }
    this.place()
    if (!s?.lp) return
    const k = this.me && !this.view
    s.loop('boom_air', 'wind_trees', k ? cl(0.12 + B.y / 90 + (abs(B.v) / 20) ** 1.5) : 0, {
      rate: 0.85 + abs(B.v) / 40,
      cut: 1200 + abs(B.v) * 380,
      fade: 0.2
    })
    s.loop(
      'boom_run',
      'tram_roll',
      B.v && hypot(this.S.p.x - BO.x, this.S.p.z - BO.z) < 160 ? 0.35 * cl(0.3 + abs(B.v) / 18) : 0,
      { pos: [BO.x, this.f.by + B.y + 2, BO.z], ref: 12, rate: 0.7 + abs(B.v) / 18, fade: 0.2 }
    )
  }
  offer() {
    const S = this.S,
      p = S.p,
      B = this.f.B
    if (this.me)
      return B.st === 'load'
        ? { t: 'park', r: this, do: 'off', s: this.done ? 'get off' : 'get off before the start' }
        : null
    const d = hypot(p.x - BO.x, p.z - BO.z - 6.4)
    if (d > 2.6 || abs(p.y - this.f.by) > 1.5) return null
    if (S.snow) return { t: 'park', r: this, do: 'shut', s: 'ask about Boom' }
    return B.st === 'load'
      ? { t: 'park', r: this, do: 'in', s: 'ride Boom' }
      : { t: 'park', r: this, do: 'wait', s: 'wait until the seats come down' }
  }
  use(n) {
    const S = this.S
    if (n.do === 'shut')
      this.f.toast(
        'Closed for the season',
        'The rides of Särkänniemi stand still in winter. Press ' + key('N') + ' to change the season.',
        7000
      )
    if (n.do === 'in') {
      S.mode = 'park'
      this.park.on = this
      this.me = true
      this.done = false
      S.cam = 0
      this.view = 0
      S.speed = S.vy = 0
      S.climb = null
      this.look = { x: 0, y: -0.14 }
      this.fresh = true
      this.f.B.t = cl(this.f.B.t, 3.5, 4.5)
      this.f.toast(
        'Boom',
        'Slowly up with a view over lake Näsijärvi, then down in free fall. ' + key('V') + ' shows it from outside.',
        6500
      )
    }
    if (n.do === 'off') this.leave()
  }
  leave() {
    const S = this.S
    this.drop()
    S.mode = 'walk'
    S.speed = S.vy = 0
    const x = BO.x - 1.5,
      z = BO.z + 7.6
    S.p.set(x, this.f.W.ground(x, z), z)
    S.yaw = PI
    S.pitch = 0
    this.f.B.t = max(this.f.B.t, 6)
  }
  drop() {
    this.park.own?.show(null)
    this.me = false
    this.view = 0
    this.S.cam = 0
    this.park.on = null
  }
  cycle() {
    this.view = this.view ? 0 : 1
    this.S.cam = this.view
    this.fresh = true
    this.look = this.view ? { x: 2.5, y: 0.12 } : { x: 0, y: -0.14 }
  }
  eye(cp, dt) {
    const S = this.S,
      l = this.look,
      B = this.f.B
    if (this.fresh) {
      this.fresh = false
      this.ly = S.yaw
      this.lp = S.pitch
    }
    const a = S.yaw - this.ly
    l.x += a - round(a / TAU) * TAU
    l.y = cl(l.y + S.pitch - this.lp, -1.35, 1.2)
    if (!this.view) l.x = cl(l.x, -1.9, 1.9)
    const y = this.f.by + 0.42 + B.y
    S.p.set(BO.x, y, BO.z - 1.55)
    if (!this.view) cp.set(BO.x, y + 1.27, BO.z - 1.66)
    else {
      const D = 11,
        c = cos(l.y)
      cp.set(BO.x + sin(l.x) * c * D, max(this.f.by + 1, y + 1 - sin(l.y) * D), BO.z + cos(l.x) * c * D)
    }
    void dt
  }
  aim(camera) {
    const S = this.S,
      l = this.look
    this.park.own?.show(
      this.view ? null : 'horns',
      (this.O_ ||= new M4()).makeTranslation(camera.position.x, camera.position.y, camera.position.z)
    )
    camera.rotation.set(l.y, l.x, 0)
    S.yaw = l.x
    S.pitch = l.y
    this.ly = S.yaw
    this.lp = S.pitch
  }
}
void exp
void T0
