// Night light of the outer tiles: the lamps of the furniture (t.life.props: lamp_street, lamp_park, ...) are baked into the lower half of tLamp, as lamps() in world.worker.js does it for the centre, and go to LAMPS.grid (streaks on water and wet streets) and LAMPS.mean (exposure).
// The street half of tLamp is made by ground.js. Written by b1; owner b3 may replace it
import { LAMPS, TOWN } from '../lamps.js'
import { U } from '../shared.js'
import { SOD, streetOf } from './lampfill.js'
const X0 = -1856,
  Z0 = -1632,
  REACH = 62,
  key = (l) => Math.floor(l[0] / 64) * 4096 + Math.floor(l[1] / 64),
  h1 = (n) => {
    const s = Math.sin(n * 12.9898) * 43758.5453
    return s - Math.floor(s)
  }
export class Lights {
  name = 'lights'
  constructor(O) {
    this.O = O
    O.lights = this
    this.again = new Set()
    this.mean = new Map()
  }
  async wait() {
    const m = LAMPS.mean
    if (m)
      LAMPS.mean = (x, z) => {
        const i = Math.floor((x - X0) / 256),
          j = Math.floor((z - Z0) / 256)
        if (i >= 0 && i < 15 && j >= 0 && j < 12) return m(x, z)
        const q = this.mean.get(i + ',' + j)
        return q ? q[Math.min(7, ((z - Z0 - j * 256) / 32) | 0) * 8 + Math.min(7, ((x - X0 - i * 256) / 32) | 0)] : 0
      }
  }
  pool() {}
  // [x, z, height, colour, strength at the ground, reach]
  lamps(t) {
    const L = [],
      K = TOWN.KIND
    for (const k in K)
      for (const [x, z, a] of t.life?.props?.[k] || []) {
        const [H, r, s, c, f] = K[k],
          sod =
            f &&
            (SOD.on
              ? SOD.names.has(streetOf(t, x, z))
              : h1(Math.floor(x / 230) * 7.3 + Math.floor(z / 230) * 3.1 + 5) > 0.5)
        L.push([x + Math.sin(a) * f, z + Math.cos(a) * f, H, sod ? TOWN.SOD : c, s, H * r, f ? a : undefined])
      }
    for (const [x, z, c, s, r] of t.doors_ || []) L.push([x, z, 3, c ? [1, 0.95, 0.84] : [1, 0.74, 0.44], s, r]) // lamps at house doors, glass fronts of shops
    return L
  }
  // all lamps that shine into a square, those of the neighbours and of the centre too
  near(ti, tj, core) {
    const x0 = X0 + ti * 256 - REACH,
      z0 = Z0 + tj * 256 - REACH,
      x1 = x0 + 256 + 2 * REACH,
      z1 = z0 + 256 + 2 * REACH,
      R = [],
      ok = (l) => l[0] > x0 && l[0] < x1 && l[1] > z0 && l[1] < z1
    for (let b = -1; b < 2; b++)
      for (let a = -1; a < 2; a++) {
        const q = this.O.tiles.get(ti + a + ',' + (tj + b))
        if (q && !q.dead && q.lamps_) for (const l of q.lamps_) if (ok(l)) R.push(l)
      }
    if (!core && ti > -3 && ti < 17 && tj > -3 && tj < 14)
      for (const l of LAMPS.list) if (ok(l)) R.push([l[0], l[1], l[2], l[3], l[4] / (l[2] * l[2]), l[2] * 0.95])
    return R
  }
  async bake(ti, tj) {
    const { O } = this,
      G = O.ground,
      t = O.tiles.get(ti + ',' + tj),
      core = !t && ti >= 0 && ti < 15 && tj >= 0 && tj < 12,
      D = O.W.lampD
    if ((!t && !core) || (core && (!D || G.coreDone.has(ti + ',' + tj)))) return
    const L = this.near(ti, tj, core)
    if (!L.length && (core || !t.lamp)) return
    let base = null
    if (core) {
      base = new Uint8Array(65536)
      for (let q = 0; q < 128; q++) {
        const o = ((1536 + tj * 128 + q) * 1920 + ti * 128) * 4
        base.set(D.subarray(o, o + 512), q * 512)
      }
    }
    const r = await O.work('tile.light', X0 + ti * 256, Z0 + tj * 256, L, base)
    if (t ? t.dead : G.coreDone.has(ti + ',' + tj)) return
    if (t) this.mean.set(t.k, r.mean)
    await G.lamp(t || { ti, tj }, null, r.d)
  }
  async add(t) {
    t.lamps_ = [...(t.lamps_ || []), ...this.lamps(t)]
    if (U.tLamp.value) await this.bake(t.ti, t.tj)
  }
  show(t) {
    t.lamps_ ||= this.lamps(t)
    t.lit = t.lamps_.map(([x, z, H, c, s]) => [x, z, H, c, s * H * H]).filter((l) => l[2] > 3)
    for (const l of t.lit) {
      const k = key(l),
        g = LAMPS.grid.get(k)
      g ? g.push(l) : LAMPS.grid.set(k, [l])
    }
    for (let b = -1; b < 2; b++)
      for (let a = -1; a < 2; a++) {
        if (!a && !b) continue
        const x = t.x0 + a * 256 - REACH,
          z = t.z0 + b * 256 - REACH
        if (t.lamps_.some((l) => l[0] > x && l[0] < x + 256 + 2 * REACH && l[1] > z && l[1] < z + 256 + 2 * REACH))
          this.again.add(t.ti + a + ',' + (t.tj + b))
      }
    this.redo()
  }
  // squares beside a new tile get its light too, one after the other
  async redo() {
    if (this.doing) return
    this.doing = true
    try {
      await new Promise((r) => setTimeout(r, 600)) /* several tiles come together: each square once */
      while (this.again.size) {
        const k = this.again.values().next().value
        this.again.delete(k)
        const q = this.O.tiles.get(k)
        if (q && !q.has.has(this.name)) continue
        await this.bake(...k.split(',').map(Number))
        await this.O.pause()
      }
    } catch (e) {
      this.O.bad('lights', null, e)
    } finally {
      this.doing = false
    }
  }
  hide(t) {
    this.mean.delete(t.k)
    for (const l of t.lit || []) {
      const k = key(l),
        g = LAMPS.grid.get(k)
      if (!g) continue
      const i = g.indexOf(l)
      if (i >= 0) g.splice(i, 1)
      if (!g.length) LAMPS.grid.delete(k)
    }
    t.lit = null
  }
}
