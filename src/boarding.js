import { QUAL } from './quality.js'
// People get on and off the city buses: whoever waits at the stop walks to the front door and is gone, one or two come out of the middle door and walk to the shelter.
// They are entries of the list of standing people (people3d.js); only at the bus nearest to the player.
const FRONT = -5.83,
  MID = -0.79,
  SIDE = 1.45,
  abs = Math.abs,
  hyp = Math.hypot
export class Boarding {
  constructor(cars) {
    this.cars = cars
    this.go = []
    this.gone = []
    this.n = 0
  }
  stopped(c) {
    return c.e && c.v < 0.06 && (c.dwell > 2.5 || (c.atS && !c.atS[2] && c.halt > 2.5))
  }
  at(c, z, x) {
    const s = Math.sin(c.a),
      q = Math.cos(c.a),
      X = c.mx ?? c.x,
      Z = c.mz ?? c.z
    return [X + q * x + s * z, Z - s * x + q * z]
  } // from the middle of the bus: x to the right, z backwards
  update(P, dt) {
    const C = this.cars,
      W = C.W,
      F = window.G?.crowd?.folk,
      L = F?.on && F.still
    if (!L || QUAL.low) return
    if ((this.t = (this.t || 0) - dt) < 0) {
      this.t = 0.5
      for (const c of C.T.cars) {
        if (!c.bus) continue
        const D = hyp(c.x - P.x, c.z - P.z)
        if (D > 75 || !this.stopped(c)) {
          if (c.v > 2) c.brd = 0
          continue
        }
        if (!c.brd) {
          c.brd = 1
          this.start(c, L, F)
        }
      }
      for (let i = this.gone.length; i--;) {
        const p = this.gone[i]
        if (hyp(p.home[0] - P.x, p.home[1] - P.z) > 90) {
          this.gone.splice(i, 1)
          const at = L.indexOf(p)
          if (p.made) {
            if (at >= 0) L.splice(at, 1)
          } else {
            ;[p.x, p.z, p.a, p.clip, p.y] = p.home
            if (at < 0) L.push(p)
          }
        }
      }
    } // out of sight everybody is back at his stop
    for (let i = this.go.length; i--;) {
      const p = this.go[i],
        g = p.go
      if (g.wait > 0) {
        g.wait -= dt
        continue
      }
      const dx = g.x - p.x,
        dz = g.z - p.z,
        d = hyp(dx, dz),
        K = p.av && F.clip[p.av.g],
        k = K?.walk2,
        v = Math.min(1.7, (k?.speed || 1.3) * (p.s || 1))
      if (!g.out && !this.stopped(g.c) && g.c.v > 0.4) {
        this.halt(p, i)
        continue
      } // the bus drove off
      if (d < 0.12 || (g.t -= dt) < 0) {
        if (g.via) {
          ;[g.x, g.z] = g.via
          g.via = null
          continue
        }
        if (g.out) {
          this.halt(p, i)
          continue
        }
        this.go.splice(i, 1)
        const at = L.indexOf(p)
        if (at >= 0) L.splice(at, 1)
        const q = F.act?.indexOf(p)
        if (q >= 0) F.act.splice(q, 1)
        p.go = null
        this.gone.push(p)
        this.n++
        continue
      }
      const s = Math.min(1, (v * dt) / d),
        a = Math.atan2(-dx, -dz)
      p.clip = k ? 'walk2' : 'idle'
      p.x += dx * s
      p.z += dz * s
      const da = a - p.a
      p.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 7)
      const h = W.ground(p.x, p.z, p.y + 0.4),
        up = !g.out && !g.via && d < 0.9 ? 0.32 * (1 - d / 0.9) : 0
      if (abs(h - p.y) < 0.9) p.y += (h + up - p.y) * Math.min(1, dt * 12)
    }
  }
  halt(p, i) {
    this.go.splice(i, 1)
    p.go = null
    p.clip = p.made ? 'text' : p.home[3]
    if (p.made) this.gone.push(p)
  }
  start(c, L, F) {
    const C = this.cars,
      r = () => C.T.r(),
      [fx, fz] = this.at(c, FRONT, SIDE),
      [hx, hz] = this.at(c, FRONT, 0.6)
    let n = 0
    const l = L.filter(
      (p) =>
        p.clip !== 'sit' &&
        p.clip !== 'table' &&
        !p.bench &&
        !p.terr &&
        !p.go &&
        p.av &&
        !p.dup &&
        hyp(p.x - fx, p.z - fz) < 11 &&
        abs(p.y - c.y) < 1.2 &&
        this.right(c, p) > 1.3
    )
      .sort((a, b) => hyp(a.x - fx, a.z - fz) - hyp(b.x - fx, b.z - fz))
      .slice(0, 4)
    for (const p of l) {
      p.home ||= [p.x, p.z, p.a, p.clip, p.y]
      p.go = { c, x: fx, z: fz, via: [hx, hz], wait: 0.9 + n * 1.3, t: 14 }
      n++
      this.go.push(p)
    }
    const m = 1 + ((r() * 2.4) | 0),
      [ox, oz] = this.at(c, MID, 2.3)
    for (let i = 0; i < m; i++) {
      const e = 4 + r() * 5,
        [tx, tz] = this.at(c, MID + (r() < 0.6 ? 1 : -1) * e, 3 + r() * 1.2),
        y = C.W.ground(ox, oz, c.y + 0.5)
      if (abs(y - c.y) > 0.6 || C.W.inside(tx, tz, y + 0.5)) continue
      const [sx, sz] = this.at(c, MID + (i - 0.5) * 0.5, 1.0),
        p = { x: sx, z: sz, y: y + 0.25, a: c.a - Math.PI / 2, clip: 'idle', ph0: r() * 0.12, still: true, made: true }
      p.home = [tx, tz]
      p.go = { c, x: ox, z: oz, via: [tx, tz], wait: 0.6 + i * 1.5, t: 16, out: true }
      L.push(p)
      this.go.push(p)
    }
    F.st = 0
  }
  right(c, p) {
    const s = Math.sin(c.a),
      q = Math.cos(c.a)
    return (p.x - c.x) * q - (p.z - c.z) * s
  }
}
