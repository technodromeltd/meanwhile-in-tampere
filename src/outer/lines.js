// The city's bus lines on their real streets (OpenStreetMap, route relations of the Nysse network; tools/bus_lines.mjs): number and destination on the display,
// the way from joint to joint of the nets, the stops on it, and how a bus leaves its stop again.
import { getJSON } from '../crowdgpu.js'
const { abs, max, min } = Math,
  FILE = import.meta.env.BASE_URL + 'photo/g4/lines.json'
let D0 = null
export const NSHOW = 192 // places on the sheet of the displays: three columns, 21 rows, three colours
// { l: [[number, destination]], r: [{ l, j: joints as nets.js pid() }], at: joint -> [way, place, ...] }
export const lineData = () =>
  (D0 ||= getJSON(FILE)
    .then((J) => {
      const at = new Map(),
        r = J.r.map((a, k) => {
          const n = (a.length - 1) / 2,
            j = new Float64Array(n)
          let x = 0,
            z = 0
          for (let i = 0; i < n; i++) {
            x += a[1 + i * 2]
            z += a[2 + i * 2]
            const p = (j[i] = x * 262144 + z),
              l = at.get(p)
            l ? l.push(k, i) : at.set(p, [k, i])
          }
          return { l: a[0], j }
        })
      return { l: J.l, r, at }
    })
    .catch((e) => (console.warn('no bus lines:', e.message), null)))
export class Lines {
  constructor(D) {
    Object.assign(this, { D, T: D.T, J: null, t: 0 })
    lineData().then((J) => {
      this.J = J
      if (!J) return
      D.F.dirty = true
      for (const c of D.T.cars)
        if (c.bus && c.e) {
          this.take(c, c.e)
          if (!c.ln) c.end = 1
          c.nx = c.n2 = null
        }
    })
  }
  // the lines on a piece of street: [way, place of its first joint, ...]
  on_(e) {
    if (e.ls !== undefined) return e.ls
    const l = this.J.at.get(e.a),
      r = []
    if (l) for (let i = 0; i < l.length; i += 2) if (this.J.r[l[i]].j[l[i + 1] + 1] === e.b) r.push(l[i], l[i + 1])
    return (e.ls = r.length ? r : null)
  }
  has(e) {
    return !!this.on_(e)
  }
  many(e) {
    return (this.on_(e)?.length || 0) / 2
  }
  // a bus appears on this street: one of its lines
  take(c, e) {
    const l = this.J && this.on_(e)
    c.ln = null
    c.end = 0
    if (!l) return
    const k = ((this.T.r() * l.length) / 2) | 0
    c.ln = { r: this.J.r[l[k * 2]], i: l[k * 2 + 1] + 1, q: [] }
    if (c.e_) c.e_[0][3] = (c.ln.r.l + 0.5) / NSHOW
  }
  // the coming streets of c after e: q = [street, place of its last joint]
  fill(c, e, n) {
    const L = c.ln,
      N = this.D.N,
      q = L.q
    while (q.length < n && !L.end) {
      const f = q.length ? q[q.length - 1][0] : e,
        i = q.length ? q[q.length - 1][1] : L.i,
        j = L.r.j
      if (i + 1 >= j.length) {
        L.end = true
        break
      }
      const o = N.out.get(f.b) || [],
        m = o.find((n) => n.b === j[i + 1] && !n.q.t)
      if (m) {
        q.push([m, i + 1])
        continue
      }
      // the net of the game knows this street differently: the shortest way to one of the next joints
      const to = new Map()
      for (let k = i + 1; k < min(j.length, i + 45); k++) to.set(j[k], k)
      const P = new Map([[f, null]])
      let Q = [f],
        hit = null,
        all = 0
      while (Q.length && !hit && all < 500) {
        const R = []
        for (const a of Q) {
          for (const b of N.out.get(a.b) || []) {
            if (b.q.t || P.has(b) || (b.b === a.a && b.q === a.q)) continue
            P.set(b, a)
            all++
            if (to.has(b.b)) {
              hit = b
              break
            }
            R.push(b)
          }
          if (hit) break
        }
        Q = R
      }
      if (!hit) {
        if (N.out.get(f.b)?.length) L.end = true
        break
      }
      const w = []
      for (let b = hit; b !== f; b = P.get(b)) w.push(b)
      w.reverse()
      w.forEach((b, k) => q.push([b, k === w.length - 1 ? to.get(b.b) : i]))
    }
  }
  next(c, e, i) {
    const L = c.ln
    if (!L) return null
    for (let k = 0; k < L.q.length; k++) {
      const a = k ? L.q[k - 1][0] : c.e
      if (!(this.D.N.out.get(a.b) || []).includes(L.q[k][0])) {
        L.q.length = k
        break
      }
    }
    this.fill(c, c.e, i + 1)
    const n = L.q[i]?.[0]
    if (!n && L.end && !i) {
      c.ln = null
      c.end = 1
    }
    return n && n.a === e.b ? n : null
  }
  on(c) {
    const L = c.ln,
      q = L.q[0]
    if (q && q[0] === c.e) {
      L.i = q[1]
      L.q.shift()
    } else {
      const l = this.on_(c.e),
        k = l ? l.findIndex((v, i) => !(i & 1) && this.J.r[v] === L.r) : -1
      if (k >= 0) {
        L.i = l[k + 1] + 1
        L.q.length = 0
      } else {
        c.ln = null
        c.end = 1
      }
    }
  }
  tick(p, dt) {
    if ((this.t -= dt) > 0) return
    this.t = 1.5
    const F = this.D.F
    for (const c of this.T.cars)
      if (c.bus && c.end && c.e && (Math.hypot(c.x - p.x, c.z - p.z) > 250 || !F.seen(c.x, c.y, c.z))) {
        F.off(c)
        return
      }
  } // at the end of its line: away as soon as nobody looks
  // how fast before the next stop; seconds with the doors open there; then the indicator, and out when nobody is passing
  halt(c, e, dt) {
    const D = this.D,
      at = this.T.routes?.at
    if (!at) return 99
    if (c.dwell > 0) {
      c.dwell -= dt
      c.halt_ = true
      if (c.dwell > 0) return 0
      c.out = 0.01
    }
    if (c.out > 0) {
      c.out += dt
      c.halt_ = false
      c.lct = undefined
      if (c.out < 1.6 || (c.out < 14 && this.passed(c, e))) {
        c.bl = 1
        return 0
      }
      c.out = 0
      c.pull = 0
      c.sw = 0
    }
    c.halt_ = false
    c.hs = 0
    const right = !e.q.two || (c.lf ?? 1) > 0.85
    let v = 99,
      near = false
    for (const [f, off] of c.nx
      ? [
          [e, 0],
          [c.nx, e.L]
        ]
      : [[e, 0]])
      for (const t of at.get(f) || []) {
        const s = off + t + 3 - c.d,
          id = f.id * 1e4 + t
        if (s < -1.5 || s > 130 || c.last === id || c.skip === id) continue
        if (((id * 7 + c.id2 * 13) | 0) % 5 === 0) {
          c.skip = id
          continue
        }
        c.hs = 1
        if (s > 60) continue
        if (!right && s < 8) {
          c.last = id
          continue
        }
        /* it did not get over to the right in time */ v = min(v, 0.8 + max(0, s) * 0.38)
        if (s < 34 && right) near = true
        if (s < 0.9 && c.v < 2.6) {
          c.last = id
          c.dwell = 9 + this.T.r() * 5
          return 0
        }
      }
    if (near && !c.sw && !c.off) {
      const w = e.q.w / 2 - 1.27 - 0.35 - D.mid(c, e, c.d)
      c.pull = 1
      c.sw = max(0, min(1.5, w))
    } else if (!near && c.pull) {
      c.pull = 0
      c.sw = 0
    }
    return v
  }
  // is somebody driving past, or about to
  passed(c) {
    for (const q of this.D.list) {
      if (q === c || q.v < 0.6 || !q.e) continue
      const X = (q.mx ?? q.x) - c.mx,
        Z = (q.mz ?? q.z) - c.mz,
        f = -(X * Math.sin(c.a) + Z * Math.cos(c.a)),
        l = X * Math.cos(c.a) - Z * Math.sin(c.a)
      if (
        f > -(9 + q.v * 1.2) &&
        f < 9 &&
        l < -0.5 &&
        l > -4.4 &&
        Math.cos(q.a - c.a) > 0.7 &&
        (abs(q.off || 0) > 0.8 || q.e.q.two)
      )
        return true
    }
    return false
  }
}
// what the lamps of the displays show, front and side, and the number at the back: 172 x 16 lamps each, one colour of the picture for every third one
export async function lineSheet(w, h) {
  const J = await lineData(),
    l = J?.l || [],
    Z = (w / 2048) * 4,
    W = 172 * 3,
    H = 21 * 16,
    make = (a, b) => {
      const c = document.createElement('canvas')
      c.width = a
      c.height = b
      return [c, c.getContext('2d', { willReadFrequently: a === W })]
    },
    [c0, g] = make(W, H),
    [c1, g1] = make(W, H),
    [c, G] = make(w, h),
    f = (z) =>
      (g.font = `700 ${z}px "DIN Condensed","Avenir Next Condensed","Roboto Condensed","Arial Narrow",Arial,sans-serif`)
  const out = g1.createImageData(W, H)
  for (let k = 0; k < 3; k++) {
    g.clearRect(0, 0, W, H)
    g.fillStyle = '#fff'
    g.textBaseline = 'middle'
    l.forEach(([n, to], i) => {
      if (i % 3 !== k || i >= NSHOW - 3) return
      const q = (i / 3) | 0,
        X = ((q / 21) | 0) * 172,
        y = (q % 21) * 16 + 9
      f(17)
      g.textAlign = 'left'
      g.fillText(n, X + 3, y)
      const x = 8 + g.measureText(n).width
      g.textAlign = 'center'
      g.fillText(to, X + (x + 126) / 2, y, 122 - x)
      g.fillText(n, X + 150, y, 40)
    })
    const px = g.getImageData(0, 0, W, H).data
    for (let i = 0; i < W * H; i++) out.data[i * 4 + k] = px[i * 4 + 3] > 112 ? 255 : 16
  }
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255
  g1.putImageData(out, 0, 0)
  G.fillStyle = '#000'
  G.fillRect(0, 0, w, h)
  G.imageSmoothingEnabled = false
  G.drawImage(c1, 0, 0, W * Z, H * Z)
  const [d, t] = make(Z * 8, Z * 8)
  t.scale(8, 8)
  t.fillStyle = '#000'
  t.fillRect(0, 0, Z, Z)
  t.fillStyle = '#fff'
  t.beginPath()
  t.arc(Z / 2, Z / 2, Z * 0.5, 0, 7)
  t.fill()
  const [s, u] = make(Z, Z)
  u.imageSmoothingQuality = 'high'
  u.drawImage(d, 0, 0, Z, Z)
  G.globalCompositeOperation = 'multiply'
  G.fillStyle = G.createPattern(s, 'repeat')
  G.fillRect(0, 0, W * Z, H * Z)
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}
