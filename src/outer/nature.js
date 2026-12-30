// Ground and nature near the eye outside the centre. One small file for every square (public/photo/nature/<ti>_<tj>.bin, tools/nature/) says how dry, how wet and
// how trodden a place is, which trees stand over it, what grows on a field and in which direction, where reeds stand in the water, and holds a list of boulders,
// ant hills, bales, baskets. From it come: the picture for the ground shader (nature.glsl.js), the wood floor under crowns that the classes call lawn, the plants
// near the eye (flora.js asks grows()), reeds and water lilies (own mesh in the material of flora.js), things in the pools of props3d.js, the lines of football pitches.
import * as THREE from 'three'
import { U } from '../shared.js'
import { QUAL } from '../quality.js'
import { pause } from '../gpuq.js'
import { Tex } from '../texgpu.js'
import { ns, rnd, green, gunzip } from './trees.js'
import { MODEL } from './models.js'
import { NATURE } from './nature.models.js'
import { Ski } from './ski.js'
Object.assign(MODEL, NATURE)
const LOW = QUAL.low,
  DIR = import.meta.env.BASE_URL + 'photo/nature/',
  S8 = 8,
  N = 128,
  CELL = N * N,
  { floor, min, max, hypot, sin, cos, abs, PI, round } = Math,
  mod = (a, n) => ((a % n) + n) % n,
  fract = (a) => a - floor(a)
const soil = (t, x, z) =>
  t.fl ? t.fl[min(159, max(0, floor((z - t.z0) / 2 + 16))) * 160 + min(159, max(0, floor((x - t.x0) / 2 + 16)))] : 0
let strays = null
const astrays = () =>
  (strays ||= fetch(import.meta.env.BASE_URL + 'photo/woods/astray.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})))
const mips = (a, n) => {
  const lv = [a]
  while (n > 1) {
    const m = n >> 1,
      o = new Uint8Array(m * m * 4),
      w = n * 4
    for (let j = 0, q = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const p = j * 2 * w + i * 8
        for (let c = 0; c < 4; c++) o[q++] = (a[p + c] + a[p + 4 + c] + a[p + w + c] + a[p + w + 4 + c] + 2) >> 2
      }
    lv.push((a = o))
    n = m
  }
  return lv
}
export class Nature {
  name = 'nature'
  early = true
  constructor(O) {
    this.O = O
    O.nature = this
    this.R = { dry: 0, con: 0, wet: 0, code: 0, t: null }
    this.reeds = new Set()
    this.k = 0
    const g = O.ground,
      add = g.add.bind(g)
    g.add = (t) => {
      t.nat_ = this.get(t).catch((e) => {
        O.bad('nature', t, e)
        return null
      })
      return add(t)
    } // the file comes while the ground is made
    O.came?.then?.((ok) => ok && this.born())
  }
  born() {
    if (this.T) return
    const n = S8 * N
    this.T = new Tex(this.O.r, n, n, 0, { plain: true, an: 2, wrap: true })
    this.O.uni.tOv.value = this.T.tex
  }
  async get(t) {
    if (t.kind !== 't') return null
    const r = await fetch(`${DIR}${t.ti}_${t.tj}.bin`)
    if (!r.ok) return null
    const b = await gunzip(r)
    if (b[0] !== 78 || b[3] !== 49) return null
    const n = b[4] | (b[5] << 8),
      P = (k) => b.subarray(8 + k * CELL, 8 + (k + 1) * CELL)
    t.nat = {
      r: P(0),
      g: P(1),
      b: P(2),
      a: P(3),
      w: P(4),
      n,
      l: new DataView(b.buffer, b.byteOffset + 8 + 5 * CELL, n * 8)
    }
    return t.nat
  }
  // the picture of paving, wood floor and rock (tMisc) of a square: lawn under dense crowns becomes wood floor, rock looks out where the map has it, a pond that is dry becomes damp grass
  async misc(t, lv) {
    const Q = await t.nat_
    if (!Q || lv[0]?.length !== CELL * 4) return lv
    const d = lv[0].slice(),
      w = Q.w
    let any = false
    for (let i = 0; i < CELL; i++) {
      const v = w[i]
      if (!v) continue
      any = true
      const o = i * 4
      if (v & 2) {
        d[o] = 77
        d[o + 1] = d[o + 2] = 0
        continue
      }
      if (v & 1) {
        d[o] = 240
        d[o + 2] = 0
      }
      if (v > 15) d[o + 1] = max(d[o + 1], (v >> 4) * 17)
    }
    return any ? mips(d, N) : lv
  }
  // the same in the pictures that plants and things ask (trees.js)
  async floor(t) {
    const Q = await t.nat_
    if (!Q || !t.fl) return
    for (let j = 0, i = 0; j < N; j++)
      for (let k = 0; k < N; k++, i++) {
        const v = Q.w[i],
          c = Q.a[i],
          q = (j + 16) * 160 + k + 16
        if (v & 2) {
          t.fl[q] = 77
          for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) t.gr[(j * 2 + b + 4) * 264 + k * 2 + a + 4] = 255
        } else if (v & 1) t.fl[q] = 255
        else if ((c === 1 || c === 2) && t.fl[q] < 77) t.fl[q] = 77
      }
  }
  async add(t) {
    if (!this.T) this.born()
    const Q = await t.nat_
    if (t.dead) return
    const a = new Uint8Array(CELL * 4)
    if (Q)
      for (let i = 0, o = 0; i < CELL; i++) {
        a[o++] = Q.r[i]
        a[o++] = Q.g[i]
        a[o++] = Q.b[i]
        a[o++] = Q.a[i]
      }
    await this.O.ground.put(t, { tex: this.T.tex, packed: false }, mod(t.ti, S8), mod(t.tj, S8), N, mips(a, N))
  }
  // what is known of a place: an object that is used again at the next call
  at(x, z) {
    const t = this.O.at(x, z),
      Q = t?.nat
    if (!Q) return null
    const i = min(127, max(0, floor((z - t.z0) / 2))) * N + min(127, max(0, floor((x - t.x0) / 2))),
      R = this.R
    R.dry = Q.r[i] / 255
    R.con = Q.g[i] / 255
    R.wet = Q.b[i] / 255
    R.code = Q.a[i]
    R.t = t
    return R
  }
  // level of the water at a place of a square, -99 where there is none (also while the square is being built)
  level(t, x, z) {
    const g = t.g
    if (!g?.wl) return -99
    const q = g.wl[min(64, max(0, round((z - t.z0) / 4))) * 65 + min(64, max(0, round((x - t.x0) / 4)))]
    return q ? g.wy[q & 127] : -99
  }
  drowned(t, x, z, d = 0.12) {
    return this.level(t, x, z) - t.height(x, z) > d
  }
  // the trees of a square without those that stand in a lake, on the paving of a street or in a house of the square beside it (photo/woods/astray.json, astray.py); where there are more than there is room for, the lowest go, not the last of the list
  async dry(t, room) {
    await t.nat_
    const L = t.life
    if (!L?.nt) return L
    const D = new DataView(L.trees.buffer, L.trees.byteOffset, L.trees.length),
      K = [],
      astray = new Set((await astrays())[t.ti + '_' + t.tj])
    for (let i = 0; i < L.nt; i++) {
      if (astray.has(D.getUint16(i * 10, true) * 4096 + D.getUint16(i * 10 + 2, true))) continue
      const x = t.x0 + D.getUint16(i * 10, true) / 16,
        z = t.z0 + D.getUint16(i * 10 + 2, true) / 16
      if (
        !this.drowned(t, x, z, 0.2) &&
        !this.play(t, x, z) &&
        !(L.trees[i * 10 + 4] < 35 && this.parked(L, x, z, L.trees[i * 10 + 5] / 25))
      )
        K.push(i)
    }
    if (K.length === L.nt && L.nt <= room) return L
    let S = K
    if (K.length > room) {
      S = K.slice()
        .sort((a, b) => L.trees[b * 10 + 4] - L.trees[a * 10 + 4])
        .slice(0, room)
        .sort((a, b) => a - b)
    }
    const o = new Uint8Array(S.length * 10)
    S.forEach((i, k) => o.set(L.trees.subarray(i * 10, i * 10 + 10), k * 10))
    return { nt: S.length, trees: o }
  }
  // a shrub or small tree that would grow into a parked car (r: its half width)
  parked(L, x, z, r) {
    for (const c of L.cars || []) {
      const dx = x - c[0],
        dz = z - c[1]
      if (abs(dx) > 5 || abs(dz) > 5) continue
      const s = sin(c[2]),
        o = cos(c[2]),
        m = min(1, r * 0.7)
      if (abs(dx * s + dz * o) < 2.4 + m && abs(dx * o - dz * s) < 1.0 + m) return true
    }
    return false
  }
  // well inside a football pitch: no tree stands there
  play(t, x, z) {
    const Q = t.nat
    if (!Q) return false
    const i = floor((x - t.x0) / 2),
      j = floor((z - t.z0) / 2)
    for (const [a, b] of [
      [0, 0],
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2]
    ]) {
      const u = i + a,
        v = j + b
      if (u >= 0 && v >= 0 && u < N && v < N && Q.a[v * N + u] !== 3) return false
    }
    return true
  }
  // no blades of lawn grass here (kerbs.js): fields, beds, the floor under conifers
  bald(x, z) {
    const e = this.at(x, z)
    return !!e && ((e.code > 3 && e.code < 20) || e.code === 31 || (e.con > 0.3 && soil(e.t, x, z) > 215))
  }
  rough(x, z) {
    const e = this.at(x, z)
    return !!e && ((e.code > 3 && e.code < 20) || soil(e.t, x, z) > 215)
  }
  // do reeds stand within some metres: 0 or 1 (life.js asks for the swans)
  reedy(x, z) {
    for (const [a, b] of [
      [0, 0],
      [9, 0],
      [-9, 0],
      [0, 9],
      [0, -9]
    ]) {
      const t = this.O.at(x + a, z + b),
        Q = t?.nat
      if (!Q) continue
      const i = floor((z + b - t.z0) / 2) * N + floor((x + a - t.x0) / 2)
      if ((Q.a[i] === 30 || Q.a[i] === 31) && Q.r[i] > 128) return 1
    }
    return 0
  }
  // ---- plants near the eye. F: flora.js (F.put(J, x, z, height of the picture, field of the sheet, random, reach)). true: this place is dealt with
  grows(F, J, x, z, q, r, d, t, s) {
    const e = this.at(x, z)
    if (!e) return false
    const c = e.code
    if (c >= 30 && c < 36) return true
    const T = e.t
    if (this.level(T, x, z) > -90 && this.drowned(T, x, z, 0.02)) return true
    if (c >= 3 && c < 20) return s > 0 || (c === 9 && green(T, x, z)) ? this.sown(F, J, x, z, q, r, d, t, e) : false
    if (s > 0.55) {
      if (c > 60 && q < (c - 40) / 150) return true
      this.wood(F, J, x, z, q, r, d, t, e, s)
      return true
    }
    if (c === 1 || c === 2) {
      if (q > (d < 20 ? 0.74 : 0.42) || (F.lawn(x, z) >= 0 && F.lawn(x, z) < 0.45)) return true
      const a = ns(x * 0.06 + 11, z * 0.06),
        h = 0.75 + 0.5 * r,
        dk = F.shade(x, z) > 1
      if (dk) {
        if (t > 0.4) F.put(J, x, z, 0.2 + 0.2 * r, 10, r, 44)
        return true
      }
      if (e.wet > 0.42)
        F.put(J, x, z, (t < 0.5 ? 0.8 : 0.95) * h, t < 0.5 ? 31 : t < 0.62 ? 2 : t < 0.8 ? 1 : 39, r, 44)
      else if (a > 0.6 && t < 0.4) F.put(J, x, z, 0.62 * h, 40, r, 44)
      else if (a < 0.34 && t < 0.25) F.put(J, x, z, 0.6 * h, 4, r, 44)
      else if (t < 0.36) F.put(J, x, z, 0.62 * h, 39, r, 44)
      else if (t < 0.44) F.put(J, x, z, 0.7 * h, 5, r, 44)
      else F.put(J, x, z, t > 0.8 ? 0.6 * h : 0.32 * h, t > 0.8 ? (r < 0.5 ? 0 : 1) : 10, r, 44)
      return true
    }
    return false
  }
  // fields, pitches, allotments: rows and wheel tracks lie where the shader draws them
  sown(F, J, x, z, q, r, d, t, e) {
    const c = e.code
    if (c === 3) return true
    const a = e.dry * PI,
      si = sin(a),
      co = cos(a),
      ac = -si * x + co * z,
      al = co * x + si * z,
      ed = e.wet * 64
    if (c < 7) {
      if (q > (d < 14 ? 1 : d < 26 ? 0.7 : 0.45)) return true
      if (c < 6 && ((ed > 10 && abs(abs(fract(ac / 18) - 0.5) * 18 - 0.9) < 0.42) || abs(abs(ed - 9) - 0.9) < 0.42))
        return true
      const w = ns(x * 0.05, z * 0.05)
      if (ed < 1.6) {
        F.put(J, x, z, 0.4 + 0.4 * r, t < 0.7 ? 10 : t < 0.85 ? 1 : 40, r, 44)
        return true
      }
      F.put(
        J,
        x,
        z,
        c === 4 ? 0.74 + 0.16 * w + 0.08 * r : c === 5 ? 1.0 + 0.2 * w + 0.1 * r : 0.62 + 0.3 * w + 0.12 * r,
        c === 4 ? 32 : c === 5 ? 33 : 39,
        r,
        44
      )
      return true
    }
    if (c === 7) return true
    if (c === 8) {
      if (d > 30 && q > 0.6) return true
      const k = (floor(ac / 0.8) + 0.5) * 0.8 - ac,
        X = x - si * k,
        Z = z + co * k
      F.put(J, X, Z, 0.58 + 0.14 * r, 34, r, 44)
      if (d < 22) F.put(J, X + co * 0.3, Z + si * 0.3, 0.52 + 0.14 * t, 34, t, 44)
      return true
    }
    const u = al / 5.4,
      v = ac / 1.62,
      iu = floor(u),
      iv = floor(v),
      fu = (u - iu) * 5.4,
      fv = (v - iv) * 1.62
    if (fu < 0.55 || fu > 4.85 || fv < 0.36 || fv > 1.26) {
      if (q < 0.16) F.put(J, x, z, 0.1 + 0.12 * r, 10, r, 30)
      return true
    }
    const h = rnd(iu * 3.1 + 0.7, iv * 5.3 + 0.2)
    if (h < 0.76 && d < 26) {
      const g = h < 0.46 ? 0.5 : 0.36,
        u2 = (floor(al / g) + 0.5) * g - al,
        v2 = (floor(fv / 0.45) + 0.5) * 0.45 - fv
      x += co * u2 - si * v2
      z += si * u2 + co * v2
      /* a plant stands in its row, and one or two more in line with it */ const k =
          h < 0.24 ? 34 : h < 0.46 ? 35 : h < 0.58 ? 36 : 41,
        H = k === 36 ? 1.3 : 0.5
      for (let i = 1; i < (d < 16 ? 3 : 2); i++) {
        const e = fu + u2 + g * i
        if (e < 4.7)
          F.put(
            J,
            x + co * g * i,
            z + si * g * i,
            H * (0.9 + 0.3 * fract(r * 7 + i * 0.37)),
            k,
            fract(r + i * 0.31),
            36
          )
      }
    } else if (q > 0.86) return true
    if (h < 0.24) F.put(J, x, z, 0.52 + 0.12 * r, 34, r, 44)
    else if (h < 0.46) F.put(J, x, z, 0.52 + 0.2 * r, 35, r, 40)
    else if (h < 0.58) F.put(J, x, z, 1.35 + 0.3 * r, 36, r, 44)
    else if (h < 0.76) F.put(J, x, z, 0.52, 41, r, 36)
    else if (h < 0.86) F.put(J, x, z, 0.55 + 0.3 * r, t < 0.5 ? 4 : 6, r, 44)
    else if (q < 0.4) F.put(J, x, z, 0.14 + 0.1 * r, 10, r, 30)
    return true
  }
  // the floor of a wood: lichen and heather on dry rock and sand, cowberry under pines, blueberry and moss under spruces, ferns where it is rich, grass and herbs under birches, cotton grass and marsh tea in the bog
  wood(F, J, x, z, q, r, d, t, e, s) {
    const a = ns(x * 0.07 + 3, z * 0.07),
      b = ns(x * 0.05 + 60, z * 0.05 + 21),
      c = ns(x * 0.31, z * 0.31 + 8),
      v = r < 0.34 ? 0 : r < 0.67 ? 1 : 2,
      h = 0.8 + 0.5 * r,
      dry = e.dry + (b - 0.5) * 0.24,
      con = e.con + (a - 0.5) * 0.4,
      wet = e.wet + (c - 0.5) * 0.12,
      dk = F.shade(x, z)
    let k,
      H,
      p = d < 13 ? 0.9 : d < 24 ? 0.42 : 0.2
    if (wet > 0.62 && s < 0.8) {
      if (q > p * 1.1) return
      if (t < 0.3 * (0.35 + a)) {
        k = 30
        H = 0.42
      } else if (t < 0.6) {
        k = 31
        H = 0.62
      } else if (t < 0.74) {
        k = 37
        H = 0.75
      } else if (t < 0.86) {
        k = 21
        H = 0.6
      } else {
        k = t < 0.93 ? 22 : 11 + v
        H = 0.5
      }
    } else if (wet > 0.55) {
      if (q > p) return
      if (t < 0.26) {
        k = 31
        H = 0.7
      } else if (t < 0.55) {
        k = r < 0.5 ? 16 : 17
        H = 0.8
      } else if (t < 0.75) {
        k = 21
        H = 0.5
      } else if (t < 0.88) {
        k = 37
        H = 0.7
      } else {
        k = 18
        H = 0.6
      }
    } else if (con < 0.36) {
      if (q > p * (dk > 1 ? 0.8 : 1.1)) return
      if (b > 0.56 && c > 0.42 && t < 0.42) {
        k = r < 0.5 ? 16 : 17
        H = 0.75
      } else if (t < 0.3) {
        k = 10
        H = 0.36
      } else if (t < 0.48) {
        k = 18
        H = 0.6
      } else if (t < 0.62) {
        k = r < 0.5 ? 19 : 20
        H = 0.4
      } else if (t < 0.7) {
        k = 40
        H = 0.5
      } else if (t < 0.77) {
        k = 3
        H = 0.8
      } else if (t < 0.84) {
        k = 25
        H = 0.75
      } else if (t < 0.9) {
        k = 24
        H = 0.7
      } else {
        k = 26
        H = 0.5
      }
    } else if (dry > 0.72) {
      if (q > p * 0.8) return
      if (c > 0.52 || t < 0.2) {
        k = 38
        H = 0.55 + 0.5 * r
      } else if (t < 0.48) {
        k = 22
        H = 0.45
      } else if (t < 0.78) {
        k = r < 0.5 ? 14 : 15
        H = 0.36
      } else if (t < 0.9) {
        k = 26
        H = 0.3
      } else {
        k = 21
        H = 0.4
      }
    } else if (dry > 0.52) {
      if (q > p * 0.9) return
      if (a > 0.5) {
        k = 11 + v
        H = 0.46
      } else if (t < 0.42) {
        k = r < 0.5 ? 14 : 15
        H = 0.4
      } else if (t < 0.58) {
        k = 22
        H = 0.45
      } else if (t < 0.8) {
        k = 21
        H = 0.45
      } else if (t < 0.88) {
        k = 38
        H = 0.5
      } else {
        k = 26
        H = 0.4
      }
    } else if (dry > 0.3) {
      if (q > p * (dk > 2 ? 0.55 : 1)) return
      if (b > 0.7 && c > 0.5 && t < 0.4) {
        k = r < 0.5 ? 16 : 17
        H = 0.6
      } else if (a > 0.4) {
        if (c < 0.28 && t < 0.7) return
        k = 11 + v
        H = 0.52
      } else if (t < 0.42) {
        k = 21
        H = 0.5
      } else if (t < 0.56) {
        k = r < 0.5 ? 19 : 20
        H = 0.36
      } else if (t < 0.64) {
        k = 18
        H = 0.45
      } else return
    } else {
      if (q > p) return
      if (b > 0.46 && t < 0.52) {
        k = r < 0.5 ? 16 : 17
        H = 0.85
      } else if (t < 0.68) {
        k = r < 0.5 ? 19 : 20
        H = 0.42
      } else if (t < 0.78) {
        k = 25
        H = 0.8
      } else if (t < 0.86) {
        k = 18
        H = 0.6
      } else {
        k = 21
        H = 0.45
      }
    }
    if (t > 0.988) {
      k = r < 0.55 && con > 0.4 ? 23 : 24
      H = 0.6
    }
    F.put(J, x, z, H * h, k, r, 44)
  }
  // ---- things for the pools of things.js
  things(t, add) {
    const Q = t.nat
    if (!Q) return
    const L = Q.l,
      F = floor
    for (let i = 0; i < Q.n; i++) {
      const o = i * 8,
        k = L.getUint8(o),
        a = (L.getUint8(o + 1) / 256) * 2 * PI,
        s = L.getUint8(o + 2),
        e = L.getUint8(o + 3),
        x = t.x0 + L.getUint16(o + 4, true) / 256,
        z = t.z0 + L.getUint16(o + 6, true) / 256
      if (LOW && i & 1 && k < 2) continue
      const r = rnd(x, z)
      if (k === 0) {
        const m = s / 40
        add('rock' + (1 + F(r * 2.4)), x, z, a, {
          s: m,
          sz: m * (0.8 + 0.4 * r),
          sy: m * (0.62 + 0.4 * rnd(z, x)),
          up: -0.1 * m
        })
      } else if (k === 1) {
        const m = s / 40,
          w = this.level(t, x, z),
          h = t.height(x, z),
          y = w > h ? max(h - 0.05, w - m * (0.12 + 0.3 * r)) : h
        add('rock3', x, z, a, { y: y - 0.05 * m, s: m, sz: m * (0.75 + 0.5 * r), sy: m * (0.55 + 0.35 * rnd(z, x)) })
      } else if (k === 2) {
        const m = s / 50
        add('rockhill', x, z, a, { s: m, sy: m * (0.8 + 0.4 * r), up: -0.05 })
      } else if (k === 3) add('logbale', x, z, -a, {})
      else if (k === 4) add('basket', x, z, a, {})
      else if (k === 5) add('tee', x, z, a, {})
      else if (k === 6 && e < 110) add(e < 50 ? 'logbed' : e < 80 ? 'snagpoles' : 'butt', x, z, -a, {})
    }
  }
  // ---- football: the lines between two goals that face each other (pitches.json: x, z, direction, length, big or small)
  async lines(t) {
    const J = await (this.pj ||= fetch(DIR + 'pitches.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))),
      L = J[t.k]
    if (!L || t.state !== 'shown') return
    const o = []
    for (const [x, z, a, l, w, big] of L) {
      const s = sin(a),
        c = cos(a),
        W = 0.11,
        seg = (u0, v0, u1, v1) => {
          const dx = u1 - u0,
            dy = v1 - v0,
            n = hypot(dx, dy),
            m = max(1, round(n / 4))
          for (let i = 0; i < m; i++) {
            const f = (i + 0.5) / m,
              u = u0 + dx * f,
              v = v0 + dy * f
            o.push(
              x + c * u + s * v,
              z - s * u + c * v,
              Math.atan2(-s * dx + c * dy, c * dx + s * dy),
              0,
              n / m + 0.02,
              W,
              NaN,
              0,
              0,
              0
            )
          }
        },
        arc = (u, v, r, a0, a1, n) => {
          for (let i = 0; i < n; i++) {
            const p = a0 + ((a1 - a0) * i) / n,
              q = a0 + ((a1 - a0) * (i + 1)) / n
            seg(u + sin(p) * r, v + cos(p) * r, u + sin(q) * r, v + cos(q) * r)
          }
        }
      const X = w / 2,
        Y = l / 2,
        k = big ? min(1, w / 62) : w / 45,
        pw = (big ? 20.16 : 11) * k,
        pd = (big ? 16.5 : 8) * k,
        gw = 9.16 * k,
        gd = 5.5 * k
      seg(-X, -Y, X, -Y)
      seg(-X, Y, X, Y)
      seg(-X, -Y, -X, Y)
      seg(X, -Y, X, Y)
      seg(-X, 0, X, 0)
      arc(0, 0, (big ? 9.15 : 6) * k, 0, 2 * PI, 30)
      for (const e of [-1, 1]) {
        seg(-pw, e * Y, -pw, e * (Y - pd))
        seg(pw, e * Y, pw, e * (Y - pd))
        seg(-pw, e * (Y - pd), pw, e * (Y - pd))
        if (big) {
          seg(-gw, e * Y, -gw, e * (Y - gd))
          seg(gw, e * Y, gw, e * (Y - gd))
          seg(-gw, e * (Y - gd), gw, e * (Y - gd))
          arc(0, e * (Y - 11 * k), 9.15 * k, (e > 0 ? PI : 0) - 0.92, (e > 0 ? PI : 0) + 0.92, 8)
        }
      }
    }
    while (!this.O.G.marks) {
      await new Promise((r) => setTimeout(r, 300))
      if (t.state !== 'shown') return
    } // the first squares stand before the game has started
    if (t.state !== 'shown') return
    this.O.G.marks.tile(t.k + 'n', new Float32Array(o))
    t.natl = true
  }
  // ---- reeds and lilies of a square, made when one comes near
  async grow(t) {
    const Q = t.nat,
      o = [],
      W = this.O.W,
      own = []
    let n = 0,
      T0 = performance.now()
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const q = j * N + i
        if ((Q.a[q] !== 30 && Q.a[q] !== 31) || (Q.r[q] < 128 && Q.g[q] < 128)) continue
        const reed = Q.r[q] >= 128,
          m = reed ? 3 : 1
        for (let k = 0; k < m; k++) {
          const u = rnd(i * 3.7 + k * 11 + t.ti, j * 1.9 + t.tj),
            v = rnd(j * 2.3 + k * 7, i * 5.1 + t.tj),
            x = t.x0 + (i + u) * 2,
            z = t.z0 + (j + v) * 2,
            w = this.level(t, x, z),
            h = t.height(x, z),
            r = rnd(x, z)
          if (reed) {
            const y = w > -90 ? max(h, w - 0.35) : h,
              a = ns(x * 0.05, z * 0.05)
            o.push(
              x,
              y,
              z,
              (1.75 + 0.75 * a + 0.35 * r) * (w > h ? 1 : 0.85),
              a > 0.62 && r < 0.6 ? 29 : r < 0.5 ? 27 : 28,
              r * 6.283,
              rnd(z * 3.1, x),
              k ? (k === 1 ? 95 : 60) : 300
            )
          } else if (w > h + 0.1) o.push(x, w + 0.012, z, 1.9 + 1.5 * r, 42, r * 6.283, rnd(z * 3.1, x), 170)
          n++
        }
      }
      if (performance.now() - T0 > 2.5) {
        await pause()
        T0 = performance.now()
        if (t.state !== 'shown') return
      }
    }
    if (!o.length) {
      t.reed = null
      return
    }
    const F = this.O.G.flora,
      G = new THREE.InstancedBufferGeometry(),
      B = F.m.geometry
    G.index = B.index
    G.setAttribute('position', B.attributes.position)
    G.setAttribute('normal', B.attributes.normal)
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(o), 8)
    G.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0))
    G.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4))
    G.instanceCount = o.length / 8
    const c = [t.ox, 0, t.oz]
    let lo = 1e9,
      hi = -1e9
    for (let i = 1; i < o.length; i += 8) {
      lo = min(lo, o[i])
      hi = max(hi, o[i])
    }
    G.boundingSphere = new THREE.Sphere(new THREE.Vector3(c[0], (lo + hi) / 2, c[2]), 184 + (hi - lo) / 2)
    const m = new THREE.Mesh(G, F.m.material)
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.name = 'reeds'
    m.renderOrder = 3
    if (t.state !== 'shown') {
      this.free(G)
      return
    }
    this.O.group.add(m)
    m.updateMatrixWorld(true)
    t.reed = m
    this.reeds.add(t)
  }
  free(G) {
    G.index = null
    G.deleteAttribute('position')
    G.deleteAttribute('normal')
    G.dispose()
  } // the corners belong to flora.js
  update(p) {
    if (LOW || (this.k = (this.k + 1) % 20)) return
    ;(this.ski ||= new Ski(this)).update(p)
    const F = this.O.G.flora
    if (F?.state !== 'ready' || this.busy) return
    for (const t of this.O.tiles.values())
      if (
        t.state === 'shown' &&
        t.nat &&
        t.reed === undefined &&
        hypot(max(t.x0 - p.x, p.x - t.x0 - 256, 0), max(t.z0 - p.z, p.z - t.z0 - 256, 0)) < 330
      ) {
        this.busy = true
        this.grow(t)
          .catch((e) => this.O.bad('reeds', t, e))
          .finally(() => {
            this.busy = false
          })
        break
      }
  }
  show(t) {
    if (!LOW) this.lines(t).catch((e) => this.O.bad('lines', t, e))
  }
  hide(t) {
    this.ski?.drop(t)
    if (t.reed) {
      t.reed.removeFromParent()
      this.free(t.reed.geometry)
    }
    this.reeds.delete(t)
    t.reed = null
    t.nat = null
    if (t.natl) this.O.G.marks?.gone(t.k + 'n')
  }
}
