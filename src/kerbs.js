import * as THREE from 'three'
import { short } from './plaindepth.js'
import { U, patch } from './shared.js'
import { QUAL, DISTANCE } from './quality.js'
import { patina } from './patina.js'
import { RED } from './worldbuild.js'
import { slice } from './gpuq.js'
import { StreetWear, sq, mid } from './streetwear.js'
import { kerbEnds } from './kerbends.js'
import { fitKerb, kerbGrid, kerbSample } from './kerbfit.js'
import { LAWNV } from './lawnv.js'
// Kerb stones along the carriageways and, in winter, the ploughed snow beside them. Made while the game runs, for squares of 64 m round the player:
// the line where the street class of the ground maps ends is traced, smoothed and given a cross-section. Road tyres sample the same lift.
const S = 64,
  M = 10,
  N = S + 2 * M,
  H0 = 0.115,
  FAR = DISTANCE.kerbs
const cv =
    typeof OffscreenCanvas === 'undefined'
      ? Object.assign(document.createElement('canvas'), { width: N, height: N })
      : new OffscreenCanvas(N, N),
  cx = cv.getContext('2d', { willReadFrequently: true })
const rnd = (x, z) => {
    const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
    return s - Math.floor(s)
  },
  ns = (x, z) => {
    const i = Math.floor(x),
      j = Math.floor(z),
      a = x - i,
      b = z - j,
      u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b)
    return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v
  }
// the traced line without its wiggles: smoothed without shrinking, cut down to its corners, every corner a clean arc, a point at least every 1.2 m
const clean = (a, ring) => {
  const n = a.length,
    fair = (k) => {
      a = a.map((p, i) => {
        const q = a[i - 1] || (ring ? a[n - 1] : p),
          r = a[i + 1] || (ring ? a[0] : p)
        return q === p || r === p ? p : [p[0] + k * ((q[0] + r[0]) / 2 - p[0]), p[1] + k * ((q[1] + r[1]) / 2 - p[1])]
      })
    }
  for (let t = 0; t < 10; t++) {
    fair(0.62)
    fair(-0.64)
  }
  fair(0.5)
  const keep = new Uint8Array(n),
    far = (i, j) => {
      let b = 0,
        m = -1
      const [x, y] = a[i],
        dx = a[j][0] - x,
        dy = a[j][1] - y,
        l = Math.hypot(dx, dy)
      for (let k = i + 1; k < j; k++) {
        const d = l < 0.5 ? Math.hypot(a[k][0] - x, a[k][1] - y) : Math.abs((a[k][0] - x) * dy - (a[k][1] - y) * dx) / l
        if (d > b) {
          b = d
          m = k
        }
      }
      return b > 0.2 ? m : -1
    }
  const Q = [],
    sq = (p) => Math.floor((p[0] - M + 0.5) / S) * 8 + Math.floor((p[1] - M + 0.5) / S),
    fix = ring ? [0, n >> 1, n - 1] : [0, n - 1]
  for (let i = 1; i < n; i++) if (sq(a[i]) !== sq(a[i - 1])) fix.push(i)
  fix.sort((p, q) => p - q)
  fix.forEach((k, i) => {
    keep[k] = 1
    if (i) Q.push([fix[i - 1], k])
  }) /* both squares go through the same point of their common side: no step in the stones there */
  while (Q.length) {
    const [i, j] = Q.pop(),
      m = far(i, j)
    if (m > 0) {
      keep[m] = 1
      Q.push([i, m], [m, j])
    }
  }
  let c = a.filter((_, i) => keep[i])
  if (ring) c.pop()
  const o = [],
    put = (p) => {
      const q = o.at(-1)
      if (!q) return o.push(p)
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]),
        k = Math.ceil(l / 1.2)
      if (l < 0.12) return
      for (let i = 1; i <= k; i++) o.push([q[0] + ((p[0] - q[0]) * i) / k, q[1] + ((p[1] - q[1]) * i) / k])
    },
    m = c.length
  for (let i = 0; i < m; i++) {
    const p = c[i],
      q = c[i - 1] || (ring ? c[m - 1] : null),
      r = c[i + 1] || (ring ? c[0] : null)
    if (!q || !r) {
      put(p)
      continue
    }
    const lq = Math.hypot(q[0] - p[0], q[1] - p[1]),
      lr = Math.hypot(r[0] - p[0], r[1] - p[1]),
      d = Math.min(lq / 2, lr / 2, 5),
      A = [p[0] + ((q[0] - p[0]) * d) / lq, p[1] + ((q[1] - p[1]) * d) / lq],
      B = [p[0] + ((r[0] - p[0]) * d) / lr, p[1] + ((r[1] - p[1]) * d) / lr],
      turn = Math.acos(
        Math.max(-1, Math.min(1, -((q[0] - p[0]) * (r[0] - p[0]) + (q[1] - p[1]) * (r[1] - p[1])) / (lq * lr)))
      ),
      e = Math.max(1, Math.ceil(turn / 0.16))
    for (let t = 0; t <= e; t++) {
      const u = t / e,
        v = 1 - u
      put([v * v * A[0] + 2 * u * v * p[0] + u * u * B[0], v * v * A[1] + 2 * u * v * p[1] + u * u * B[1]])
    }
  }
  if (ring && o.length) o.push(o[0])
  return o
}
// the class picture of a tile of the outer world, 1 m a pixel, from 4 m outside its corner
const cls = (t) =>
  (t.cls ||= createImageBitmap(new Blob([t.sec.CLAS]), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    resizeWidth: 264,
    resizeHeight: 264,
    resizeQuality: 'medium'
  }))
export class Kerbs {
  constructor(W, scene) {
    this.W = W
    W.lift = (x, z) => this.lift(x, z)
    this.scene = scene
    this.c = new Map()
    this.busy = 0
    this.idle = false
    this.t = 0
    this.lods = scene.children.filter((o) => o.isLOD)
    // where people cross: ways on foot, by squares of 16 m
    this.g = new Map()
    for (const w of W.meta.walk)
      for (let i = 0; i + 3 < w.p.length; i += 2) {
        const s = w.p.slice(i, i + 4),
          a = [Math.min(s[0], s[2]) - 2, Math.max(s[0], s[2]) + 2, Math.min(s[1], s[3]) - 2, Math.max(s[1], s[3]) + 2]
        for (let u = Math.floor(a[0] / 16); u <= Math.floor(a[1] / 16); u++)
          for (let v = Math.floor(a[2] / 16); v <= Math.floor(a[3] / 16); v++) {
            const k = u * 4096 + v
            ;(this.g.get(k) || this.g.set(k, []).get(k)).push(s)
          }
      }
    this.wear = QUAL.low ? null : new StreetWear(W)
    this.dv = fetch(import.meta.env.BASE_URL + 'data/drives.json')
      .then((r) => r.json())
      .then((L) => {
        for (const [x, z] of L)
          for (let u = Math.floor((x - 6) / 16); u <= Math.floor((x + 6) / 16); u++)
            for (let v = Math.floor((z - 6) / 16); v <= Math.floor((z + 6) / 16); v++) {
              const k = u * 4096 + v
              ;(this.g.get(k) || this.g.set(k, []).get(k)).push([x, z])
            }
      })
      .catch(() => {}) // drives cross the pavement over a lowered kerb
    this.stone = patch(
      new THREE.MeshStandardMaterial({
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2
      }),
      {
        vd: 'attribute vec2 aK; varying vec2 vK;',
        vb: 'vK=aK;',
        fd: patina + 'varying vec2 vK;',
        fm: `float w=max(fwidth(vK.x),1e-4),a=texture2D(tW,vW.xz*.9+vW.y).b,b=texture2D(tW,vW.xz*3.1+vW.y*2.).b,g=texture2D(tW,vW.xz*.05).a,st=floor(vK.x),h=mix(.5,h1(st*1.7),smoothstep(.6,.2,w)),j=min(1.,.02/w)*(1.-smoothstep(.007,.007+w,abs(fract(vK.x)-.5)*-1.+.5));
 if(vK.y<-.5&&-vK.y-1.>.07+.34*a*b+.20*g) discard; vec3 c=mix(vec3(.124,.120,.114),vec3(.198,.190,.180),h*.65+g*.35)*(.60+.40*a+.44*b); c*=1.-.62*j;
 // Splash marks on the lower face and chipped granite beside the joints.
 // vK.x follows the kerb in metres. Negative heights belong to loose gravel.
 if(vK.y>=0. && w<.07){
   float wear=age(.65*h+.35*g)*(1.-uSnow)*(1.-uWet)*(1.-smoothstep(.012,.07,w));
   float toe=1.-smoothstep(.015,.055+.054*a,vK.y);
   float end=.5-abs(fract(vK.x)-.5);
   float chip=(1.-smoothstep(.008,.025+.046*a,end))*(1.-j);
   c=roadDust(c,.18*wear*toe);
   c*=1.+wear*(chip*(smoothstep(.34,.64,b)-.56)-.26*toe*(1.-a));
 }
 // The exposed shoulder catches light between the dark face and the flat top.
 float shoulder = 4.*clamp(gN.y,0.,1.)*(1.-clamp(gN.y,0.,1.))*smoothstep(.055,.085,vK.y);
 c*=1.+.22*shoulder; c=mix(c,vec3(.082,.075,.066),smoothstep(.060,-.015,vK.y)*.7); if(vK.y<-.5) c=vec3(.088,.080,.070)*(.7+.7*b); float wt=uWet*(1.-uSnow); c*=1.-mix(.38,.55,uNight)*wt; float sn=uSnow*smoothstep(.35,.60,gN.y*.55+a*.35+g*.2); c=mix(c,mix(vec3(.34,.31,.28),vec3(.50,.48,.46),smoothstep(.3,.7,a*.5+g*.5)) /* as grey as the ploughed snow beside it: where the stone shines through the bank it was a row of white dashes */,sn); diffuseColor.rgb=c; gR=mix(mix(.82-.12*shoulder,.3,wt),.8,sn); gE=c*lampL(vW,0.);`
      },
      'kerb'
    )
    // snow: white on the side of the footway, grey and brown towards the wheels
    this.snow = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      {
        vd: 'attribute vec2 aK; varying vec2 vK;',
        vb: 'vK=aK; transformed.y-=(1.-smoothstep(.3,1.,uSnow))*1.6;',
        fd: 'varying vec2 vK;',
        fm: `float a=texture2D(tW,vW.xz*.7+vW.y*.6).b,b=texture2D(tW,vW.xz*2.9+vW.yx).b,g=texture2D(tW,vW.xz*.06).a,e_=(vK.x-.74)/.42+(1.-smoothstep(.0,.05,vK.y))*.25,h_=.5*a+.5*texture2D(tW,vW.xz*.19).b,d=smoothstep(.85,.0,vK.x+(a-.5)*.9+(h_-.5)*.8)*smoothstep(1.1,.0,vK.y+(b-.5)*.3); if(e_>.42+.55*(texture2D(tW,vW.xz*.12,2.).b-.5)+.10*(b-.5)) discard; vec3 c=mix(vec3(.80,.835,.87)*(.90+.14*a),mix(vec3(.40,.385,.37),vec3(.19,.175,.16),b),clamp(d*(.25+1.1*g*(.4+h_))+.22*smoothstep(.55,.75,h_)*b,0.,.9)); c*=.86+.24*b; diffuseColor.rgb=c; gR=.85; gN=normalize(gN+(vec3(a,b,texture2D(tW,vW.zx*1.3+vW.y).b)-.5)*.55); gE=c*lampL(vW,0.);`
      },
      'kerbsnow'
    )
  }
  // how far the pavement behind the stones lies above the ground of the maps: what stands there is drawn that much higher
  lift(x, z) {
    const m = this.W.meta,
      u = x - m.x0,
      v = z - m.z0,
      i = Math.floor(u / S),
      j = Math.floor(v / S),
      a = u - i * S,
      b = v - j * S,
      di = a < 4 ? -1 : a > S - 4 ? 1 : 0,
      dj = b < 4 ? -1 : b > S - 4 ? 1 : 0
    return kerbSample(
      this.c.get(sq(i, j))?.lf,
      a,
      b,
      di && this.c.get(sq(i + di, j))?.lf,
      dj && this.c.get(sq(i, j + dj))?.lf,
      di && dj && this.c.get(sq(i + di, j + dj))?.lf
    )
  }
  // height of the stone above the street at a place: low where people cross, 0 where there is none
  low(x, z, tx, tz, far = 0) {
    let k = 1
    for (const s of this.g.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []) {
      if (s.length < 3) {
        k = Math.min(k, Math.max(0, Math.min(1, (Math.hypot(x - s[0], z - s[1]) - 2.3) / (1.2 + far))))
        continue
      }
      const dx = s[2] - s[0],
        dz = s[3] - s[1],
        l = Math.hypot(dx, dz) || 1
      if (Math.abs(dx * tx + dz * tz) / l > 0.75) continue
      const t = Math.max(-0.6 / l, Math.min(1 + 0.6 / l, ((x - s[0]) * dx + (z - s[1]) * dz) / (l * l))),
        d = Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t)
      k = Math.min(k, Math.max(0, Math.min(1, (d - 1.5) / (1.1 + far))))
    }
    return k
  }
  async make(i, j, o) {
    await this.dv
    const { W } = this,
      m = W.meta,
      gm = W.maps,
      x0 = m.x0 + i * S,
      z0 = m.z0 + j * S,
      ti = Math.floor(i / 12),
      tj = Math.floor(j / 12),
      Tl = mid(i, j) ? null : W.outer?.at(x0 + 32, z0 + 32) || {},
      b = Tl ? 0 : await gm.blob?.[tj * 5 + ti]
    if (Tl ? !Tl.sec?.CLAS : !b || ti > 4 || tj > 3) return
    o.t = Tl
    const bmp = Tl
      ? await cls(Tl)
      : await (this.bm?.k === tj * 5 + ti
          ? this.bm.p
          : (this.bm = {
              k: tj * 5 + ti,
              p: createImageBitmap(b, {
                colorSpaceConversion: 'none',
                premultiplyAlpha: 'none',
                resizeWidth: 768,
                resizeHeight: 768,
                resizeQuality: 'medium'
              })
            }).p)
    cx.clearRect(0, 0, N, N)
    const ox = Tl ? 0 : (i % 12) * S - M,
      oz = Tl ? 0 : (j % 12) * S - M
    if (Tl) cx.drawImage(bmp, Tl.x0 - 4 - x0 + M, Tl.z0 - 4 - z0 + M)
    else cx.drawImage(bmp, -ox, -oz)
    const D = cx.getImageData(0, 0, N, N).data,
      F = new Float32Array(N * N),
      T = new Float32Array(N * N),
      G = new Float32Array(N * N)
    let any = false,
      lawn = false
    for (let k = 0; k < N * N; k++) {
      F[k] = D[k * 4] / 255
      G[k] = D[k * 4 + 2]
      if (F[k] > 0.5) any = true
      if (G[k] > 150) lawn = true
    }
    if (lawn) o.g = Uint8Array.from(G)
    if (!any && !this.near(x0, z0)) return
    // beyond the edge of the map picture the last row goes on
    for (let v = 0; v < N; v++)
      for (let u = 0; u < N; u++) {
        const a = Math.max(0, -ox, Math.min(u, 767 - ox)),
          c = Math.max(0, -oz, Math.min(v, 767 - oz))
        if (a !== u || c !== v) F[v * N + u] = F[c * N + a]
      }
    for (const [A, B, q] of [
      [F, T, 1],
      [T, F, N]
    ])
      for (let k = 0; k < N * N; k++) {
        const a = k - q,
          c = k + q
        B[k] = ((A[a] ?? A[k]) + 4 * A[k] + (A[c] ?? A[k])) / 6
      } // the same cubic filter as in the shader
    // lines of value .5 through the pixel centres, the street on the left hand
    const nx = new Map(),
      P = new Map(),
      id = (u, v, h) => {
        const k = (v * N + u) * 2 + h
        if (!P.has(k)) {
          const a = F[v * N + u],
            c = h ? F[(v + 1) * N + u] : F[v * N + u + 1],
            t = (0.5 - a) / (c - a)
          P.set(k, h ? [u, v + t] : [u + t, v])
        }
        return k
      }
    for (let v = 0; v < N - 1; v++)
      for (let u = 0; u < N - 1; u++) {
        const a = F[v * N + u] > 0.5,
          b = F[v * N + u + 1] > 0.5,
          c = F[(v + 1) * N + u + 1] > 0.5,
          d = F[(v + 1) * N + u] > 0.5
        if (a === b && b === c && c === d) continue
        const t = () => id(u, v, 0),
          r = () => id(u + 1, v, 1),
          l = () => id(u, v, 1),
          w = () => id(u, v + 1, 0),
          E = []
        if (a && !b) E.push([1, t])
        if (!a && b) E.push([0, t])
        if (b && !c) E.push([1, r])
        if (!b && c) E.push([0, r])
        if (c && !d) E.push([1, w])
        if (!c && d) E.push([0, w])
        if (d && !a) E.push([1, l])
        if (!d && a) E.push([0, l])
        for (let q = 0; q < E.length; q++)
          if (E[q][0]) {
            const f = E[(q + 1) % E.length]
            nx.set(E[q][1](), f[1]())
          }
      }
    const side = (u, v) => {
      u = Math.max(0, Math.min(N - 1.01, u))
      v = Math.max(0, Math.min(N - 1.01, v))
      const i = u | 0,
        j = v | 0,
        a = u - i,
        b = v - j,
        k = j * N + i
      return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + N] * (1 - a) + F[k + N + 1] * a) * b
    } // more street on which side? also right on islands narrower than two steps
    const st = new Set(nx.values()),
      used = new Set(),
      L = [],
      walk = (k) => {
        const a = []
        while (k !== undefined && !used.has(k)) {
          used.add(k)
          a.push(P.get(k))
          k = nx.get(k)
        }
        return [a, k]
      }
    for (const k of nx.keys()) if (!st.has(k)) L.push([walk(k)[0], false])
    for (const k of nx.keys()) if (!used.has(k)) L.push([walk(k)[0], true])
    this.banks(x0, z0, L)
    const dr = []
    const K = { P: [], N: [], K: [], I: [], D: [] },
      E = { P: [], N: [], I: [], D: [] },
      Z = { P: [], N: [], K: [], I: [] }
    if (this.wear) {
      const at = (x, z) => {
        const u = Math.floor(x - x0 + M),
          v = Math.floor(z - z0 + M),
          k = (v * N + u) * 4
        return D[k] > 150 ? 0 : D[k + 1] > 150 ? 1 : D[k + 2] > 120 ? 2 : D[k] + D[k + 1] + D[k + 2] < 60 ? 3 : 4
      }
      for (const v of this.wear.rows(o.k, at, (x, z) => this.red(x, z) || this.rail(x, z))) dr.push(v)
    }
    const step = slice(2.5)
    for (let [a, ring, tr] of L) {
      await step()
      if (a.length < 5 || (ring && a.length < 10)) continue
      const Q = clean(a, ring)
      if (Q.length < 3) continue
      const station = (p, k) => {
        const q = Q[k - 1] || p,
          r = Q[k + 1] || p
        let tx = r[0] - q[0],
          tz = r[1] - q[1]
        const l = Math.hypot(tx, tz) || 1
        tx /= l
        tz /= l
        const sg = tr || side(p[0] + tz * 0.8, p[1] - tx * 0.8) > side(p[0] - tz * 0.8, p[1] + tx * 0.8) ? -1 : 1
        return { tx, tz, sg, n: [tz * sg, -tx * sg] }
      }
      // Look beyond the 64 m square before culling. Otherwise each square
      // would lower its end of a continuous kerb into the road.
      const stations = o.t && !tr && !(ring && Q.length < 70) ? Q.map(station) : null
      const paved = stations?.map(({ n }, k) => {
        const p = Q[k]
        for (const q of [0.9, 1.5, 2.2]) {
          const u = Math.round(p[0] + n[0] * q),
            v = Math.round(p[1] + n[1] * q)
          if (u < 0 || v < 0 || u >= N || v >= N || !D[(v * N + u) * 4 + 3]) return null
          if (D[(v * N + u) * 4 + 1] > 110) return true
        }
        return false
      })
      const scales = stations && !ring ? kerbEnds(Q, paved) : null
      let s = 0,
        prev = null
      const run = [],
        ends = () => {
          const a = run[0]?.[1],
            b = run.at(-1)?.[1]
          if (!ring || run.length < Q.length)
            for (const [z, q] of run) {
              const t = Math.min(1, (q - a) / 3, (b - q) / 3)
              if (t < 1) for (let i = 0; i < 8; i++) Z.P[(z + i) * 3 + 1] -= Z.b[z + i] * (1 - t * t * (3 - 2 * t))
            }
          run.length = 0
        }
      for (let k = 0; k < Q.length; k++) {
        if (k % 10 === 9) await step()
        const p = Q[k],
          q = Q[k - 1] || p,
          { tx, tz, sg, n } = stations?.[k] ?? station(p, k)
        if (k) s += Math.hypot(p[0] - q[0], p[1] - q[1])
        const x = x0 - M + p[0] + 0.5,
          z = z0 - M + p[1] + 0.5,
          out = x < x0 - 0.6 || x > x0 + S + 0.6 || z < z0 - 0.6 || z > z0 + S + 0.6
        const h = W.height(x, z),
          bad =
            out ||
            (tr
              ? Math.abs(W.ground(x, z) - W.ground(x + n[0] * 1.2, z + n[1] * 1.2)) > 0.12
              : Math.abs(W.ground(x, z) - h) > 0.12) ||
            W.house(x + n[0] * 0.3, z + n[1] * 0.3) ||
            (tr
              ? !!W.tramway.on(x, z, 2) || this.rail(x, z) || this.rail(x + n[0], z + n[1])
              : this.red(x, z) || this.rail(x, z))
        if (bad) {
          prev = null
          ends()
          continue
        }
        const st = !paved || paved[k],
          taper = scales && st ? scales[k] : 1,
          f = this.low(x, z, tx, tz),
          y = H0 * (0.16 + 0.84 * f),
          at = (u, v) => {
            const X = x + n[0] * u,
              Y = z + n[1] * u
            return [X, (tr ? W.ground(X, Y) : W.height(X, Y)) + v, Y]
          },
          // A quarter-circle on the granite nose. Shrink the radius at
          // lowered crossings, leaving the full paving height unchanged.
          radius = Math.min(0.026, y * 0.62),
          C = [
            [-0.34, 0.006, -2],
            [0, 0.012, -1],
            [0, 0.003, 0.003],
            [0, y - radius, y - radius],
            [radius * (1 - Math.SQRT1_2), y - radius * (1 - Math.SQRT1_2), y - radius * (1 - Math.SQRT1_2)],
            [radius, y, y],
            [0.135, y, y],
            [0.135, -0.05, 0.05]
          ],
          cur = {
            q: Math.floor((s + 9) / 26),
            k: K.P.length / 3,
            e: E.P.length / 3,
            z: Z.P.length / 3,
            st,
            taper,
            w: (tr ? f : this.low(x, z, tx, tz, 2.6)) > 0.08
          }
        if (!tr)
          for (const [e, [u, v, c]] of C.entries()) {
            const lift = v > 0 ? v * taper : v,
              front = f * taper * (e === 2 || e === 3 ? 1 : e === 4 ? Math.SQRT1_2 : 0)
            K.D.push(lift)
            K.P.push(...at(u, lift))
            K.N.push(
              ...(e === 7
                ? [n[0], 0.3, n[1]]
                : [-n[0] * front, Math.max(0.05, Math.sqrt(1 - front * front)), -n[1] * front])
            )
            K.K.push(s, e > 1 ? c + 0.07 * (1 - f) : c)
          }
        const e = 0.5,
          gx = (W.height(x - e, z) - W.height(x + e, z)) / (2 * e),
          gz = (W.height(x, z - e) - W.height(x, z + e)) / (2 * e)
        let na = 0
        for (let t = 0.6; !tr && t < 5.7; t += 0.3) {
          const u = Math.round(p[0] + n[0] * t),
            v = Math.round(p[1] + n[1] * t)
          if (u >= 0 && v >= 0 && u < N && v < N && F[v * N + u] > 0.5) {
            na = t / 2 + 0.12
            break
          }
        } // a narrow island is flat from kerb to kerb
        if (!tr)
          for (const [u, v] of na
            ? [
                [0.118, y - 0.004],
                [0.118 + (na - 0.118) * 0.3, y],
                [0.118 + (na - 0.118) * 0.7, y],
                [na, y]
              ]
            : [
                [0.118, y - 0.004],
                [0.55, y * 0.72],
                [1.15, y * 0.25],
                [1.7, -0.03]
              ]) {
            const lift = v > 0 ? v * taper : v
            E.D.push(lift)
            E.P.push(...at(u, lift))
            E.N.push(gx, 1, gz)
          }
        // the snow bank: a soft ridge thrown up by the plough, now and then a rounded heap; it runs out where a path or a drive crosses
        const r1 = ns(x * 0.22 + 7, z * 0.22),
          r2 = ns(x * 0.07, z * 0.07 + 40),
          fs = tr ? f : this.low(x, z, tx, tz, 2.6),
          hp = Math.max(0, r2 - 0.6) * 1.1,
          sh = fs * fs * (3 - 2 * fs) * (0.15 + 0.17 * r1 + hp * (0.6 + 0.4 * r1)),
          sw = 0.85 + 0.35 * r1 + hp * 0.9
        for (const [u, v] of [
          [-0.18, -0.05],
          [-0.02, 0.22],
          [0.15, 0.62],
          [0.34, 0.92],
          [0.52, 1],
          [0.72, 0.8],
          [0.93, 0.4],
          [1.16, -0.05]
        ]) {
          const jx = u > 0.8 ? (ns(x * 0.8, z * 0.8 + 9) - 0.5) * 0.4 : (rnd(x * 3 + u * 9, z) - 0.5) * 0.05,
            hh = v > 0 ? Math.max(sh * v * (0.95 + 0.1 * rnd(x, z * 3 + u * 7)), !tr && u < 0.3 ? y + 0.03 : 0) : v
          Z.P.push(...at(-0.05 + (u + jx) * sw, hh))
          ;(Z.b ||= []).push(v > 0 ? hh + 0.05 : 0)
          const q = Math.max(-1, Math.min(1, (u - 0.5) * 1.7)) * Math.min(1, sh * 2.6)
          Z.N.push(n[0] * q, 0.85, n[1] * q)
          Z.K.push(u, sh * Math.max(0, v))
        }
        run.push([cur.z, s])
        if (!tr && st) {
          if (prev && prev.q !== cur.q && f > 0.9 && taper > 0)
            dr.push(x - n[0] * 0.27, z - n[1] * 0.27, Math.atan2(tz, tx), 8, 0.46, 0.4, NaN, 0, 0, 0)
          if (this.wear && k % 2 && ns(x * 0.05 + 3, z * 0.05) * 0.75 + rnd(x, z) * 0.5 > 0.45)
            dr.push(x - n[0] * 0.33, z - n[1] * 0.33, Math.atan2(tz * sg, tx * sg), 13, 2.4, 0.6, NaN, 0, 0, 0)
        }
        if (prev) {
          const quad = (I, a, b, m) => {
            for (let q = 0; q < m - 1; q++)
              sg < 0
                ? I.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1)
                : I.push(a + q, b + q, a + q + 1, b + q, b + q + 1, a + q + 1)
          }
          if (!tr && st && prev.st && (taper > 0 || prev.taper > 0)) {
            quad(K.I, prev.k, cur.k, 2)
            quad(K.I, prev.k + 2, cur.k + 2, 6)
            quad(E.I, prev.e, cur.e, 4)
          }
          if (prev.w || cur.w) quad(Z.I, prev.z, cur.z, 8)
        }
        prev = cur
      }
      ends()
    }
    if (!(K.I.length || Z.I.length) || !this.c.has(o.k)) return
    if (K.I.length) {
      // Wheel contact uses the same offsets as the stones and paving, even
      // on islands. The terrain cuts leave those interpolated offsets intact.
      const grid = kerbGrid(x0, z0, K, E)
      await step()
      fitKerb(W, K)
      await step()
      fitKerb(W, E)
      if (this.c.get(o.k) !== o) return
      o.lf = grid
    }
    if (dr.length) W.marks?.put(o.k, new Float32Array(dr))
    const geo = (g) => {
      const G = new THREE.BufferGeometry()
      G.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3))
      G.setAttribute('normal', new THREE.Float32BufferAttribute(g.N, 3))
      if (g.K) G.setAttribute('aK', new THREE.Float32BufferAttribute(g.K, 2))
      G.setIndex(g.I)
      G.computeBoundingSphere()
      return G
    }
    const lod = this.lods.find(
      (q) =>
        x0 + 32 >= q.position.x - 128 &&
        x0 + 32 < q.position.x + 128 &&
        z0 + 32 >= q.position.z - 128 &&
        z0 + 32 < q.position.z + 128
    )
    const add = (g, mat, name) => {
      const q = new THREE.Mesh(name === 'kerb edge' ? short(geo(g)) : geo(g), mat)
      q.receiveShadow = true
      q.matrixAutoUpdate = false
      q.name = name
      this.scene.add(q)
      return q
    }
    o.m = K.I.length
      ? [
          add(K, this.stone, 'kerbs'),
          add(
            E,
            Tl ? W.outer.groundEdge : lod.levels[0].object.material.userData.edge || lod.levels[0].object.material,
            'kerb edge'
          )
        ]
      : []
    if (Z.I.length) {
      o.s = add(Z, this.snow, 'snow banks')
      o.s.castShadow = !QUAL.low
      o.s.visible = U.uSnow.value > 0.3
    }
  }
  // the snow of the tram street lies outside the rails, where no platform is: lines beside the tracks, to their right
  near(x0, z0) {
    const q = RED[0]
    for (let i = 1; i + 3 < q.length; i += 2)
      if (
        Math.min(q[i], q[i + 2]) < x0 + S + 8 &&
        Math.max(q[i], q[i + 2]) > x0 - 8 &&
        Math.min(q[i + 1], q[i + 3]) < z0 + S + 8 &&
        Math.max(q[i + 1], q[i + 3]) > z0 - 8
      )
        return true
    return false
  }
  banks(x0, z0, L) {
    if (!this.near(x0, z0)) return
    for (const k of ['1W', '1E']) {
      const w = this.W.tramway.ways[k]
      let a = []
      const end = () => {
        if (a.length > 5) L.push([a, false, true])
        a = []
      }
      for (let i = w.i0; i < w.i1; i++) {
        const x = w.X[i] - w.DZ[i] * 3.0,
          z = w.Z[i] + w.DX[i] * 3.0
        if (x > x0 - 3 && x < x0 + S + 3 && z > z0 - 3 && z < z0 + S + 3 && this.red(x, z))
          a.push([x - x0 + M - 0.5, z - z0 + M - 0.5])
        else end()
      }
      end()
    }
  }
  // no kerbs on the paved tram street and across rails
  red(x, z) {
    if (Math.abs(x + 70) < 62 && Math.abs(z - 105) < 52) return true
    for (const p of RED)
      for (let i = 1; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i],
          dz = p[i + 3] - p[i + 1],
          t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz)))
        if (Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) < p[0] + 0.6) return true
      }
    return false
  }
  rail(x, z) {
    if (!this.rg) {
      this.rg = new Set()
      for (const w of Object.values(this.W.tramway.ways))
        for (let i = w.i0; i <= w.i1; i++)
          for (const a of [-1.2, 0, 1.2])
            for (const b of [-1.2, 0, 1.2]) this.rg.add(Math.floor(w.X[i] + a) * 8192 + Math.floor(w.Z[i] + b))
    }
    return (
      this.rg.has(Math.floor(x) * 8192 + Math.floor(z)) ||
      (!!this.W.outer && !this.W.core(x, z) && this.W.outer.tracks.rail(x, z))
    )
  }
  // blades of grass on the lawns round the eye, a jittered grid that moves along with it
  blades() {
    const P = [],
      K = [],
      Q = [],
      n = 7
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        r = 0.02 + 0.085 * rnd(i, 3),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        b = a * 1.7 + i,
        w = 0.003,
        h = 0.026 + 0.03 * rnd(i, 9),
        lx = Math.cos(a) * h * (0.35 + 0.7 * rnd(i, 5)),
        lz = Math.sin(a) * h * (0.35 + 0.7 * rnd(i, 7)),
        c = Math.cos(b) * w,
        s = Math.sin(b) * w
      P.push(x - c, 0, z - s, x + c, 0, z + s, x + lx, h, z + lz)
      K.push(0, 0, 1)
      Q.push(x, z, -1, x, z, 1, x + lx, z + lz, 0)
    }
    const G = new THREE.InstancedBufferGeometry(),
      m = QUAL.low ? 2600 : 16000
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    G.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3
      )
    )
    G.setAttribute('aH', new THREE.Float32BufferAttribute(K, 1))
    G.setAttribute('aB', new THREE.Float32BufferAttribute(Q, 3))
    /* foot of the blade, side */ this.gi = new THREE.InstancedBufferAttribute(new Float32Array(m * 4), 4)
    this.gi.setUsage(THREE.DynamicDrawUsage)
    G.setAttribute('aI', this.gi)
    G.instanceCount = 0
    const R = (this.gR = QUAL.low ? 8 : 11)
    this.gs = QUAL.low ? 0.27 : 0.155
    this.gp = new THREE.Vector3(1e9, 0, 0)
    const M = patch(
      new THREE.MeshStandardMaterial({
        roughness: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false /* the shading of corners (N8AO, half size) made blades as thin as a hair black: it now sees the ground below them */
      }),
      {
        vd: 'attribute vec4 aI; attribute float aH; attribute vec3 aB; varying vec2 vG;',
        vb: `{ float r_=fract(aI.w)*6.2832,k_=floor(aI.w)*.01,f_=smoothstep(${R.toFixed(1)},${(R * 0.55).toFixed(1)},distance(aI.xz,cameraPosition.xz)); transformed=vec3(cos(r_)*aB.x-sin(r_)*aB.y,position.y,sin(r_)*aB.x+cos(r_)*aB.y)*k_*vec3(1.,f_,1.); { vec2 e_=aI.xz-cameraPosition.xz; float d_=length(e_); transformed.xz+=vec2(-e_.y,e_.x)/max(d_,.01)*aB.z*max(.0030*k_,d_*.00058); } transformed.xz+=aH*(.006+.012*uWind)*sin(uTime*1.7+aI.xz*.9+aI.zx*.35); transformed+=aI.xyz-vec3(0.,.012*(1.-f_),0.); vG=vec2(aH,fract(aI.w*7.31)); }`,
        vp: 'vW=aI.xyz+vec3(0.,.02,0.);',
        fd: 'varying vec2 vG;' + LAWNV,
        fm: 'gN=normalize(vWN); if(gN.y<0.) gN=-gN; gN=normalize(gN*.4+vec3(0.,1.,0.)); vec3 c=mix(vec3(.060,.092,.026),vec3(.165,.228,.066),vG.x)*(.62+.62*vG.y)*lawnv_(vW.xz); c=mix(c,vec3(.23,.20,.10)*(.4+.6*vG.x),step(.88,vG.y)*.7); diffuseColor.rgb=c*(1.-.2*uWet); gR=.9; gE=diffuseColor.rgb*lampL(vW,0.);'
      },
      'lawnblades'
    )
    const q = (this.grass = new THREE.Mesh(G, M))
    q.frustumCulled = false
    q.receiveShadow = true
    q.name = 'lawn blades'
    q.renderOrder = 2
    /* after everything solid */ q.matrixAutoUpdate = false
    this.scene.add(q)
  }
  mow(p) {
    if (!this.grass) this.blades()
    const on = U.uSnow.value < 0.5 && p.y - this.W.height(p.x, p.z) < 12
    this.grass.visible = on && this.grass.geometry.instanceCount > 0
    if (!on) return
    let J = this.mj
    if (!J) {
      if (Math.hypot(p.x - this.gp.x, p.z - this.gp.z) < 1.5 && this.gn === this.c.size) return
      this.gp.copy(p)
      this.gn = this.c.size
      J = this.mj = { n: 0, r: 0 }
    }
    p = this.gp // a few rows of the grid each frame, the new blades show when all are there
    const { gs, gR } = this,
      W = this.W.base || this.W,
      A = (this.gb ||= new Float32Array(this.gi.array.length)),
      m = W.meta,
      i0 = Math.floor((p.x - gR - m.x0) / S),
      i1 = Math.floor((p.x + gR - m.x0) / S),
      j0 = Math.floor((p.z - gR - m.z0) / S),
      j1 = Math.floor((p.z + gR - m.z0) / S)
    let lawn = false,
      n = J.n
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) lawn ||= !!this.c.get(sq(i, j))?.g
    const u0 = Math.floor((p.x - gR) / gs),
      v0 = Math.floor((p.z - gR) / gs),
      k = Math.ceil((2 * gR) / gs)
    const end = lawn ? Math.min(k, J.r + (QUAL.low ? 5 : 9)) : k
    if (lawn)
      for (let v = v0 + J.r; v <= v0 + end; v++)
        for (let u = u0; u <= u0 + k; u++) {
          const x = (u + 1.3 * rnd(u, v)) * gs,
            z = (v + 1.3 * rnd(v, u + 5)) * gs
          if ((x - p.x) ** 2 + (z - p.z) ** 2 > gR * gR) continue
          const i = Math.floor((x - m.x0) / S),
            j = Math.floor((z - m.z0) / S),
            g = this.c.get(sq(i, j))?.g
          if (!g) continue
          const a = Math.floor(x - m.x0 - i * S + M),
            b = Math.floor(z - m.z0 - j * S + M),
            o = b * N + a
          if (
            g[o] < 200 ||
            this.W.outer?.nature?.bald(x, z) ||
            g[o + 1] < 60 ||
            g[o - 1] < 60 ||
            g[o + N] < 60 ||
            g[o - N] < 60 ||
            n * 4 >= A.length
          )
            continue
          let y = W.height(x, z)
          const yg = W.ground(x, z)
          if (yg > y + 1.2 || this.W.bare?.(x, z)) continue
          y = Math.max(y, yg)
          A[n * 4] = x
          A[n * 4 + 1] = y
          A[n * 4 + 2] = z
          A[n * 4 + 3] = Math.floor(75 + 70 * rnd(u + 3, v)) + rnd(v, u)
          n++
        }
    J.n = n
    J.r = end + 1
    if (end < k) return
    this.mj = null
    this.gi.array.set(A.subarray(0, n * 4))
    this.grass.geometry.instanceCount = n
    this.gi.clearUpdateRanges()
    this.gi.addUpdateRange(0, n * 4)
    this.gi.needsUpdate = true
    this.grass.visible = n > 0
  }
  update(p, high) {
    this.mow(p)
    if (++this.t % DISTANCE.kerbInterval) return
    const m = this.W.meta,
      on = (this.on = high < DISTANCE.kerbHeight + (this.on && !QUAL.low ? 8 : 0)),
      sn = U.uSnow.value > 0.3,
      ci = Math.floor((p.x - m.x0) / S),
      cj = Math.floor((p.z - m.z0) / S),
      R = Math.ceil(FAR / S),
      D = (i, j) =>
        Math.hypot(
          Math.max(m.x0 + i * S - p.x, p.x - m.x0 - (i + 1) * S, 0),
          Math.max(m.z0 + j * S - p.z, p.z - m.z0 - (j + 1) * S, 0)
        )
    for (const [k, o] of this.c) {
      const d = D(o.i, o.j)
      if (o.m) {
        for (const q of o.m) q.visible = on && d < FAR
        if (o.s) o.s.visible = sn && on && d < FAR * 1.3
      }
      if (d > FAR + 90 && o.done) {
        for (const q of [...(o.m || []), o.s])
          if (q) {
            this.scene.remove(q)
            q.geometry.dispose()
          }
        this.c.delete(k)
        this.W.marks?.drop(k)
      }
    }
    // An empty worker slot can also mean a tile just finished. Only a
    // complete search with no candidates means the neighbourhood is ready.
    this.idle = !on && !this.busy
    if (this.busy || !on) return
    let b = null,
      bd = FAR + 20
    for (let j = cj - R; j <= cj + R; j++)
      for (let i = ci - R; i <= ci + R; i++) {
        if (this.c.has(sq(i, j)) || (!mid(i, j) && !this.W.outer?.at(m.x0 + i * S + 32, m.z0 + j * S + 32)?.kb))
          continue
        const d = D(i, j)
        if (d < bd) {
          bd = d
          b = [i, j]
        }
      }
    this.idle = !b
    if (b) {
      const o = { i: b[0], j: b[1], k: sq(b[0], b[1]) }
      this.c.set(o.k, o)
      this.busy = 1
      this.make(b[0], b[1], o)
        .catch((e) => console.warn('kerbs', e))
        .finally(() => {
          o.done = 1
          this.busy = 0
        })
    }
  }
}
