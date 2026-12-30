import * as THREE from 'three'
import { HOUSES } from './housedata.js'
// What photographs say about single houses, laid over the table that facades3d.js reads from walls.bin: colour and material of the wall, windows, ground floor, windows round the
// corner, stacks of glazed balconies, stripes. The houses are found by their outline, so nothing depends on the numbering of walls.bin. The table itself is written by
// tools/acquire/facades/houses.py into housedata.js: [name, outline in decimetres, values]; without an entry a house stays as it was.
// values: c wall, c2 second colour, mt material (0 plaster 1 brick 2 wood 4 panels), on/off flags of texel 13 (FL), w h sl pn window and panes, bw metres to a window, fr frame, base plinth, re edge of the
// roof, gw colour of the shop level, gm its material (1 plaster 2 squared stone 3 brick 4 smooth), gk its kind (1 arches 2 thick wall), g height of the ground floor, fh storey, ns no shops, nf no photograph, d draw it instead of cutting it from a
// photograph, m [period, bays] of stripes or balcony stacks, cw width of windows round the corner, nob no built balconies; s: [[nx, nz, values]] for the side that faces that way
export const FL = {
  stair: 2,
  corn: 4,
  case: 8,
  joint: 16,
  band: 32,
  gran: 64,
  pipe: 128,
  course: 256,
  sparse: 512,
  same: 1024,
  tile: 2048,
  cwin: 4096,
  stripe: 8192,
  glaz: 16384,
  white: 65536,
  fin: 131072
}
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)],
  pk = (h) => {
    const [r, g, b] = rgb(h)
    return r + g * 256 + b * 65536
  },
  bits = (s) => (s || '').split(' ').reduce((v, k) => v | (FL[k] || 0), 0)
const inside = (P, x, z) => {
  let c = false
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2)
    if (P[i + 1] > z !== P[j + 1] > z && x < ((P[j] - P[i]) * (z - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c
  return c
}
const GR = new Map()
let LIST = null
const list = () => {
  if (LIST) return LIST
  LIST = HOUSES.map(([name, P, v]) => {
    const Q = P.map((r) => {
      let x = 0,
        z = 0
      return r.map((d, i) => (i % 2 ? (z += d) : (x += d)) / 10)
    })
    return { name, Q, v }
  })
  for (const h of LIST) {
    const c = new Set()
    for (const q of h.Q) {
      const X = q.filter((_, i) => !(i % 2)),
        Z = q.filter((_, i) => i % 2)
      for (let i = Math.floor(Math.min(...X) / 32); i <= Math.floor(Math.max(...X) / 32); i++)
        for (let j = Math.floor(Math.min(...Z) / 32); j <= Math.floor(Math.max(...Z) / 32); j++) c.add(i * 4096 + j)
    }
    for (const k of c) (GR.get(k) || GR.set(k, []).get(k)).push(h)
  }
  return LIST
}
export const houseAt = (x, z) => {
  list()
  for (const h of GR.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) || [])
    if (h.Q.some((q) => inside(q, x, z))) return h
  return null
}
// [x, y, z, angle, ...] of a built balcony: gone where the table draws glazed ones, or says there are none
export const balcStays = (b) => {
  const h = houseAt(b[0] - Math.sin(b[3]) * 0.6, b[2] - Math.cos(b[3]) * 0.6)
  return !h?.v.nob
}
export function applyHouses(J, wb, F, NT) {
  const S16 = new Int16Array(wb, 0, J.qbytes / 2),
    U16 = new Uint16Array(wb, 0, J.qbytes / 2),
    U32 = new Uint32Array(wb, 0, J.qbytes / 4),
    q = new THREE.Color(),
    done = new Map(),
    ends = new Map(),
    shut = []
  list()
  for (const [, ox, oz, q0, n1] of J.chunks)
    for (let i = q0; i < q0 + n1; i++) {
      const h = i * 14,
        R = U32[(h >> 1) + 6],
        o = R * NT * 4
      if (done.has(R) && !ends.has(R)) continue
      const ax = ox + S16[h] / 100,
        az = oz + S16[h + 1] / 100,
        bx = ox + S16[h + 2] / 100,
        bz = oz + S16[h + 3] / 100,
        l = Math.hypot(bx - ax, bz - az)
      if (l < 0.05) continue
      if (!done.has(R)) {
        // once for every run
        done.set(R, 1)
        if (F[o + 45] > 0.5) {
          F[o + 10] = 0
          const gb = F[o + 44],
            H = 4.2
          if (F[o + 52] > 0.5 && F[o + 8] < -0.5 && F[o + 2] - gb >= H + 0.75) {
            const top = F[o + 2] - gb - H,
              n = Math.floor((top - 0.3) / 2.7)
            F[o + 3] = gb + H
            F[o + 8] = 0
            F[o + 4] = n
            if (n) F[o + 5] = (top - 0.35) / n
          }
        } // a shop front in halls of one storey too: there hung no signs
      }
      if (ends.has(R)) continue
      const tx = (bx - ax) / l,
        tz = (bz - az) / l,
        nx = -tz,
        nz = tx,
        T = houseAt((ax + bx) / 2 - nx * 0.4, (az + bz) / 2 - nz * 0.4)
      if (!T) continue
      let v = T.v
      for (const [a, b, w] of v.s || []) if (a * nx + b * nz > 0.8) v = { ...v, ...w }
      const s0 = U16[h + 8] / 100,
        L = F[o],
        E = F[o + 2],
        gb = F[o + 44],
        blank = F[o + 28] > 0.5
      ends.set(R, {
        T,
        v,
        nx,
        nz,
        tx,
        tz,
        o,
        p: [ax - tx * s0, az - tz * s0],
        e: [ax + tx * (L - s0), az + tz * (L - s0)],
        blank,
        big: E - gb > 6 && L > 3.5
      })
      if (v.c) {
        q.set(blank && v.cb ? v.cb : v.c)
        F[o + 24] = q.r
        F[o + 25] = q.g
        F[o + 26] = q.b
      }
      if (v.mt !== undefined) F[o + 29] = v.mt
      if (v.nf && F[o + 32] > -0.5) {
        F[o + 32] = -1
        const top = E - F[o + 3] - 0.35,
          n = Math.round(top / (v.fh || 3.15))
        if (n > 0) {
          F[o + 4] = n
          F[o + 5] = top / n
        }
      }
      if (v.gw && F[o + 45] > 0.5) {
        F[o + 35] = pk(v.gw)
        const c = F[o + 47],
          k = Math.floor(c)
        F[o + 47] = (v.gk ?? k & 3) + 4 * (v.gm || 4) + (c - k)
      }
      if (blank && !v.ub) continue
      if (blank) F[o + 28] = 0
      if (F[o + 52] < 0.5) {
        if (!v.d) continue
        F[o + 52] = 1
        F[o + 53] = Math.max(1, Math.round(L / (v.bw || 2.9)))
        F[o + 54] = pk(v.base || '#8E8A82')
        F[o + 55] = pk(v.fr || '#EAE8E1')
        F.set([1.5, 1.45, 0.88, 0], o + 56)
        if (F[o + 4] < 1 && E - gb > 5) {
          F[o + 3] = gb + 0.9
          F[o + 4] = Math.max(1, Math.round((E - gb - 1.25) / 3.05))
          F[o + 5] = (E - gb - 1.25) / F[o + 4]
        }
      }
      let fl = Math.round(F[o + 52]) - 1
      fl = (fl & ~bits(v.off)) | bits(v.on)
      const m = v.m
      if (v.c2) {
        F[o + 20] = -1
        F[o + 21] = pk(v.c2)
        F[o + 22] = m ? m[0] : 1
        F[o + 23] = m ? m[1] : 0
      } else fl &= ~(FL.tile | FL.stripe | FL.glaz)
      F[o + 52] = fl + 1
      if (v.bw) F[o + 53] = Math.max(1, Math.round(L / v.bw))
      if (v.nb) F[o + 53] = v.nb
      if (v.base) F[o + 54] = pk(v.base)
      if (v.fr) F[o + 55] = pk(v.fr)
      if (v.w) F[o + 56] = v.w
      if (v.h) F[o + 57] = v.h
      if (v.sl) F[o + 58] = v.sl
      const pr = F[o + 59],
        pn = v.pn ?? pr % 8,
        re = v.re ?? Math.floor(pr / 8)
      F[o + 59] = pn + 8 * re
      if (F[o + 53]) F[o + 56] = Math.min(F[o + 56], L / F[o + 53] - 0.12)
      if (v.ns && F[o + 45] > 0.5) {
        F[o + 45] = 0
        F[o + 8] = -1
        shut.push([ax, az, bx, bz])
      }
      if (v.g && E - gb > v.g + 2.4) {
        const fh = v.fh || F[o + 5] || 3,
          top = E - gb - v.g - 0.35,
          n = Math.max(1, Math.round(top / fh))
        F[o + 3] = gb + v.g
        F[o + 4] = n
        F[o + 5] = top / n
      }
    }
  const A = [...ends.values()].filter((a) => a.v.cw && !a.blank && a.big)
  for (const a of A)
    for (const b of A) {
      if (a.T !== b.T || Math.hypot(a.e[0] - b.p[0], a.e[1] - b.p[1]) > 0.8 || b.tx * a.nx + b.tz * a.nz > -0.4)
        continue
      for (const [r, k] of [
        [a, 2],
        [b, 1]
      ]) {
        const o = r.o,
          fl = Math.round(F[o + 52]) - 1
        if (fl < 0 || F[o] < r.v.cw * 2) continue
        if (!(fl & FL.cwin)) {
          F[o + 23] = 0
          if (F[o + 20] > -0.5) F[o + 20] = -1
        }
        F[o + 52] = (fl | FL.cwin) + 1
        F[o + 22] = r.v.cw
        F[o + 23] |= k
      }
    }
  if (shut.length)
    J.signs = J.signs.filter(
      (s) =>
        !shut.some(([ax, az, bx, bz]) => {
          const l = Math.hypot(bx - ax, bz - az),
            t = ((s[0] - ax) * (bx - ax) + (s[2] - az) * (bz - az)) / l
          return t > -0.5 && t < l + 0.5 && Math.abs((s[0] - ax) * (bz - az) - (s[2] - az) * (bx - ax)) / l < 1
        })
    )
  return { houses: new Set([...ends.values()].map((a) => a.T.name)).size, runs: ends.size }
}
// goods of a second kind behind the windows (front_ in facades3d.js), by the words of the sign: 1 carpets, 2 flowers, 3 bicycles, 4 furniture, 5 jewellery, 6 electronics
const TR2 = [
  [1, /matto/i],
  [2, /kukka|flower|puutarha|floral/i],
  [3, /pyör[äa]|fillari|\bbike|cycle/i],
  [4, /huonekalu|sisustus|kaluste|sohva|sänky|patja|unikulma|jysk|\bisku\b|\basko\b|masku|vepsäl|pentik/i],
  [5, /kello|kulta|koru|timant|jewel/i],
  [
    6,
    /hifi|puhelin|akku|\bdna\b|gt-pc|\bdata|\batk|radio|valokuva|photo|elisa|telia|kodinkone|gigantti|peli(kauppa|t)|\btv\b/i
  ]
]
export const trade2 = (w) => TR2.find(([, r]) => r.test(w))?.[0] || 0
