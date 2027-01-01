// The world round the centre: square tiles of 256 m that come and go round the player (docs/ARCHITECTURE.md).
import * as THREE from 'three'
import { QUAL } from '../quality.js'
import { GQ, Lane, pause } from '../gpuq.js'
import { work } from './pool.js'
import { Ground, OUT, tiles, flat } from './ground.js'
import { Houses } from './houses.js'
import { Trees } from './trees.js'
import { Things } from './things.js'
import { Nets } from './nets.js'
import { People } from './people.js'
import { Cars } from './cars.js'
import { Lights } from './lights.js'
import { Names } from './names.js'
import { Tracks, Rails } from './rails.js'
import { OuterMarks } from './landmarks.js'
import { Signs } from './signs.js'
import { LampFill } from './lampfill.js'
import { Nature } from './nature.js'
import { YardFile, Yards } from './yards.js'
import { Lakes, beds } from '../lakes.js'
import { Flight, CLIMB, DESCENT } from '../flight.js'
import { moor } from '../berth.js'
export const AREA = { x0: -12096, z0: -5216, x1: 9152, z1: 8608, w: 21248, h: 13824, ti: [-40, 42], tj: [-14, 39] }
const X0 = -1856,
  Z0 = -1632,
  X1 = 1984,
  Z1 = 1440,
  EDGE = 12,
  URL_ = new URL(import.meta.env.BASE_URL + 'outer/', document.baseURI).href,
  R = QUAL.low ? 450 : 640,
  KEEP = 200
const rect = (ti, tj, x, z) => {
  const a = X0 + ti * 256,
    b = Z0 + tj * 256
  return Math.hypot(Math.max(a - x, x - a - 256, 0), Math.max(b - z, z - b - 256, 0))
} // metres from a place to a tile
const nap = (t) => new Promise((r) => setTimeout(r, t))
// repairs of the ground, the bridges and the underpasses, by square (mend.js)
let mend_ = null
const repairFile = (name) =>
  fetch(URL_ + name, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
const mends = () =>
  (mend_ ||= Promise.all([repairFile('mend.json'), repairFile('road-profiles.json')]).then(([fixes, profiles]) => {
    // A hand-authored bridge or underpass repair always takes precedence.
    for (const [k, profile] of Object.entries(profiles)) fixes[k] ??= { profile }
    return fixes
  }))
export class Outer {
  constructor(renderer, scene, camera, W, G = {}) {
    Object.assign(this, {
      r: renderer,
      scene,
      cam: camera,
      W,
      G,
      low: QUAL.low,
      AREA,
      R,
      flight: new Flight(QUAL.low),
      tiles: new Map(),
      fade: new Map(),
      fail: new Map() /* how often the file of a tile did not come */,
      lane: new Lane(1),
      pause,
      work,
      parts: [],
      ev: {},
      index: null,
      dirty: false,
      live: false,
      goal: null,
      v: new THREE.Vector2(),
      last: null,
      t: 0,
      ready_: [],
      err: [],
      stat: { shown: 0, gone: 0, slow: 0, ms: 0, show: 0 }
    })
    this.group = new THREE.Group()
    this.group.name = 'outer'
    this.group.matrixAutoUpdate = false
    scene.add(this.group)
    W.outer = this
    W.out = OUT
    W.core = (x, z) => x >= X0 && x <= X1 && z >= Z0 && z <= Z1
    W.open = (x, z) => this.open(x, z)
    this.use(new Tracks(this)) /* before the ground: setts, platforms, what stood on the rails */
    this.use((this.ground = new Ground(this)))
    this.use(new Nature(this)) /* floors, fields, reeds, boulders */
    this.use(new Rails(this))
    for (const P of [
      YardFile,
      LampFill,
      Houses /* moves what stands in its walls: after the lists, before those who build from them */,
      Trees,
      Things,
      Yards,
      Signs,
      Nets,
      People,
      Cars,
      Lights,
      Names,
      Lakes,
      OuterMarks
    ])
      this.use(new P(this))
    this.came = fetch(URL_ + 'index.json', { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error('no outer world')
        return r.json()
      })
      .then((J) => {
        this.index = J
        this.ground.born?.()
        return true
      })
      .catch((e) => {
        console.info('outer world:', e.message)
        return false
      })
  }
  use(p) {
    p.up = !!p.early
    this.parts.push(p)
    return p
  } // early: may work before the game has begun (the ground). All others join when start() has called them and `wait` is done
  on(e, f) {
    ;(this.ev[e] ||= []).push(f)
  }
  say(e, t) {
    for (const f of this.ev[e] || [])
      try {
        f(t)
      } catch (x) {
        this.bad(e, t, x)
      }
  }
  bad(p, t, e) {
    const s = `outer ${p} ${t?.k}: ${e?.stack || e}`
    if (this.err.length < 40) this.err.push(s.slice(0, 300))
    console.error(s)
  }
  // '.' nothing there, 't' a file, 'w' open water
  kind(ti, tj) {
    return this.index?.kind[tj + 14]?.[ti + 40] || '.'
  }
  tileOf(x, z) {
    return [Math.floor((x - X0) / 256), Math.floor((z - Z0) / 256)]
  }
  at(x, z) {
    const t = this.tiles.get(Math.floor((x - X0) / 256) + ',' + Math.floor((z - Z0) / 256))
    return t && t.state === 'shown' ? t : undefined
  }
  near(x, z, r) {
    const L = []
    for (const t of this.tiles.values()) if (t.state === 'shown' && rect(t.ti, t.tj, x, z) <= r) L.push(t)
    return L
  }
  built(x, z) {
    return this.W.core(x, z) || this.kind(...this.tileOf(x, z)) !== '.'
  } // is there anything, loaded or not
  ok(x, z) {
    return this.W.core(x, z) || OUT.has(x, z)
  }
  // may somebody stand here: in the centre or on a shown tile, 12 m from the end of what is there
  open(x, z) {
    return (
      (x > X0 + EDGE && x < X1 - EDGE && z > Z0 + EDGE && z < Z1 - EDGE) ||
      (this.ok(x - EDGE, z - EDGE) &&
        this.ok(x + EDGE, z - EDGE) &&
        this.ok(x - EDGE, z + EDGE) &&
        this.ok(x + EDGE, z + EDGE))
    )
  }
  far(x, z) {
    return !this.W.core(x, z) && !this.at(x, z) && this.built(x, z)
  }
  // a walker who came to the end of the world stays on this side of it and may slide along it
  hold(p, x, z) {
    if (this.open(p.x, p.z)) return
    if (this.open(p.x, z)) p.z = z
    else if (this.open(x, p.z)) p.x = x
    else {
      const d = (a, b) => Math.hypot(Math.max(X0 - a, a - X1, 0), Math.max(Z0 - b, b - Z1, 0))
      if (this.open(x, z) || d(p.x, p.z) >= d(x, z)) {
        p.x = x
        p.z = z
      }
    }
  }
  // the free camera goes wherever something is built
  fly(p) {
    const f = (this.fl ||= { x: p.x, z: p.z }),
      ok = (x, z) => (this.index ? this.built(x, z) : x > X0 + 16 && x < X1 - 14 && z > Z0 + 22 && z < Z1 - 20)
    if (!ok(p.x, p.z)) {
      if (ok(p.x, f.z)) p.z = f.z
      else if (ok(f.x, p.z)) p.x = f.x
      else if (ok(f.x, f.z)) {
        p.x = f.x
        p.z = f.z
      } else {
        p.x = Math.max(X0 + 16, Math.min(X1 - 14, p.x))
        p.z = Math.max(Z0 + 22, Math.min(Z1 - 20, p.z))
      }
    }
    f.x = p.x
    f.z = p.z
  }
  // a fast car never reaches a tile that is not there yet: its speed is held so that it needs three seconds to the edge
  brake(S) {
    const c = S.car,
      v = Math.abs(S.v)
    if (v < 3 || !this.index) return
    const s = Math.sign(S.v),
      dx = -Math.sin(c.a) * s,
      dz = -Math.cos(c.a) * s
    if (c.x > X0 + 400 && c.x < X1 - 400 && c.z > Z0 + 400 && c.z < Z1 - 400) return
    let d = 0
    for (; d < v * 3 + 40; d += 32) if (!this.ok(c.x + dx * d, c.z + dz * d)) break
    // at the end of the map it comes to a stand, before a tile that is on its way it keeps rolling
    const m = Math.max(this.built(c.x + dx * d, c.z + dz * d) ? 8 : 2.6, (d - 24) / 3)
    if (v > m) {
      S.v += (s * m - S.v) * 0.12
      this.stat.slow++
    }
  }

  // ---- one tile
  file(ti, tj) {
    return `${URL_}t/${ti}_${tj}.tile?v=${this.index.v}`
  }
  async download(t) {
    const url = this.file(t.ti, t.tj)
    t.request = new AbortController()
    try {
      const r = await fetch(url, { signal: t.request.signal })
      if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(url + ' ' + r.status)
      return await r.arrayBuffer()
    } finally {
      t.request = null
    }
  }
  async load(ti, tj, kind) {
    const k = ti + ',' + tj,
      x0 = X0 + ti * 256,
      z0 = Z0 + tj * 256,
      t = {
        k,
        ti,
        tj,
        kind,
        x0,
        z0,
        ox: x0 + 128,
        oz: z0 + 128,
        n: flat(ti, tj),
        sec: {},
        meta: {},
        life: {},
        state: 'load',
        walls: [],
        decks: [],
        off: [],
        has: new Set(),
        height: (x, z) => this.ground.height(t, x, z),
        ground: (x, z, y) => this.ground.top(t, x, z, y)
      }
    this.tiles.set(k, t)
    const t0 = performance.now()
    try {
      // Don't tie up a modelling worker waiting for the network. The browser
      // can fetch several small tiles even when there is just one worker.
      let d
      if (kind === 't') {
        const [bytes, bed, fix] = await Promise.all([this.download(t), beds(), mends()])
        if (t.dead) return
        d = await work('tile.open', bytes, ti, tj, bed[k] || null, fix[k] || null, { move: [bytes] })
        if (bed.boats?.[k] && d.life.props?.boat) d.life.props.boat = moor(d.life.props.boat, bed.boats[k])
      } else d = await work('tile.lake', this.index.level[k] ?? 77.15)
      // Fetch and decode during takeoff, but leave the current district its
      // GPU slots until clouds cover it.
      if (this.flight.phase === 'climb') await this.flight.lift
      if (t.dead) return
      Object.assign(t, d)
      this.fail.delete(k)
      await pause()
      if (t.dead) return
    } catch (e) {
      if (t.dead) return
      this.bad('file', t, e)
      t.state = 'none'
      // a hole in the city is not for ever: `plan` asks again after 4 s, 8 s ... a minute
      const n = (this.fail.get(k) || 0) + 1
      this.fail.set(k, n)
      t.again = performance.now() + Math.min(60e3, 2000 * 2 ** n)
      return
    }
    for (const p of this.parts)
      if (p.up) {
        await this.add(p, t)
        if (t.dead) return this.scrap(t)
      }
    t.ms = performance.now() - t0
    t.state = 'ready'
    this.ready_.push(t)
  }
  async add(p, t) {
    t.has.add(p.name)
    try {
      await p.add?.(t)
    } catch (e) {
      this.bad(p.name + '.add', t, e)
    }
    await pause()
  }
  // walls and decks that the parts have put into t.walls and t.decks since the last time become solid
  reg(t) {
    if (t.walls.length || t.decks.length) {
      t.off.push(this.W.patchIn(t.walls, t.decks))
      t.walls = []
      t.decks = []
    }
  }
  show(t) {
    const t0 = performance.now()
    tiles[t.n] = t
    t.state = 'shown'
    this.sink(t)
    this.reg(t)
    for (const p of this.parts)
      if (t.has.has(p.name))
        try {
          p.show?.(t)
        } catch (e) {
          this.bad(p.name + '.show', t, e)
        }
    this.fade.set(t.k, 0)
    this.dirty = true
    this.stat.shown++
    const d = performance.now() - t0
    this.stat.ms += d
    this.stat.show = Math.max(this.stat.show, d)
    this.say('show', t)
  }
  // in the first seconds, until far3d.js is up, a coarse ground (75 m) lies round the centre; it goes down under a tile that stands
  sink(t) {
    const m = this.W.oldFar?.[0],
      f = this.W.meta?.far
    if (!m || !m.visible || !f) return
    const [n, s] = f,
      a = m.geometry.attributes.position,
      i0 = Math.max(0, Math.ceil((t.x0 - s + 12000) / s)),
      i1 = Math.min(n - 1, Math.floor((t.x0 + 256 + s + 12000) / s)),
      S = (this.sunk ||= new Set())
    if (a.count !== n * n || i1 < i0) return
    for (
      let j = Math.max(0, Math.ceil((t.z0 - s + 12000) / s));
      j <= Math.min(n - 1, Math.floor((t.z0 + 256 + s + 12000) / s));
      j++
    ) {
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i
        if (!S.has(k)) {
          S.add(k)
          a.array[k * 3 + 1] -= 80
        }
      }
      a.addUpdateRange((j * n + i0) * 3, (i1 - i0 + 1) * 3)
    }
    a.needsUpdate = true
  }
  // everything out again; also for a tile that was never shown (then only `add` has run)
  scrap(t) {
    const was = t.state === 'shown'
    if (was) this.say('hide', t)
    for (const p of [...this.parts].reverse())
      if (t.has.has(p.name))
        try {
          p.hide?.(t)
        } catch (e) {
          this.bad(p.name + '.hide', t, e)
        }
    for (const f of t.off) f()
    t.off = []
    if (tiles[t.n] === t) tiles[t.n] = null
    if (this.tiles.get(t.k) === t) this.tiles.delete(t.k)
    if (!this.tiles.has(t.k)) this.fade.delete(t.k) // a new one may have taken its place already
    this.dirty = true
    t.state = 'gone'
    if (was) this.stat.gone++
  }
  drop(t, now) {
    if (t.dead) return
    if (t.state === 'load') {
      t.dead = true
      t.request?.abort()
      this.tiles.delete(t.k)
      return
    }
    if (t.state === 'none') {
      this.tiles.delete(t.k)
      return
    }
    if (t.state === 'ready') {
      t.dead = true
      this.ready_ = this.ready_.filter((q) => q !== t)
      return this.scrap(t)
    }
    if (now) {
      t.dead = true
      return this.scrap(t)
    }
    t.going = true
  } // the far picture comes back first
  // ---- which tiles
  plan(p) {
    const g = this.goal || p,
      v = this.goal ? { x: 0, y: 0 } : this.v,
      l = Math.min(1, 300 / (Math.hypot(v.x, v.y) * 4 + 1e-6)),
      fx = g.x + v.x * 4 * l,
      fz = g.z + v.y * 4 * l,
      r = this.R,
      want = []
    // Keep the departure visible through takeoff and until the landing
    // tile has decoded, so a failed request can return to intact ground.
    const [a, b] = this.tileOf(g.x, g.z)
    let budget = Infinity
    if (this.flight.phase === 'climb') budget = 0
    else if (this.flight.phase === 'cruise') {
      const waiting = this.goal && !this.W.core(g.x, g.z) && !this.tiles.get(a + ',' + b)?.g
      budget = waiting ? 0 : 3
    }
    for (const t of [...this.tiles.values()]) {
      const d = rect(t.ti, t.tj, g.x, g.z)
      if (d > r + KEEP || (t.state === 'none' && t.again < performance.now())) {
        if (t.state === 'load' || budget-- > 0) this.drop(t, this.goal || d > 1200)
      } else if (t.going) t.going = false
    }
    if (g.x > X0 + r + 330 && g.x < X1 - r - 330 && g.z > Z0 + r + 330 && g.z < Z1 - r - 330) return // deep in the centre
    const n = Math.ceil((r + 300) / 256) + 1
    let busy = 0
    for (const t of this.tiles.values()) if (t.state === 'load') busy++
    for (let j = b - n; j <= b + n; j++)
      for (let i = a - n; i <= a + n; i++) {
        const q = this.kind(i, j)
        if (q === '.' || this.tiles.has(i + ',' + j)) continue
        const d = rect(i, j, g.x, g.z),
          e = rect(i, j, fx, fz)
        if (Math.min(d, e) < r && d < r + KEEP - 30) {
          // Fetch the same 3 by 3 neighbourhood that settled() waits for first.
          const arrival = this.goal && Math.abs(i - a) <= 1 && Math.abs(j - b) <= 1
          want.push([arrival ? d - r : Math.min(d, e + 40), i, j, q])
        }
      }
    want.sort((p, q) => p[0] - q[0])
    this.left = want.length + busy
    const max = this.goal ? (this.away ? 9 : 5) : this.low ? 2 : 3
    for (const [, i, j, q] of want) {
      if (busy >= max) break
      busy++
      this.load(i, j, q).catch((e) => this.bad('load', { k: i + ',' + j }, e))
    }
  }
  // parts that joined later catch up with the tiles that stand already, the nearest first
  async late() {
    if (this.lateOn) return
    this.lateOn = true
    try {
      for (;;) {
        const L = [...this.tiles.values()].filter(
          (t) => t.state === 'shown' && !t.going && this.parts.some((p) => p.up && !t.has.has(p.name))
        )
        if (!L.length) break
        const q = this.last || { x: 0, z: 0 }
        L.sort((a, b) => rect(a.ti, a.tj, q.x, q.z) - rect(b.ti, b.tj, q.x, q.z))
        const t = L[0]
        for (const p of this.parts)
          if (p.up && !t.has.has(p.name)) {
            await this.add(p, t)
            if (t.state !== 'shown') break
            this.reg(t)
            try {
              p.show?.(t)
            } catch (e) {
              this.bad(p.name + '.show', t, e)
            }
          }
      }
    } finally {
      this.lateOn = false
    }
  }
  // the game is up: G holds everything of main.js
  start(G) {
    Object.assign(this.G, G)
    this.live = true
    for (const p of this.parts)
      if (!p.up)
        Promise.resolve()
          .then(() => p.wait?.())
          .then(() => {
            p.up = true
            return this.late()
          })
          .catch((e) => this.bad(p.name + '.wait', null, e))
  }
  // one dummy of every material that the outer world uses is drawn before the game begins: nothing is translated while driving
  pool() {
    const s = new THREE.Group()
    s.matrixAutoUpdate = false
    this.dummies = s
    for (const p of this.parts)
      try {
        p.pool?.(s)
      } catch (e) {
        this.bad(p.name + '.pool', null, e)
      }
    s.traverse((o) => {
      o.frustumCulled = false
    })
    this.scene.add(s)
  }
  // once a frame. p: the player, dt: seconds
  update(p, dt) {
    this.t += dt
    const L = this.last
    if (L) {
      const dx = p.x - L.x,
        dz = p.z - L.z
      if (Math.hypot(dx, dz) > 60) this.v.set(0, 0)
      else if (dt > 0) {
        const k = Math.min(1, dt * 3)
        this.v.x += (dx / dt - this.v.x) * k
        this.v.y += (dz / dt - this.v.y) * k
      }
      L.x = p.x
      L.z = p.z
    } else this.last = { x: p.x, z: p.z }
    if (this.live && this.dummies && ++this.seen > 3) {
      this.dummies.removeFromParent()
      this.dummies = null
    }
    this.seen ||= 1
    if (!this.index || !(p.x > -1e6)) return
    if ((this.tick_ = (this.tick_ || 0) - dt) <= 0 || (this.goal && !this.busyGoal)) {
      this.tick_ = 0.2
      this.plan(p)
      if (this.live && !this.lateOn) this.late()
    }
    // The lake traffic crosses the edge of the city. Keep it moving and
    // boardable from the centre even while all outer tiles are unloaded.
    if (!this.tiles.size && !this.dirty) {
      this.G.S?.lakes?.update(p, this.v, dt)
      return
    }
    const t = this.ready_.shift()
    if (t && !t.dead) this.show(t)
    for (const [k, f] of this.fade) {
      const q = this.tiles.get(k)
      if (!q) continue
      if (q.going) {
        if (f <= 0) {
          q.dead = true
          this.scrap(q)
        } else {
          this.fade.set(k, Math.max(0, f - dt * 2))
          this.dirty = true
        }
      } else if (f < 1) {
        this.fade.set(k, Math.min(1, f + dt * 2))
        this.dirty = true
      }
    }
    const c = this.cam.position,
      w = Math.floor((c.x - X0) / 256) * 512 + Math.floor((c.z - Z0) / 256)
    if ((this.dirty || w !== this.win) && this.G.far?.near) {
      this.win = w
      this.dirty = false
      this.G.far.near(this.fade, c.x, c.z)
    }
    for (const q of this.parts)
      if (q.update && q.up)
        try {
          q.update(p, this.v, dt)
        } catch (e) {
          this.bad(q.name + '.update', null, e)
        }
  }
  // ---- a jump: the nine tiles round the goal, at most `ms` long. true: one can stand there
  settled(x, z, { all = false, visible = false } = {}) {
    const [a, b] = this.tileOf(x, z)
    for (let j = b - 1; j <= b + 1; j++)
      for (let i = a - 1; i <= a + 1; i++)
        if (this.kind(i, j) !== '.') {
          const t = this.tiles.get(i + ',' + j)
          if (!t || (t.state !== 'shown' && t.state !== 'none')) return false
          if (t.state === 'none') continue
          if (all && this.parts.some((p) => !t.has.has(p.name))) return false
          if (visible && (this.fade.get(t.k) < 1 || (t.houses?.mesh && !t.houses.on))) return false
        }
    return true
  }
  // A decoded tile can still be fading in. The distant land and buildings
  // are separate worker results, centred on the camera rather than the player.
  visibleAt(x, z) {
    if (!this.settled(x, z, { visible: true }) || this.G.facades?.idle === false || this.G.trees3d?.idle === false)
      return false
    const far = this.G.far
    if (!far?.o || far.state !== 'ready') return true
    const c = this.cam.position
    return ['land', 'houses'].every((name) => {
      const mesh = far.kind[name]
      return mesh && Math.hypot(mesh.x - c.x, mesh.z - c.z) <= 240
    })
  }
  // how much of the nine squares round a place stands, 0..1
  share(x, z) {
    const [a, b] = this.tileOf(x, z)
    let n = 0
    for (let k = 0; k < 9; k++) {
      const i = a - 1 + (k % 3),
        j = b - 1 + ((k / 3) | 0),
        t = this.tiles.get(i + ',' + j)
      n += this.kind(i, j) === '.' || t?.state === 'shown' || t?.state === 'none' ? 1 : t ? 0.3 : 0
    }
    return n / 9
  }
  async reach(x, z, ms = 9000, all = false) {
    if (!(await this.came)) return this.W.core(x, z)
    const near = !(x > X0 + 300 && x < X1 - 300 && z > Z0 + 300 && z < Z1 - 300)
    if (!near) return true
    const id = (this.gid = (this.gid || 0) + 1),
      g = { x, z }
    // two journeys at a time: the first must not remember the haste of the second as the usual pace, or every picture stays slow
    if (!this.pace) {
      this.pace = [GQ.ms, GQ.bytes, GQ.slice]
      ;[GQ.ms, GQ.bytes, GQ.slice] = this.away ? [5, this.low ? 1.8e6 : 4e6, 4] : [14, 12e6, 14]
    }
    this.goal = g
    const t0 = performance.now()
    let n = t0
    try {
      // on a slow line longer, until at least the square of the place is there
      while (
        performance.now() - t0 < (this.W.core(x, z) || this.at(x, z) ? ms : ms * 3) &&
        !this.settled(x, z, { all }) &&
        id === this.gid
      ) {
        if (!GQ.on) {
          const q = performance.now()
          this.update(g, Math.min(0.05, (q - n) / 1000))
          n = q
        }
        if (this.away) this.flight.part(this.share(x, z))
        await nap(12)
      }
    } finally {
      if (id === this.gid) {
        ;[GQ.ms, GQ.bytes, GQ.slice] = this.pace
        this.pace = this.goal = null
        if (this.last) {
          this.last.x = x
          this.last.z = z
        }
        this.v.set(0, 0)
      }
    }
    return id === this.gid && (this.W.core(x, z) || !!this.at(x, z))
  }
  // somebody goes somewhere else before the place is there
  stay() {
    if (!this.away && this.flight.phase !== 'descent') return
    this.away = 0
    this.trip++
    this.gid = (this.gid || 0) + 1
    if (this.pace) [GQ.ms, GQ.bytes, GQ.slice] = this.pace
    this.pace = this.goal = null
    this.flight.end(false)
    this.swoop.stop()
  }
  // for travel (transport): loads the place; fulfilled when the tile under x, z and its neighbours stand. The caller darkens the picture and moves the player
  jump(x, z) {
    return this.reach(x, z)
  }
  // to a far place: a flight over the city while it loads, then stand there. then: what is to happen there
  async go(x, z, then, name) {
    this.stay()
    const f = this.flight,
      w = this.swoop,
      S = this.G.S,
      id = (this.away = this.trip = (this.trip || 0) + 1)
    let ok = false
    try {
      f.start(S.p, { x, z }, name)
      w.up(S.p.x, S.p.z, S.yaw, CLIMB)
      // Point the streaming camera at the new skyline under full cover.
      const [loaded] = await Promise.all([
        this.reach(x, z),
        f.lift.then(() => {
          if (id === this.trip) w.down(x, z, f.yaw, DESCENT, true)
        })
      ])
      if (id !== this.trip) return false
      if (!loaded) {
        this.G.toast?.('Not there yet', 'This part of the city could not be loaded.', 3000)
        return false
      }
      this.away = 0 // tp() is our own arrival, not a cancellation.
      then?.()
      if (id !== this.trip) return false
      this.away = id
      w.down(x, z, S.yaw, DESCENT, true)
      f.part(1)
      await f.near(() => this.visibleAt(x, z))
      ok = id === this.trip
      return ok
    } finally {
      if (id === this.trip) {
        this.away = 0
        f.end(ok)
        ok ? w.go() : w.stop()
      }
    }
  }
}
