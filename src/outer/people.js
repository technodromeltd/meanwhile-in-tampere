// People of the outer tiles. Walkers, riders, dogs and children come from people3d.js as in the centre, here only their number is set: many between blocks of flats,
// few among detached houses, hardly anybody in the woods. Those who stay in one place (stops, benches, a chat by the path, playgrounds, beaches in summer) are made tile by tile.
import { Yardfolk } from '../life.js'
import { QUAL } from '../quality.js'
const LOW = QUAL.low,
  TAU = Math.PI * 2,
  abs = Math.abs,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// bathing beaches from the open map: middle, turn of the long side, half length, half width
const BEACH = [
  [-7879.1, -983.9, 2.55, 60, 20],
  [-8068.2, -1144.4, -0.25, 60, 17.5],
  [-8496.8, 1217.3, -1.13, 22.6, 13.4],
  [-8635, 1205.2, 1.79, 18.8, 5.6],
  [-11827.9, 1749.8, -3.13, 60, 20],
  [-7886.6, 3033.7, 1.81, 29.8, 20],
  [-11243.6, 5485.5, -0.26, 15.5, 9.8],
  [-6191.4, -1790, 2.16, 42.7, 20],
  [-5470, -3593.7, 0.98, 19.9, 9.8],
  [-3924.9, -3858.3, 2.04, 60, 20],
  [-4842.2, -4383.1, 1.66, 25.2, 13.8],
  [-4198.7, -4720.2, -1.69, 42.6, 20],
  [-5519.2, -1424.4, -2.54, 17.1, 14.3],
  [-6524, -1513.3, 2.88, 60, 20],
  [-6242.5, 350.3, 1.51, 24.9, 7.5],
  [-6368.4, 388, -1.58, 40.4, 9],
  [-6460.8, 362.8, -1.96, 47, 13.6],
  [-3616, 1528.2, 1.39, 7, 7.7],
  [-3655.2, 1499.9, 0.68, 14.7, 7.8],
  [-5917, 3276, -0.54, 27.8, 13.2],
  [-6057.8, 3742.2, -1.05, 13.6, 6.5],
  [-5904.8, 4282.9, 0.76, 16.6, 12.1],
  [-5659.8, 3031.5, 0.16, 13.8, 13.4],
  [-4363.2, 2694.5, -1.59, 27, 11.9],
  [-5765.6, 3987.8, 0.28, 38.2, 12.4],
  [-3058.8, -4142.3, -2.65, 60, 20],
  [-2891.1, -183.7, 0.59, 34.8, 7],
  [-1895.7, -624, 0.78, 11.6, 6.7],
  [-2916.6, -221.3, -2.59, 29.6, 6],
  [-887.4, 2867.6, 2.49, 51.3, 20],
  [-1278.6, 2818, 1.61, 35.5, 20],
  [-2108.8, 2566.8, 1.49, 60, 19.4],
  [-856.2, 5557, 1.33, 36.5, 18.8],
  [-979.3, 5917.6, 2.99, 30.8, 14.3],
  [-193.7, 8324.5, 2.59, 33.5, 20],
  [8.4, 8126.9, 1.37, 7.7, 6.7],
  [2134.9, -1770.7, 1.77, 60, 20],
  [1275.9, -1902, -1.15, 43.3, 20],
  [1250.4, -1812.8, -0.29, 51.8, 17.5]
]
const rng = (s) => () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646
export class People {
  name = 'people'
  constructor(O) {
    this.O = O
    this.q = []
    this.run = []
    this.again = new Set()
    this.time = 0
    O.folk = this
  }
  async wait() {
    const { people, crowd } = this.O.G
    this.P = people
    this.F = crowd.folk
    this.at = { x: 1e9, z: 0 }
    people.many = (p) => {
      if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > 50) this.crowd(p)
      return people.share ?? 1
    }
    while (!this.F.still || !this.F.on || !this.O.nets?.on) await new Promise((r) => setTimeout(r, 300))
  }
  async add(t) {
    const h = t.sec.HOUS,
      L = t.life
    t.pop =
      clamp((h ? await this.O.work('people.floors', h) : 0) / 130000, 0.012, 0.55) +
      ((L.stops?.length || 0) > 2 ? 0.03 : 0)
  }
  show(t) {
    t.still = []
    this.q.push({ t, g: this.make(t) })
    for (const o of this.near(t)) if (o.still) this.again.add(o)
  }
  near(t) {
    const l = []
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const o = this.O.tiles.get(t.ti + i + ',' + (t.tj + j))
        if (o) l.push(o)
      }
    return l
  }
  // Streets and bridges of the next tiles come after the people of this one: everybody is looked at again when a neighbour arrives. Paths over water without a bridge are closed.
  look(t) {
    const { F } = this,
      W = this.O.W,
      no = new Set()
    for (const c of t.still) {
      if (c.bench || c.hop || c.run) continue
      if (!c.grp && F.roadsAt(c.x, c.z, -0.8).some(Boolean)) {
        no.add(c)
        continue
      }
      if (!c.in && W.inside(c.x, c.z, c.y + 0.5)) {
        no.add(c) // his house came after him
        continue
      }
      if (!c.dy) c.y = W.ground(c.x, c.z, c.y + 0.6)
    }
    if (no.size) {
      t.still = t.still.filter((c) => !no.has(c))
      const S = F.still
      let n = 0
      for (const c of S)
        if (no.has(c)) c.dup = true
        else S[n++] = c
      S.length = n
      F.act = F.act.filter((c) => !no.has(c))
    }
    if (
      t.dry ||
      Math.max(abs(t.x0 + 128 - this.at.x), abs(t.z0 + 128 - this.at.z)) > 384 ||
      this.near(t).some((o) => o.state === 'load' || o.state === 'ready')
    )
      return
    t.dry = true
    const by = new Map(),
      shut = []
    for (const e of t.nets.w) {
      let wet = by.get(e.q)
      if (wet === undefined) {
        let run = 0,
          deck = false
        wet = false
        for (let i = 1; i < e.p.length && !wet; i++) {
          const [a, b] = e.p[i - 1],
            dx = e.p[i][0] - a,
            dz = e.p[i][1] - b,
            n = Math.max(1, Math.round(Math.hypot(dx, dz) / 3))
          for (let k = 0; k < n; k++) {
            const x = a + (dx * (k + 0.5)) / n,
              z = b + (dz * (k + 0.5)) / n
            const y = W.ground(x, z, 1e4)
            if (y - W.height(x, z) > 0.5) deck = true
            if (y < W.water(x, z) - 0.05) {
              if (++run > 1) {
                wet = true
                break
              }
            } else run = 0
          }
        }
        by.set(e.q, wet)
        if (deck && e.q.w !== 3.4)
          e.q.w = Math.min(e.q.w || 2, 1.5) /* in the middle of a bridge, or they step off its edge */
      }
      if (wet) shut.push(e)
    }
    if (shut.length) this.O.nets.shut(shut)
  }
  hide(t) {
    this.again.delete(t)
    this.q = this.q.filter((j) => j.t !== t)
    this.run = this.run.filter((y) => y.t !== t)
    const L = t.still
    t.still = null
    if (!L?.length) return
    const S = this.F.still
    let n = 0
    for (const c of S)
      if (c.ot === t.k) c.dup = true
      else S[n++] = c
    S.length = n
    this.F.act = this.F.act.filter((c) => c.ot !== t.k)
  }
  // one after the other, a little in every picture
  *make(t) {
    const O = this.O,
      W = O.W,
      F = this.F,
      L = t.life,
      r = rng(1 + (((t.ti + 60) * 7919 + (t.tj + 30) * 104729) % 2147483000)),
      N = this.P.net,
      o = {},
      S = W.solid
    const ok = (x, z, y, pad = 0) =>
      !W.inside(x, z, y + 0.5) &&
      y > W.water(x, z) + 0.3 &&
      y - W.height(x, z) < 1.2 &&
      !F.roadsAt(x, z, pad).some(Boolean) &&
      (!S?.free || S.free(x, z, y, 0.24))
    const add = (x, z, a, clip, q = {}) => {
      if (!O.at(x, z) || O.at(x, z).state !== 'shown') return
      if (clip === 'talk') clip = r() < 0.7 ? 'chat' : 'idle2'
      if (/^(idle|idle2|wait)$/.test(clip) && r() < 0.55)
        clip = ['pocket', 'fold', 'hip', 'pocket', 'wait'][(r() * 5) | 0]
      const y = W.ground(x, z, q.bench ? 1e4 : undefined)
      if (q.bench ? W.inside(x, z, y + 0.5) || y < W.water(x, z) + 0.3 : !ok(x, z, y, q.pad)) return
      const c = { x, z, y: y + (q.dy || 0), a, clip, ph0: r(), still: true, ot: t.k, ...q }
      t.still.push(c)
      F.still.push(c)
      return c
    }
    const loc = ([x, z, a], u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v],
      talk = (x, z, n, q) => {
        const a0 = r() * TAU,
          d = n > 2 ? 0.62 : 0.5,
          l = []
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * TAU,
            c = add(
              x + Math.sin(a) * d,
              z + Math.cos(a) * d,
              a + (r() - 0.5) * 0.3,
              r() < 0.55 ? 'chat' : r() < 0.6 ? 'wait' : 'idle2',
              q
            )
          if (c) l.push(c)
        }
        if (l.length > 1) for (const c of l) c.mate = l.filter((q) => q !== c)
        else if (l[0]) l[0].clip = 'text'
      }
    {
      const shut = [],
        by = new Map()
      let m = 0
      for (const e of t.nets?.w || []) {
        let on = by.get(e.q)
        if (on === undefined) {
          on = false
          let run = 0
          for (let i = 1; i < e.p.length && !on; i++) {
            const [a, b] = e.p[i - 1],
              dx = e.p[i][0] - a,
              dz = e.p[i][1] - b,
              n = Math.max(1, Math.round(Math.hypot(dx, dz) / 2))
            for (let k = 0; k < n; k++) {
              const x = a + (dx * (k + 0.5)) / n,
                z = b + (dz * (k + 0.5)) / n
              if (W.inside(x, z, W.ground(x, z) + 1)) {
                if (++run > 1) {
                  on = true
                  break
                }
              } else run = 0
            }
          }
          by.set(e.q, on)
          if (++m % 12 === 0) yield
        }
        if (on) shut.push(e)
      }
      if (shut.length) this.O.nets.shut(shut)
    }
    const pop = t.pop || 0.012,
      any = () => ['wait', 'idle2', 'text', 'wait', 'wait', 'call'][(r() * 6) | 0]
    for (const s of L.stops || []) {
      const k = Math.floor(r() * r() * (1.5 + pop * 11) + pop * 1.5)
      let u = -2.6 + r()
      for (let i = 0; i < k; i++) {
        let v = 0.35 + r() * 1.1,
          [x, z] = loc(s, u, v)
        for (let n = 0; n < 6 && F.roadsAt(x, z, -0.1).some(Boolean); n++) {
          v -= 0.45
          ;[x, z] = loc(s, u, v)
        }
        add(x, z, s[2] + Math.PI + (r() - 0.5) * 1.1, any(), { grp: s, pad: -0.1 })
        u += 0.75 + r() * 1.1
      }
      yield
    }
    for (const b of [...(L.props?.bench || []), ...(L.yards?.bench || [])]) {
      if (r() > 0.05 + pop * 0.6) continue
      const two = r() < 0.4
      for (const k of two ? [-0.42, 0.42] : [(r() - 0.5) * 0.7]) {
        const [x, z] = loc(b, k, 0.02)
        add(x, z, b[2] + Math.PI, 'sit', { dy: 0.02, bench: true })
      }
      yield
    }
    if (L.yards) {
      const y = new Yardfolk(W, L.yards, {
        still: {
          push: (c) => {
            if (F.roadsAt(c.x, c.z, -0.4).some(Boolean) || c.ph0 > 0.35 + pop * 2.5) return
            c.ot = t.k
            t.still.push(c)
            F.still.push(c)
          }
        }
      })
      y.t = t
      y.run = y.run.filter((c) => t.still.includes(c))
      if (y.run.length) this.run.push(y)
      yield
    }
    const E = (t.nets?.w || []).filter((e) => e.L > 8 && (e.q.w || 2) >= 1.6)
    for (let i = 0, n = E.length ? Math.round(pop * (LOW ? 22 : 50) * Math.min(1, E.length / 12)) : 0; i < n; i++) {
      const e = E[(r() * E.length) | 0]
      N.at(e, r() * e.L, o)
      const d = Math.min(2.4, (e.q.w || 2) * 0.5) + 0.3,
        X = o.x - o.dz * d,
        Z = o.z + o.dx * d
      if (r() < 0.45) talk(X, Z, r() < 0.8 ? 2 : 3, { day: 1 })
      else add(X, Z, Math.atan2(-o.dz, o.dx) + (r() - 0.5), r() < 0.55 ? 'text' : r() < 0.4 ? 'call' : 'wait')
      yield
    }
    for (const [x, z, a, hl, hw] of BEACH) {
      if (abs(x - t.x0 - 128) > 128 + hl || abs(z - t.z0 - 128) > 128 + hl) continue
      const s = Math.sin(a),
        c = Math.cos(a),
        n = Math.round(clamp(hl * hw * 0.03, 5, LOW ? 9 : 26))
      for (let i = 0; i < n; i++) {
        const u = (r() * 2 - 1) * hl * 0.9,
          v = (r() * 2 - 1) * hw * 0.9,
          X = x + s * u + c * v,
          Z = z + c * u - s * v
        if (O.at(X, Z) !== t || abs(W.ground(X, Z) - W.ground(x, z)) > 2.5) continue
        const q = { terr: true }
        if (r() < 0.3) add(X, Z, r() * TAU, r() < 0.6 ? 'idle2' : 'chat', { ...q, child: 1 })
        else if (r() < 0.5) talk(X, Z, r() < 0.6 ? 2 : 3, q)
        else add(X, Z, r() * TAU, any(), q)
        yield
      }
    }
  }
  update(p, v, dt) {
    const F = this.F
    if (!F?.on || !this.O.nets?.on) return
    this.time += dt
    if (this.q.length) {
      const t0 = performance.now()
      do {
        const j = this.q[0]
        let e
        try {
          e = j.g.next().done
        } catch (x) {
          this.O.bad('people.make', j.t, x)
          e = true
        }
        if (e) this.q.shift()
      } while (this.q.length && performance.now() - t0 < 0.25)
    }
    if (!this.q.length && this.again.size) {
      const t = this.again.values().next().value
      this.again.delete(t)
      if (t.still && t.nets)
        try {
          this.look(t)
        } catch (x) {
          this.O.bad('people.look', t, x)
        }
    }
    for (const y of this.run) y.update(dt, F, this.time)
  }
  // how full the paths round the player are; asked twice a second by flow.js, in the centre too
  crowd(p) {
    if (this.P) {
      this.at.x = p.x
      this.at.z = p.z
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++) {
          const t = this.O.at(p.x + i * 256, p.z + j * 256)
          if (t && !t.dry && t.still && t.nets) this.again.add(t)
        }
      let s = 0,
        n = 0,
        out = 0
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++) {
          const x = p.x + i * 120,
            z = p.z + j * 120,
            w = i || j ? 1 : 3
          n += w
          if (this.O.W.core(x, z)) s += w
          else {
            out += w
            s += w * (this.O.at(x, z)?.pop ?? 0.012)
          }
        }
      this.P.share = out ? Math.min(1, (s + out * 0.012) / n + ((s / n) * out * 0.7) / n) : 1
      const f = out / n
      this.P.kidp = 0.06 + 0.1 * f
      this.P.dogs = 1 + f * (s / n < 0.2 ? 5 : 2)
    }
  }
}
