import * as THREE from 'three'
import { STAIRS } from './stairs.js'
import { leave } from './leave.js'
import { patch } from './shared.js'
import { SOLID, HARD, COLD } from './townlist.js'
import { GQ } from './gpuq.js'
// Everything hard that is not a building wall: railings, fences, stone walls, street furniture, trunks, boats, cars.
// One kind of piece: a box in the plan with round corners, between a lower and an upper height. A railing has no
// thickness, a post no size but its radius. The pieces lie in a grid of linked lists; asking makes no garbage.
export const RAIL = 0,
  WALL = 1,
  POST = 2,
  BOX = 3,
  LIGHT = 4,
  CAR = 5
const N = 11,
  CS = 8,
  GX = 482,
  GZ = 386,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const frame = () =>
  new Promise((r) => (document.visibilityState === 'visible' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)))
// street furniture: [kind, half width, half depth, corner radius, height, offset along the depth]
const POLE = (r, h) => [POST, 0, 0, r, h, 0],
  FURN = {
    pole: POLE(0.15, 7),
    lamp_globe: POLE(0.18, 5),
    mast: POLE(0.24, 9),
    cpole: POLE(0.2, 8),
    lamp_street: POLE(0.1, 8),
    lamp_park: POLE(0.08, 4),
    lamp_heritage: POLE(0.14, 4),
    signal0: POLE(0.09, 3.5),
    signal1: POLE(0.09, 3.5),
    pole_s: [LIGHT, 0, 0, 0.05, 3, 0],
    bench0: [BOX, 1, 0.3, 0.02, 0.85, 0],
    bench1: [BOX, 0.93, 0.36, 0.02, 0.9, 0],
    bench2: [BOX, 1.15, 0.24, 0.02, 0.7, 0],
    rack: [BOX, 1.24, 0.18, 0.02, 0.77, 0.16],
    stall_o: [BOX, 1.25, 0.45, 0.02, 2.4, 0.55],
    stall_s: [BOX, 1.25, 0.45, 0.02, 2.4, 0.55],
    planter1: [BOX, 0.36, 0.32, 0.2, 0.86, 0],
    planter2: [BOX, 0.4, 0.16, 0.02, 0.5, 0],
    planter3: [BOX, 0.56, 0.18, 0.02, 0.5, 0],
    planter_low: [BOX, 0.7, 0.75, 0.25, 0.9, 0],
    bin0: [LIGHT, 0, 0, 0.3, 1, 0],
    bin1: [LIGHT, 0.1, 0.1, 0.13, 0.9, 0],
    bike0: [LIGHT, 0.04, 0.72, 0.12, 1, 0],
    bike1: [LIGHT, 0.04, 0.72, 0.12, 1, 0],
    bike2: [LIGHT, 0.04, 0.72, 0.12, 1, 0],
    motorcycle: [LIGHT, 0.12, 0.8, 0.185, 1.24, 0],
    scooter: [LIGHT, 0.02, 0.45, 0.1, 1.1, 0],
    parasol_b: [LIGHT, 0, 0, 0.12, 2.7, 0],
    parasol_c: [LIGHT, 0, 0, 0.12, 2.7, 0],
    terrace: [LIGHT, 0.24, 0.7, 0.1, 0.85, 0],
    ship_a: [BOX, 2.85, 13.9, 0.4, 5, 0],
    ship_b: [BOX, 2.35, 12.9, 0.35, 5, 0],
    ship_c: [BOX, 3.1, 15.4, 0.4, 5, 0],
    ship_d: [BOX, 2.75, 14.2, 0.4, 5, 0],
    boat0: [BOX, 0.4, 1.9, 0.3, 0.9, 0],
    boat1: [BOX, 0.4, 1.8, 0.3, 0.9, 0],
    boat2: [BOX, 0.7, 3.2, 0.4, 2.2, 0],
    lk_open: [BOX, 0.55, 2.2, 0.4, 1.1, 0],
    lk_day: [BOX, 0.7, 2.7, 0.4, 1.5, 0],
    lk_yacht: [BOX, 0.9, 4, 0.5, 2, 0],
    lk_yacht2: [BOX, 0.75, 3.2, 0.4, 2, 0],
    bus: [BOX, 1.25, 6.6, 0.1, 3.1, 0],
    kiosk_a: [BOX, 2.8, 1.8, 0.05, 3, 0],
    kiosk_b: [BOX, 3, 1.7, 0.05, 3, 0],
    kiosk_c: [BOX, 2.5, 1.6, 0.05, 3, 0],
    kiosk_d: [BOX, 2.7, 1.7, 0.05, 3, 0],
    van_a: [BOX, 2.3, 1.05, 0.05, 2.6, 0],
    van_b: [BOX, 2.3, 1.05, 0.05, 2.6, 0],
    tent_a: [BOX, 2.4, 0.5, 0.05, 0.95, 1.75],
    tent_b: [BOX, 1.8, 0.5, 0.05, 0.95, 0.95],
    tent_c: [BOX, 1.8, 0.5, 0.05, 0.95, 0.95],
    tent_d: [BOX, 1.4, 0.5, 0.05, 0.95, 0.85],
    tub: POLE(0.75, 0.7),
    ...SOLID
  }
// outdoor steps that belong to the hand-built models: x, z, turn, half width, half depth, corner radius, lower and upper height
const FRONT = [[-147.77, 53.55, 1.7147, 5.83, 1.82, 0.02, 88.6, 90.6]] // town hall
const pip = (p, x, z) => {
  let c = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}

// The way through a building, seen from outside: one plate per gateway whose shader follows the eye ray into a corridor,
// with daylight at the far end when the passage is straight and a warm ceiling lamp at night.
const gateways = (L) => {
  const P = [],
    N = [],
    G = [],
    T = [],
    I = []
  for (const g of L) {
    const o = P.length / 3
    for (const [s, y] of [
      [-1, -0.6],
      [1, -0.6],
      [1, g.H],
      [-1, g.H]
    ]) {
      P.push(g.e[0] + g.rx * g.w * s + g.ox * 0.08, g.y + y, g.e[1] + g.rz * g.w * s + g.oz * 0.08)
      N.push(g.ox, 0, g.oz)
      G.push(g.w * s, y, g.w, g.D)
      T.push(g.rx, g.rz, g.H, g.open)
    }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  const q = new THREE.BufferGeometry()
  for (const [n, a, k] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['aG', G, 4],
    ['aT', T, 4]
  ])
    q.setAttribute(n, new THREE.Float32BufferAttribute(a, k))
  q.setIndex(I)
  const m = patch(
    new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    {
      vd: 'attribute vec4 aG,aT; varying vec4 vG,vT;',
      vb: 'vG=aG; vT=aT;',
      fd: 'varying vec4 vG,vT;',
      fm: `vec3 rd=normalize(vW-cameraPosition),gn=normalize(vWN),ro=vec3(vG.x,max(vG.y,.002),0.),q=vec3(rd.x*vT.x+rd.z*vT.y,rd.y,max(-dot(rd,gn),.001)); float gw=vG.z,gd=vG.w,gh=vT.z;
      q.x=abs(q.x)<1e-4?1e-4:q.x; q.y=abs(q.y)<1e-4?1e-4:q.y; vec3 tt=vec3((sign(q.x)*gw-ro.x)/q.x,((q.y>0.?gh:0.)-ro.y)/q.y,gd/q.z); float th=min(tt.x,min(tt.y,tt.z)); vec3 hp=ro+q*th; float lit=exp(-hp.z*.42)+vT.w*.75*exp(-(gd-hp.z)*.5); vec3 al;
      if(tt.z<=th){ float fr=step(gw*.93,abs(hp.x))+step(gh*.95,hp.y); al=mix(vec3(.62,.64,.64)*smoothstep(-.6,2.4,hp.y),vec3(.3),min(fr,1.))*mix(.12,1.,vT.w); lit=1.; }
      else if(tt.y<=th){ vec2 j=abs(fract(vec2(hp.x,hp.z)/.6)-.5); al=q.y>0.?vec3(.42,.41,.39):vec3(.27,.265,.255)*(1.-.25*smoothstep(.47,.495,max(j.x,j.y))); lit*=smoothstep(-.1,.7,gw-abs(hp.x))*.8+.2; }
      else { al=mix(vec3(.26,.24,.22),vec3(.5,.47,.42),step(1.05,hp.y)); lit*=(smoothstep(-.2,.7,hp.y)*smoothstep(-.2,.8,gh-hp.y))*.75+.25; }
      lit*=.35+.65*smoothstep(0.,.35,min(gw-abs(ro.x),gh-ro.y)+hp.z*.5); diffuseColor.rgb=al*(lit*.85+.015);
      float lz=mod(hp.z,5.)-2.5; vec3 ld=vec3(hp.x,gh-.1-hp.y,lz); float gl=.9/(.5+dot(ld,ld)); gE=al*vec3(1.,.74,.45)*gl*uNight*(tt.z<=th?.15:1.); gR=.95; gM=0.;`
    },
    'gateway'
  )
  const o = new THREE.Mesh(q, m)
  o.name = 'gateways'
  o.receiveShadow = true
  o.frustumCulled = false
  return o
}

export const tall = (t) => (t?.bus ? 3.1 : t?.q?.dims_m?.[1] || 1.5)

// is the wall s closer to a point than r?
const nearer = (s, x, z, r) => {
  const dx = s[2] - s[0],
    dz = s[3] - s[1],
    t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
    u = x - s[0] - dx * t,
    v = z - s[1] - dz * t
  return u * u + v * v < r * r
}
export class Solids {
  constructor(W, scene) {
    Object.assign(this, {
      W,
      scene,
      n: 0,
      ne: 0,
      st: 0,
      state: 'waiting',
      info: {},
      x0: W.meta.x0 - CS,
      z0: W.meta.z0 - CS,
      wedged: false,
      last: -1,
      nx: 0,
      nz: 0,
      pen: 0
    })
    this.head = new Int32Array(GX * GZ).fill(-1)
    this.grow(1 << 15, 1 << 16)
    this.buf = new Int32Array(1024)
    this.q = { x: 0, z: 0 }
    this.ref = []
  }
  grow(n, e) {
    const up = (T, k, o) => {
      const a = new T(k)
      if (o) a.set(o)
      return a
    }
    if (n) {
      this.D = up(Float32Array, n * N, this.D)
      this.K = up(Uint8Array, n, this.K)
      this.mark = up(Int32Array, n, this.mark)
    }
    if (e) {
      this.item = up(Int32Array, e, this.item)
      this.next = up(Int32Array, e, this.next)
    }
  }
  // a: turn like the models (0 = width along x), sl: rise per metre along the width
  add(k, x, z, a, hx, hz, r, y0, y1, sl = 0, ref = null) {
    const i = this.fi?.length ? this.fi.pop() : (this.n === this.K.length && this.grow(this.n * 2, 0), this.n++),
      c = Math.cos(a),
      s = Math.sin(a),
      D = this.D,
      o = i * N
    D[o] = x
    D[o + 1] = z
    D[o + 2] = c
    D[o + 3] = s
    D[o + 4] = hx
    D[o + 5] = hz
    D[o + 6] = r
    D[o + 7] = y0
    D[o + 8] = y1
    D[o + 9] = sl
    this.K[i] = k
    if (ref && (ref.P || ref.hd)) this.seasonal(ref, !!this.cold)
    this.ref[i] = ref || undefined
    this.reach(i, (g) => this.link(i, g))
    this.log?.push(i)
    return i
  }
  // the grid wraps round every 3.9 x 3.1 km: it also holds what stands on the tiles of the outer world (outer/things.js), which goes again with drop()
  cells(x, z, ex, ez, f) {
    for (let j = Math.floor((z - ez - this.z0) / CS), j1 = Math.floor((z + ez - this.z0) / CS); j <= j1; j++)
      for (let i = Math.floor((x - ex - this.x0) / CS), i1 = Math.floor((x + ex - this.x0) / CS); i <= i1; i++)
        f((((j % GZ) + GZ) % GZ) * GX + (((i % GX) + GX) % GX))
  }
  link(i, g) {
    let e = this.fe?.pop()
    if (e === undefined) {
      if (this.ne === this.item.length) this.grow(0, this.ne * 2)
      e = this.ne++
    }
    this.item[e] = i
    this.next[e] = this.head[g]
    this.head[g] = e
  }
  reach(i, f) {
    const D = this.D,
      o = i * N,
      c = Math.abs(D[o + 2]),
      s = Math.abs(D[o + 3]),
      hx = D[o + 4],
      hz = D[o + 5],
      r = D[o + 6]
    this.cells(D[o], D[o + 1], c * hx + s * hz + r, s * hx + c * hz + r, f)
  } // the squares of a piece, from its stored numbers: the same for coming and going
  drop(i) {
    const D = this.D,
      o = i * N
    this.reach(i, (g) => {
      let p = -1
      for (let e = this.head[g]; e >= 0; p = e, e = this.next[e])
        if (this.item[e] === i) {
          if (p < 0) this.head[g] = this.next[e]
          else this.next[p] = this.next[e]
          ;(this.fe ||= []).push(e)
          break
        }
    })
    D[o + 8] = -1e9
    this.ref[i] = undefined
    ;(this.fi ||= []).push(i)
  }
  has(k) {
    return !!FURN[k]
  }
  // a thin wall between two points, with the lower and the upper height at both
  line(k, ax, az, bx, bz, ya, yb, ta, tb, r = 0.04) {
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 0.06) return -1
    return this.add(
      k,
      (ax + bx) / 2,
      (az + bz) / 2,
      Math.atan2(az - bz, bx - ax),
      l / 2,
      0,
      r,
      (ya + yb) / 2,
      (ta + tb) / 2,
      (tb - ta) / l
    )
  }
  near(x, z, R) {
    const j0 = Math.floor((z - R - this.z0) / CS),
      j1 = Math.floor((z + R - this.z0) / CS),
      i0 = Math.floor((x - R - this.x0) / CS),
      i1 = Math.floor((x + R - this.x0) / CS),
      st = ++this.st
    let n = 0
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        for (let e = this.head[(((j % GZ) + GZ) % GZ) * GX + (((i % GX) + GX) % GX)]; e >= 0; e = this.next[e]) {
          const k = this.item[e]
          if (this.mark[k] !== st && n < 1024) {
            this.mark[k] = st
            this.buf[n++] = k
          }
        }
    return n
  }
  // one piece against a round body: how deep (0 = apart) and which way out (this.nx, this.nz)
  touch(D, o, x, z, R, y, tall, step) {
    const dx = x - D[o],
      dz = z - D[o + 1],
      c = D[o + 2],
      s = D[o + 3],
      hx = D[o + 4],
      hz = D[o + 5],
      q = R + D[o + 6],
      u = dx * c - dz * s,
      a = Math.abs(u) - hx
    if (a >= q) return 0
    const v = dx * s + dz * c,
      b = Math.abs(v) - hz
    if (b >= q) return 0
    const up = D[o + 9] * clamp(u, -hx, hx)
    if (D[o + 7] + up > y + tall || D[o + 8] + up < y + step) return 0
    let ou = 0,
      ov = 0,
      d = 0,
      pen
    if (a > 0 || b > 0) {
      const eu = a > 0 ? (u < 0 ? -a : a) : 0,
        ev = b > 0 ? (v < 0 ? -b : b) : 0
      d = Math.sqrt(eu * eu + ev * ev)
      if (d >= q) return 0
      pen = q - d
      ou = eu / d
      ov = ev / d
    } else if (a > b && hx > 0) {
      pen = q - a
      ou = u < 0 ? -1 : 1
    } else {
      pen = q - b
      ov = v < 0 ? -1 : 1
    }
    this.nx = ou * c + ov * s
    this.nz = -ou * s + ov * c
    return pen
  }
  // Moves a round body out of what it touches. skip: kinds left out, as bits. Returns the number of touches; this.wedged when it does not fit.
  hit(p, R, y, skip = 0, tall = 1.7, step = 0.36) {
    const n = this.near(p.x, p.z, R + 0.6),
      D = this.D
    let hits = 0,
      left = 0
    this.wedged = false
    if (!n) return 0
    for (let it = 0; it < 3; it++) {
      left = 0
      for (let j = 0; j < n; j++) {
        const i = this.buf[j]
        if ((skip >> this.K[i]) & 1) continue
        const e = this.touch(D, i * N, p.x, p.z, R, y, tall, step)
        if (e <= 0 || this.ref[i]?.hide) continue
        hits++
        left = Math.max(left, e)
        this.last = i
        this.pen = e
        const m = e > 0.55 ? 0.03 : e
        p.x += this.nx * m
        p.z += this.nz * m
      }
      if (left < 0.01) break
    } // deep inside: out gently
    this.wedged = left > 0.06 && left < 0.5
    return hits
  }
  // a loose box: a car on the move, the player's own
  box(p, R, y, x, z, a, hx, hz, y0, h) {
    const D = (this.D1 ||= new Float32Array(N))
    D[0] = x
    D[1] = z
    D[2] = Math.cos(a)
    D[3] = Math.sin(a)
    D[4] = hx
    D[5] = hz
    D[6] = 0.05
    D[7] = y0
    D[8] = y0 + h
    const e = this.touch(D, 0, p.x, p.z, R, y, 1.7, 0.36)
    if (e <= 0) return 0
    const m = e > 0.55 ? 0.08 : e
    p.x += this.nx * m
    p.z += this.nz * m
    return e
  }
  // something in the way at (x, z)? then the side to pass it on: 1 along (rx, rz), -1 against it, 0 = nothing there
  side(x, z, R, y, rx, rz, old) {
    const n = this.near(x, z, R + 0.1)
    for (let j = 0; j < n; j++) {
      const i = this.buf[j]
      if (this.ref[i]?.hide || this.touch(this.D, i * N, x, z, R, y, 1.7, 0.36) <= 0) continue
      const s = this.nx * rx + this.nz * rz
      return Math.abs(s) < 0.2 && old ? old : s < 0 ? -1 : 1
    }
    return 0
  }
  // does a piece stand in a round space from y up to y + tall? skip: kinds left out, as bits
  within(x, z, y, tall, R, skip = 0, step = 0) {
    const n = this.near(x, z, R + 0.1)
    for (let j = 0; j < n; j++) {
      const i = this.buf[j]
      if (!((skip >> this.K[i]) & 1) && !this.ref[i]?.hide && this.touch(this.D, i * N, x, z, R, y, tall, step) > 0)
        return true
    }
    return false
  }
  // a wall, a stall or a car from half a metre over y down: the camera does not go in there (chasecam.js)
  hides(x, z, y) {
    return this.within(x, z, y, 0.5, 0.2, ~((1 << WALL) | (1 << BOX) | (1 << CAR)))
  }
  free(x, z, y, R = 0.3, skip = 0) {
    if (this.within(x, z, y, 1.7, R, skip, 0.36)) return false
    const q = this.q
    q.x = x
    q.z = z
    return !this.W.inside(x, z, y + 0.4) && !this.W.collide(q, R, y)
  }
  dry(x, z, g) {
    return g > this.W.water(x, z) + 0.15
  }
  // nearest place to stand near (x, z) on the level y
  stand(x, z, y, R = 0.32, r0 = 0, r1 = 40, dy = 1.3) {
    for (let r = r0; r <= r1; r += r < 6 ? 0.5 : 2)
      for (let k = 0, m = r ? Math.max(8, Math.round(r * 5)) : 1; k < m; k++) {
        const X = x + Math.sin((k / m) * 6.283) * r,
          Z = z + Math.cos((k / m) * 6.283) * r,
          g = this.W.ground(X, Z, y)
        if (Math.abs(g - y) < dy && this.dry(X, Z, g) && this.free(X, Z, g, R)) return [X, g, Z]
      }
    return null
  }
  // can one walk straight from a to b? used when somebody leaves a car
  way(ax, az, bx, bz, y) {
    const l = Math.hypot(bx - ax, bz - az),
      m = Math.ceil(l / 0.25)
    let g = y
    for (let i = 1; i <= m; i++) {
      const x = ax + ((bx - ax) * i) / m,
        z = az + ((bz - az) * i) / m,
        h = this.W.ground(x, z, g)
      if (Math.abs(h - g) > 0.7 || !this.dry(x, z, h)) return false
      g = h
      const n = this.near(x, z, 0.3),
        q = this.q
      for (let j = 0; j < n; j++) {
        const k = this.buf[j]
        if (this.K[k] !== CAR && !this.ref[k]?.hide && this.touch(this.D, k * N, x, z, 0.22, g, 1.7, 0.36) > 0)
          return false
      }
      q.x = x
      q.z = z
      if (this.W.collide(q, 0.25, g)) return false
    }
    return true
  }

  // somewhere to stand after leaving a car or a tram (leave.js)
  leave(x, z, y, a, hw, side) {
    return leave(this, x, z, y, a, hw, side)
  }
  // a free place for a car beside the lane of the nearest street, about on the level y
  park(T, x, z, y, r0 = 6) {
    const W = this.W,
      N = T.net,
      o = (this.o1 ||= {})
    for (const slack of [2.5, 60]) {
      let b = null,
        bd = 400
      for (const e of N.e) {
        const q = e.q
        if (q.t || e.L < 15 || Math.hypot(e.p[0][0] - x, e.p[0][1] - z) - e.L > bd) continue
        const l = T.lane(q, 1) + 2
        for (let d = 7; d <= e.L - 7; d += 2.5) {
          N.at(e, d, o)
          const X = o.x - o.dz * l,
            Z = o.z + o.dx * l,
            D = Math.hypot(X - x, Z - z),
            a = Math.atan2(-o.dx, -o.dz)
          if (D < r0 || D >= bd) continue
          const h = N.y(W, e, d),
            g = W.ground(X, Z, h)
          if (
            Math.abs(h - y) > slack + D * 0.1 ||
            Math.abs(g - h) > 0.5 ||
            !this.dry(X, Z, g) ||
            !this.room(T, X, Z, g, a)
          )
            continue
          b = { x: X, y: g, z: Z, a }
          bd = D
        }
      }
      if (b) return b
    }
    return null
  }
  room(T, x, z, y, a) {
    const s = Math.sin(a),
      c = Math.cos(a)
    for (const f of [1.4, 0, -1.4]) if (!this.free(x - s * f, z - c * f, y, 0.95)) return false
    for (const e of T.tnet.e)
      for (let i = 1; i < e.p.length; i++) {
        const [ax, az] = e.p[i - 1],
          dx = e.p[i][0] - ax,
          dz = e.p[i][1] - az,
          t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.6) return false
      }
    return true
  }
  // is this place more than a closed yard? walks outwards in steps of a metre until it is 30 m away
  open(x, z, y) {
    const seen = new Set(['0,0']),
      q = [[0, 0, y]]
    for (let k = 0; k < q.length && k < 4000; k++) {
      const [i, j, h] = q[k]
      if (i * i + j * j > 900) return true
      for (let d = 0; d < 4; d++) {
        const I = i + (d === 0 ? 1 : d === 1 ? -1 : 0),
          J = j + (d === 2 ? 1 : d === 3 ? -1 : 0),
          key = I + ',' + J
        if (seen.has(key)) continue
        seen.add(key)
        const g = this.W.ground(x + I, z + J, h)
        if (Math.abs(g - h) < 0.9 && this.dry(x + I, z + J, g) && this.free(x + I, z + J, g, 0.26, 1 << LIGHT))
          q.push([I, J, g])
      }
    }
    return false
  }
  // where somebody lands who chose (x, z) on the map
  land(net, x, z) {
    const y = this.W.ground(x, z),
      a = this.stand(x, z, y)
    if (this.state !== 'ready' || (a && this.open(...[a[0], a[2], a[1]]))) return a
    const l = []
    for (const e of net.e)
      for (const [X, Z] of e.p) {
        const d = Math.hypot(X - x, Z - z)
        if (d < 150) l.push([d, X, Z])
      }
    l.sort((p, q) => p[0] - q[0])
    for (let i = 0; i < l.length && i < 60; i += 1 + (i >> 3)) {
      const [, X, Z] = l[i],
        g = this.W.ground(X, Z),
        b = this.stand(X, Z, g, 0.32, 0, 3)
      if (b && this.open(b[0], b[2], b[1])) return b
    }
    return a || this.shore(net, x, z)
  }
  // the nearest dry point of a footpath
  shore(net, x, z) {
    let b = null,
      bd = 1e9
    for (const e of net.e)
      for (const [X, Z] of e.p) {
        const d = Math.hypot(X - x, Z - z)
        if (d < bd && this.dry(X, Z, this.W.height(X, Z)) && this.free(X, Z, this.W.height(X, Z))) {
          bd = d
          b = [X, this.W.ground(X, Z), Z]
        }
      }
    return b
  }
  // a piece that was pushed keeps its number; the grid learns the cells it is new in
  move(i, x, z, a, y0, y1) {
    const D = this.D,
      o = i * N,
      c = Math.cos(a),
      s = Math.sin(a)
    D[o] = x
    D[o + 1] = z
    D[o + 2] = c
    D[o + 3] = s
    D[o + 7] = y0
    D[o + 8] = y1
    const ex = Math.abs(c) * D[o + 4] + Math.abs(s) * D[o + 5] + D[o + 6],
      ez = Math.abs(s) * D[o + 4] + Math.abs(c) * D[o + 5] + D[o + 6]
    this.cells(x, z, ex, ez, (g) => {
      for (let e = this.head[g]; e >= 0; e = this.next[e]) if (this.item[e] === i) return
      this.link(i, g)
    })
  }

  // a parked car is as long, wide and high as its type
  fit(i, t) {
    const D = this.D,
      o = i * N
    D[o + 4] = t.W / 2 - 0.12
    D[o + 5] = t.L / 2 - 0.12
    if (D[o + 7] > -9e3) D[o + 8] = D[o + 7] + 0.3 + tall(t)
  }

  // ---------------------------------------------------------------- where the pieces come from
  async start({ river, props3d, trees3d, cars, traffic, people, at }) {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    const over = (o) => !o || ['ready', 'none'].includes(o.state),
      wait = async (f) => {
        for (let i = 0; !f() && i < 900; i++) await new Promise((r) => setTimeout(r, 100))
        t = performance.now()
      },
      t0 = performance.now()
    let t = 0
    const slice = async (ms = 2.5) => {
        const d = performance.now() - t
        if (d > (GQ.on ? ms : 12)) {
          if (d > (this.info.max || 0)) this.info.max = Math.round(d)
          await frame()
          t = performance.now()
        }
      },
      job = async (k, f) => {
        try {
          await f()
          this.info[k] = Math.round(performance.now() - t0)
        } catch (e) {
          this.info[k] = e.message
          console.warn('solid', k, e.message)
        }
      }
    this.T = traffic
    for (const c of traffic.parked)
      c.parkId = this.add(CAR, c.x, c.z, c.a, 0.78, 2.05, 0.1, c.y - 0.3, c.y + 1.45, 0, c)
    const furniture = job('props', async () => {
        await wait(() => over(props3d) && over(river))
        await this.props(props3d, slice)
      }),
      trunks = job('trees', async () => {
        await wait(() => over(trees3d))
        await this.trees(trees3d, slice)
      })
    await job('walls', async () => {
      await wait(() => over(river))
      await this.walls(slice)
      this.river(river)
      for (const q of FRONT) this.add(BOX, ...q)
    })
    await furniture
    this.placed = true // from now on the outer squares may add theirs (things.js, trees.js, yards.js, lakes.js); the walk along all paths of the centre takes another ten seconds
    t = performance.now()
    await job('paths', () => this.paths(people.net, traffic.net, slice, at))
    await trunks
    await job('cars', async () => {
      await wait(() => over(cars))
      for (const c of traffic.parked) {
        const t = c.kt
        if (!t) continue
        this.fit(c.parkId, t)
      }
    })
    this.state = 'ready'
  }
  // railings, fences, stone walls and hedges are flat quads in the world's mesh; those a bridge model has replaced are gone from its index
  async walls(slice) {
    for (const m of this.W.chunks) {
      const g = m.geometry,
        I = g.index.array,
        P = g.attributes.position.array,
        A = g.attributes.aD.array
      let px = 0,
        pz = 0,
        qx = 0,
        qz = 0
      for (let i = 0; i < I.length; i += 3) {
        const v = I[i]
        if (I[i + 1] !== v + 1 || I[i + 2] !== v + 2) {
          continue
        }
        const d = v * 4,
          k = A[d + 2],
          rail = k === 9
        if (!rail && !((k === 6 || k === 8) && A[d] === 160 && A[d + 1] === 225)) continue
        const o = v * 3,
          ax = P[o],
          ya = P[o + 1],
          az = P[o + 2],
          bx = P[o + 3],
          yb = P[o + 4],
          bz = P[o + 5],
          tb = P[o + 7],
          ta = P[o + 10]
        if (P[o + 6] !== bx || P[o + 9] !== ax || (ax === qx && az === qz && bx === px && bz === pz)) continue
        px = ax
        pz = az
        qx = bx
        qz = bz
        this.line(rail ? RAIL : WALL, ax, az, bx, bz, ya, yb, ta, tb, rail ? 0.04 : 0.06)
      }
      await slice()
    }
  }
  river(R) {
    // the detailed bridges, dams and quays
    for (const l of R?.items || []) {
      for (const r of l.rails || []) {
        let e = null
        for (const q of r.lines) {
          for (let i = 3; i < q.length; i += 3)
            this.line(
              RAIL,
              q[i - 3],
              q[i - 1],
              q[i],
              q[i + 2],
              q[i - 2] - 0.4,
              q[i + 1] - 0.4,
              q[i - 2] + r.h,
              q[i + 1] + r.h
            )
          if (e && Math.hypot(q[0] - e[0], q[2] - e[2]) < 2.2)
            this.line(RAIL, e[0], e[2], q[0], q[2], e[1] - 0.4, q[1] - 0.4, e[1] + r.h, q[1] + r.h, 0.2)
          e = q.slice(-3)
        }
      } // stone pillars stand between two pieces of railing
      for (const {
        line: [x, z, nx, nz],
        poly
      } of l.snap || []) {
        let a = 1e9,
          b = -1e9
        for (let i = 0; i < poly.length; i += 2) {
          const u = (poly[i] - x) * nz - (poly[i + 1] - z) * nx
          a = Math.min(a, u)
          b = Math.max(b, u)
        }
        const f = (u) => [x + nz * u, z - nx * u],
          [ax, az] = f(a),
          [bx, bz] = f(b),
          y = this.W.ground(...f((a + b) / 2))
        this.line(WALL, ax, az, bx, bz, y - 1.5, y - 1.5, y + 1.25, y + 1.25, 0.2)
      }
    } // granite parapets
  }
  async props(P, slice) {
    const M = this.W.meta,
      g = (x, z) => this.W.ground(x, z)
    if (!P?.items || P.state === 'none') {
      for (const [l, k] of [
        [M.lamps, 'lamp_street'],
        [M.signals, 'signal0'],
        [M.bench, 'bench0']
      ])
        for (const [x, z, a] of l) this.furn(k, x, g(x, z), z, a)
      for (const l of [M.stops, M.tstops]) for (const [x, z, a] of l) this.shelter(x, g(x, z), z, a)
      return
    }
    for (const k in P.items) {
      const f = FURN[k],
        sh = k === 'shelter'
      if (f || sh)
        for (let i = 0; i < P.items[k].length; i++) {
          const e = P.items[k][i],
            a = Math.atan2(-e[2], e[0])
          if (e[10] < -50) continue
          if (sh) this.shelter(e[9], e[10], e[11], a)
          else this.furn(k, e[9], e[10], e[11], a, { P, k, i })
          await slice()
        }
    }
    for (const [k, t, x, z, a, hx, hz, r, h] of HARD) {
      const y = g(x, z)
      this.add(t, x, z, a, hx, hz, r, y - 0.5, y + h, 0, { hd: 1, k })
    }
  }
  furn(k, x, y, z, a, ref) {
    const [t, hx, hz, r, h, o] = FURN[k]
    const id = this.add(t, x + Math.sin(a) * o, z + Math.cos(a) * o, a, hx, hz, r, y - 0.5, y + h, 0, ref)
    if (ref && /^(bike[012]|motorcycle|scooter|bus|boat[012]|lk_open|lk_day|lk_yacht2?|ship_[abcd])$/.test(k)) {
      ref.id = id
      ;(this.rides ||= []).push(ref)
    }
    return id
  }
  // The visual instance and its solid leave the grid together. Reuse the same
  // index on return so subsequent collisions and borrowing refer to it.
  takeRide(ref) {
    ref.tile?.keep(ref)
    ref.borrowed = ref.hide = true
    ref.P.pools[ref.k].M[ref.i * 12 + 10] = -10000
    ref.P.force = true
  }
  parkRide(ref, matrix, snow) {
    const { k, P, i, id } = ref,
      e = P.items[k][i]
    for (let j = 0; j < 12; j++) e[j] = matrix[((j / 3) | 0) * 4 + (j % 3)]
    P.pools[k].M.set(e.slice(0, 12), i * 12)
    P.force = true
    ref.borrowed = false
    ref.hide = !!(snow && P.pools[k].warm)
    this.move(id, e[9], e[11], Math.atan2(e[6], e[8]), e[10] - 0.5, e[10] + FURN[k][4])
  }
  // boats, parasols, terraces and scooters are away in winter (props3d.js, warm): nothing invisible stays in the way
  season(snow) {
    // Props participate in collisions while the path and tree jobs are still loading.
    if (this.cold === snow) return
    this.cold = snow
    for (let i = 0; i < this.n; i++) {
      const q = this.ref[i]
      if (q && (q.P || q.hd)) this.seasonal(q, snow)
    }
  }
  seasonal(q, snow) {
    if (COLD.test(q.k)) q.hide = !snow
    else if (
      /^(boat|lk_open|lk_day|lk_yacht|parasol|terrace|scooter|sqp|sun_|tent|van|pot$|lines$|tramp$|carpet$)/.test(q.k)
    )
      q.hide = snow || !!q.borrowed
  }
  shelter(x, y, z, a) {
    const s = Math.sin(a),
      c = Math.cos(a),
      at = (u, v, hx, hz) => this.add(WALL, x + c * u + s * v, z - s * u + c * v, a, hx, hz, 0.05, y - 0.5, y + 2.5)
    at(0, -0.76, 2.45, 0)
    at(-2.45, -0.3, 0, 0.42)
    at(2.45, -0.3, 0, 0.42)
  } // open to the street
  async trees(T, slice) {
    if (!T?.A || T.state === 'none') {
      const t = this.W.trees
      for (let i = 0; i < t.length; i += 4) {
        const y = this.W.height(t[i], t[i + 1])
        if (t[i + 2] > 3) this.add(POST, t[i], t[i + 1], 0, 0, 0, 0.18, y - 1, y + 3)
        if (!(i & 255)) await slice()
      }
      return
    }
    const A = T.A,
      first = T.variants.findIndex((v) => /shrub|hedge/.test(v))
    for (let i = 0; i < T.n; i++) {
      if (T.V[i] >= first || T.H[i] < 2.5) continue
      const j = i * 8,
        h = T.H[i]
      this.add(POST, A[j], A[j + 2], 0, 0, 0, clamp(0.03 + h * 0.0115, 0.06, 0.36), A[j + 1] - 0.5, A[j + 1] + h)
      if (!(i & 63)) await slice()
    }
  }

  // ---------------------------------------------------------------- footpaths, streets and stairs stay open
  // Every path is walked once: a fence it crosses gets a gap; where the ground breaks off (a deck that ends short, a quay
  // above a landing stage) steps are built; where the path lies in the water, a boardwalk.
  async paths(walk, roads, slice, at) {
    const W = this.W,
      S = (this.steps = []),
      seen = new Set(),
      info = (this.info.open = { gaps: 0, steps: 0, boards: 0, cars: 0, things: 0, left: [], wet: 0 }),
      list = []
    for (const e of walk.e) {
      if (seen.has(e.q)) continue
      seen.add(e.q)
      list.push([
        e.p,
        clamp(e.q.w || 2, 1.4, 6),
        walk.y(W, e, 0),
        walk,
        e,
        Math.hypot(e.p[0][0] - at.x, e.p[0][1] - at.z)
      ])
      await slice(4)
    }
    for (const q of STAIRS) {
      const p = []
      for (let k = 0; k < q.length; k += 2) p.push([q[k], q[k + 1]])
      const a = this.level(walk, p[0]),
        b = this.level(walk, p[p.length - 1])
      if (a !== null) list.push([p, 2.2, a, null, null, 0])
      else if (b !== null) list.push([p.slice().reverse(), 2.2, b, null, null, 0])
      else list.push([p, 2.2, W.height(...p[0]), null, null, 0])
    }
    list.sort((a, b) => a[5] - b[5])
    await this.passages(list, slice)
    for (const [p, w, y0, , e] of list) {
      if (e) this.boards(p, w, y0, e, walk)
      await slice(4)
    }
    walk.lv?.clear() // levels change where boards were laid
    for (const [p, w, y0, net, e] of list) {
      const y1 = this.pass(p, w, net ? net.y(W, e, 0) : y0, net)
      await slice()
      if (net) this.pass(p.slice().reverse(), w, net.y(W, net.e.find((q) => q.q === e.q && q !== e) || e, 0), net, true)
      else this.pass(p.slice().reverse(), w, this.level(walk, p[p.length - 1]) ?? y1, null, true)
      await slice()
    }
    for (const e of roads.e) {
      if (seen.has(e.q) || e.q.t) continue
      seen.add(e.q)
      this.pass(e.p, e.q.w + 1.5, roads.y(W, e, 0), null, false, true)
      await slice()
    }
    for (const e of roads.e) {
      if (!e.q.t && !e.ot) this.narrow(e, roads)
      await slice(2)
    }
    for (const e of roads.e) {
      if (!e.q.t) this.lanes(e, roads)
      await slice()
    }
    walk.lv?.clear()
    roads.lv?.clear()
    this.draw()
    info.steps = S.filter((s) => !s.b).length
    info.boards = S.length - info.steps
  }
  level(net, [x, z]) {
    const g = this.W.ground(x, z),
      h = this.W.height(x, z)
    if (g - h < 1.3) return g
    if (!this.ends) {
      this.ends = new Map()
      for (const e of net.e) {
        const [a, b] = e.p[0],
          k = Math.round(a) + ',' + Math.round(b)
        this.ends.has(k) || this.ends.set(k, e)
      }
    }
    const e = this.ends.get(Math.round(x) + ',' + Math.round(z))
    return e ? net.y(this.W, e, 0) : null
  }
  // along one path at walking level: gaps in fences, places to build steps
  pass(p, w, y, net, back, road) {
    const W = this.W
    let px = p[0][0],
      pz = p[0][1]
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1][0],
        az = p[i - 1][1],
        l = Math.hypot(p[i][0] - ax, p[i][1] - az),
        m = Math.max(1, Math.ceil(l / 0.25)),
        ux = (p[i][0] - ax) / (l || 1),
        uz = (p[i][1] - az) / (l || 1)
      for (let k = 1; k <= m; k++) {
        const s = (l * k) / m,
          x = ax + ux * s,
          z = az + uz * s
        if (!back) {
          this.gap(px, pz, x, z, y, w)
          if (!road) this.clear(x, z, y)
        }
        let g = W.ground(x, z, y)
        if (g < y - 0.55 && !road) {
          let ok = this.apron(px, pz, x, z, y)
          for (let n = 0; n < 3 && !ok; n++) {
            const way = this.ahead(p, i, s, net, n)
            if (!way) break
            ok = this.stair(px, pz, y, way, Math.min(w, 3))
          }
          if (ok) g = W.ground(x, z, y)
          else if (g < y - 0.8) this.info.open.left.push([Math.round(x), Math.round(z), +(y - g).toFixed(1)])
        }
        px = x
        pz = z
        y = g
      }
    }
    return y
  }
  // the way on from here, a point every quarter of a metre, over the end of the path if need be
  ahead(p, i, s, net, nth = 0) {
    const o = []
    let q = p,
      k = i,
      t = s,
      left = 13
    for (let n = 0; n < 6 && left > 0; n++) {
      for (; k < q.length && left > 0; k++) {
        const [ax, az] = q[k - 1],
          l = Math.hypot(q[k][0] - ax, q[k][1] - az) || 1e-6
        for (; t <= l && left > 0; t += 0.25, left -= 0.25)
          o.push([ax + ((q[k][0] - ax) * t) / l, az + ((q[k][1] - az) * t) / l])
        t = Math.max(0, t - l)
      }
      const a = q[q.length - 1],
        b = q[q.length - 2],
        L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
        dx = (a[0] - b[0]) / L,
        dz = (a[1] - b[1]) / L
      let best = null
      if (net) {
        const c = ((this.from ||= this.byStart(net)).get(Math.round(a[0]) + ',' + Math.round(a[1])) || [])
          .map((e) => {
            const c = e.p[0],
              d = e.p[1],
              m = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1
            return [((d[0] - c[0]) * dx + (d[1] - c[1]) * dz) / m, e.p]
          })
          .filter((c) => c[0] > -0.6)
          .sort((a, b) => b[0] - a[0])
        best = c[Math.min(nth, c.length - 1)]?.[1]
        if (nth && c.length <= nth && !n) return null
        nth = 0
      }
      if (best) {
        q = best
        k = 1
      } else {
        q = [a, [a[0] + dx * 14, a[1] + dz * 14]]
        k = 1
        net = null
      }
    }
    return o
  }
  byStart(net) {
    const m = new Map()
    for (const e of net.e) {
      const k = Math.round(e.p[0][0]) + ',' + Math.round(e.p[0][1])
      m.has(k) ? m.get(k).push(e) : m.set(k, [e])
    }
    return m
  }
  // Where a wide deck ends short of the street behind it and the ground dips in between, the paving goes on over the dip.
  apron(ax, az, bx, bz, y) {
    const W = this.W
    for (const p of W.decks(ax, az)) {
      if (Math.abs(p[0] * ax + p[1] * az + p[2] - y) > 0.3) continue
      for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2) {
        const x0 = p[j],
          z0 = p[j + 1],
          ex = p[i] - x0,
          ez = p[i + 1] - z0,
          l = Math.hypot(ex, ez),
          a = (ax - x0) * ez - (az - z0) * ex,
          b = (bx - x0) * ez - (bz - z0) * ex
        if (l < 4 || a > 0 === b > 0) continue
        const f = a / (a - b),
          u0 = ((ax + (bx - ax) * f - x0) * ex + (az + (bz - az) * f - z0) * ez) / l
        if (u0 < 0 || u0 > l) continue
        const ux = ex / l,
          uz = ez / l,
          o = b > 0 ? 1 : -1,
          nx = (ez / l) * o,
          nz = (-ex / l) * o,
          m = Math.ceil(l),
          row = [],
          at = (k) => {
            const u = (l * k) / m,
              X = x0 + ux * u,
              Z = z0 + uz * u,
              Y = p[0] * X + p[1] * Z + p[2],
              g = (d) => Math.max(W.ground(X + nx * d, Z + nz * d, Y), W.height(X + nx * d, Z + nz * d))
            let r = null
            for (let d = 0.5; d <= 10; d += 0.25) {
              const h = g(d)
              if (h > Y + 0.5 || W.inside(X + nx * d, Z + nz * d, Y + 0.4)) return null
              if (h < Y - 0.05 - 0.2 * d) continue
              if (d < 1) return [X, Y, Z, X, Y, Z]
              r = [d + 0.3, h]
              for (let e = d + 0.25; e < d + 2.5; e += 0.25) {
                const q = g(e)
                if (q > r[1] + 0.02 && q < Y + 0.4) r = [e + 0.2, q]
              }
              break
            }
            return r && [X, Y, Z, X + nx * r[0], r[1], Z + nz * r[0]]
          }
        const k0 = Math.round((u0 / l) * m),
          mid = at(k0)
        if (!mid || mid[0] === mid[3]) return false
        row.push(mid)
        for (let k = k0 + 1; k <= m; k++) {
          const q = at(k)
          if (!q || Math.abs(q[4] - row.at(-1)[4]) > 0.7) break
          row.push(q)
        }
        for (let k = k0 - 1; k >= 0; k--) {
          const q = at(k)
          if (!q || Math.abs(q[4] - row[0][4]) > 0.7) break
          row.unshift(q)
        }
        if (row.length < 3) return false
        const tri = (a, b, c) => {
          const n = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
          if (Math.abs(n) < 0.02) return
          const A = ((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) / n,
            B = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / n
          W.addDeck([A, B, a[1] - A * a[0] - B * a[2], a[0], a[2], b[0], b[2], c[0], c[2]])
        }
        for (let k = 1; k < row.length; k++) {
          const q = row[k - 1],
            r = row[k],
            A = [q[0] - nx * 0.05, q[1], q[2] - nz * 0.05],
            B = [r[0] - nx * 0.05, r[1], r[2] - nz * 0.05],
            C = [r[3], r[4], r[5]],
            E = [q[3], q[4], q[5]]
          tri(A, B, C)
          tri(A, C, E)
        }
        row.n = [nx * 0.8, nz * 0.8]
        ;(this.aprons ||= []).push(row)
        this.info.open.aprons = this.aprons.length
        return true
      }
    }
    return false
  }
  // steps from the edge at (x, z), height y, down to where the ground meets their slope
  stair(x, z, y, way, w) {
    const W = this.W,
      at = (i) => {
        const [a, b] = way[i]
        return Math.max(W.ground(a, b, y), W.height(a, b))
      }
    for (let i = 3; i < way.length; i++) {
      let [a, b] = way[i],
        d = Math.hypot(a - x, b - z),
        g = at(i)
      if (d < 0.7 || g < y - 0.62 * d) continue
      let m = (g - y) / d
      for (let k = i + 1; k < way.length; k++) {
        const [e, f] = way[k],
          l = Math.hypot(e - x, f - z),
          h = at(k)
        if (h > g + 0.35 && h < y + 0.6 && l > d && (h - y) / l > m) {
          m = (h - y) / l
          a = e
          b = f
          d = l
          g = h
        }
      } // a hole: over to its far rim
      if (g > y + 0.6 || W.water(a, b) > g + 0.3 || W.inside(a, b, g + 0.4)) return false
      const s = {
        ax: x - ((a - x) / d) * 0.3,
        az: z - ((b - z) / d) * 0.3,
        bx: a + ((a - x) / d) * 0.2,
        bz: b + ((b - z) / d) * 0.2,
        ya: y,
        yb: g,
        w
      }
      this.steps.push(this.deck(s))
      return true
    }
    return false
  }
  deck(s) {
    const l = Math.hypot(s.bx - s.ax, s.bz - s.az),
      ux = (s.bx - s.ax) / l,
      uz = (s.bz - s.az) / l,
      m = (s.yb - s.ya) / l,
      h = s.w / 2,
      nx = -uz * h,
      nz = ux * h
    this.W.addDeck([
      m * ux,
      m * uz,
      s.ya - m * (ux * s.ax + uz * s.az),
      s.ax + nx,
      s.az + nz,
      s.bx + nx,
      s.bz + nz,
      s.bx - nx,
      s.bz - nz,
      s.ax - nx,
      s.az - nz
    ])
    return s
  }
  boards(p, w, y, e, net) {
    // stretches of a path under water
    const W = this.W,
      pt = []
    for (let i = 1; i < p.length; i++) {
      const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]),
        m = Math.max(1, Math.ceil(l / 0.5))
      for (let k = i > 1 ? 1 : 0; k <= m; k++)
        pt.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / m, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / m])
    }
    const wet = pt.map(([x, z]) => {
      y = W.ground(x, z, y)
      const v = W.water(x, z)
      return v > y + 0.12 ? v : 0
    })
    if (!wet.some(Boolean)) return
    const ends = []
    for (let i = 0; i < wet.length; i++) {
      if (!wet[i]) continue
      let j = i,
        lo = wet[i],
        hi = wet[i]
      for (let k = i; k < wet.length && k < j + 5; k++)
        if (wet[k]) {
          j = k
          lo = Math.min(lo, wet[k])
          hi = Math.max(hi, wet[k])
        }
      const a = Math.max(0, i - 1),
        b = Math.min(wet.length - 1, j + 1)
      if (hi - lo > 0.6) {
        e.q.wet = true
        this.info.open.wet++
        i = j
        continue
      } // rapids: no
      let c = a
      for (let k = a + 1; k <= b; k++) {
        const t =
          k < b &&
          Math.abs(
            (pt[k + 1][0] - pt[k][0]) * (pt[k][1] - pt[c][1]) - (pt[k + 1][1] - pt[k][1]) * (pt[k][0] - pt[c][0])
          ) < 0.02 &&
          Math.hypot(pt[k][0] - pt[c][0], pt[k][1] - pt[c][1]) < 14
        if (t || Math.hypot(pt[k][0] - pt[c][0], pt[k][1] - pt[c][1]) < 0.3) continue
        const y1 = hi + 0.5
        this.steps.push(
          this.deck({ ax: pt[c][0], az: pt[c][1], bx: pt[k][0], bz: pt[k][1], ya: y1, yb: y1, w: clamp(w, 2, 3), b: 1 })
        )
        c = k
      }
      ends.push([pt.slice(0, a + 1).reverse(), hi + 0.5], [pt.slice(b), hi + 0.5])
      i = j
    }
    for (const [q, h] of ends) if (q.length > 1) this.pass(q, w, h, net) // from both ends on over a dam or down to the ground
  }
  // a car, bench or table that stands right on a footpath is put away
  clear(x, z, y) {
    const n = this.near(x, z, 0.2)
    for (let j = 0; j < n; j++) {
      const i = this.buf[j],
        k = this.K[i]
      if (
        k < BOX ||
        this.ref[i]?.hide ||
        this.ref[i]?.k === 'pole_s' ||
        this.touch(this.D, i * N, x, z, 0.12, y, 1.7, 0.36) <= 0
      )
        continue
      if (k === CAR) {
        if (this.ref[i].bd) continue // pushed there by a crash while the paths were still being made
        this.ref[i].hide = true
        this.T.dirty = true
        this.info.open.cars++
      } else if (this.ref[i]) {
        this.lay(i)
        this.info.open.things++
      }
    }
  }
  // where a house stands closer to the middle of a street than its width says, the lanes keep nearer to the middle, both of them
  narrow(e, N) {
    const q = e.q
    if (q.o) return
    const W = this.W,
      l0 = this.T.lane(q, 1),
      o = (this.o1 ||= {})
    let y = N.y(W, e, 0),
      best = l0
    for (let d = 2; d < e.L - 1; d += 2) {
      N.at(e, d, o)
      y = W.ground(o.x, o.z, y)
      const S = W.segs(o.x, o.z)
      let l = best
      for (let i = 0; i < S.length && l > 0.2; i++) {
        const s = S[i]
        if (s[4] < y + 0.5) continue
        // the car as a circle beside the line: how far out it may be without touching the wall
        while (l > 0.2 && nearer(s, o.x - o.dz * l, o.z + o.dx * l, 1.05)) l -= 0.15
      }
      if (l > 0.2) best = l // else the line itself leads through a house: a gateway
    }
    if (best < l0) q.ln = [best, best]
  }
  // a lamp post or a sign that stands in a driving lane moves to its edge, small things go
  lanes(e, N) {
    const T = this.T,
      two = e.q.o && e.q.w > 6.5,
      o = (this.o1 ||= {})
    let D = this.D
    let y = N.y(this.W, e, 0)
    for (let d = 0; d <= e.L; d += 0.6) {
      N.at(e, d, o)
      y = this.W.ground(o.x, o.z, y)
      for (let t = two ? 0 : 1; t < 2; t++) {
        const l = T.lane(e.q, t),
          x = o.x - o.dz * l,
          z = o.z + o.dx * l,
          n = this.near(x, z, 1.1)
        for (let j = 0; j < n; j++) {
          const i = this.buf[j],
            k = this.K[i],
            q = i * 11,
            R = this.ref[i]
          if (
            !R?.P ||
            R.borrowed ||
            (k !== POST && k !== LIGHT && k !== BOX) ||
            this.touch(D, q, x, z, 1.05, y, 1.7, 0.3) <= 0
          )
            continue
          const s = -(D[q] - x) * o.dz + (D[q + 1] - z) * o.dx,
            out = s > 0 || (!e.q.o && l < 1.25), // in a narrow street what goes to the left stands in the other lane
            m = 1.2 + D[q + 6] - (out ? s : -s)
          this.info.open.lane = (this.info.open.lane || 0) + 1
          if (k !== POST) {
            this.lay(i)
            continue
          }
          const E = R.P.items[R.k][R.i],
            M = R.P.pools[R.k]?.M,
            g = out ? m : -m
          E[9] -= o.dz * g
          E[11] += o.dx * g
          if (M) {
            M[R.i * 12 + 9] = E[9]
            M[R.i * 12 + 11] = E[11]
          }
          R.P.force = true
          this.add(
            POST,
            D[q] - o.dz * g,
            D[q + 1] + o.dx * g,
            0,
            D[q + 4],
            D[q + 5],
            D[q + 6],
            D[q + 7],
            D[q + 8],
            0,
            R
          )
          D = this.D
          D[q + 7] = D[q + 8] = -1e4
        }
      }
    }
  }
  // takes a piece of furniture away, or lays it down in the direction (dx, dz) when a car has hit it
  lay(i, dx = 0, dz = 0) {
    const { P, k, i: n } = this.ref[i],
      e = P.items[k][n],
      M = P.pools[k]?.M,
      o = n * 12
    this.D[i * N + 7] = this.D[i * N + 8] = -1e4
    if (dx || dz) {
      const c = 0.14,
        s = 0.99,
        t = 1 - c
      for (let q = 0; q < 9; q += 3) {
        const x = e[q],
          y = e[q + 1],
          z = e[q + 2],
          d = (x * dz - z * dx) * t
        e[q] = x * c + s * y * dx + dz * d
        e[q + 1] = y * c - s * (x * dx + z * dz)
        e[q + 2] = z * c + s * y * dz - dx * d
      }
      e[10] += 0.12
    } else e[10] = -500
    if (M) for (let q = 0; q < 12; q++) M[o + q] = e[q]
    P.force = true
  }
  // Footpaths that lead through a building: a corridor with side walls, and a gateway at each end.
  async passages(list, slice) {
    const W = this.W,
      runs = [],
      up = new Map(),
      root = (k) => {
        while (up.get(k) !== k) k = up.get(k)
        return k
      },
      key = (q) => Math.round(q[0]) + ',' + Math.round(q[1]),
      join = (r, k) => {
        if (!up.has(k)) up.set(k, k)
        up.set(root(k), root(r))
      }
    const own = new Set(),
      vk = (x, z) => Math.round(x) + ',' + Math.round(z)
    for (const q of W.meta.landmarks || []) {
      const P = W.chunks[q.mesh]?.geometry.attributes.position.array
      if (P) for (let i = 0; i < P.length; i += 3) own.add(vk(P[i], P[i + 2]))
    } // buildings with a model of their own: nothing is drawn into those
    for (const [p, w, y0, , e] of list) {
      if (!e) continue
      let y = y0,
        r = null,
        px = p[0][0],
        pz = p[0][1],
        id = 0
      const end = () => {
        if (r) runs.push(r)
        r = null
      }
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1],
          l = Math.hypot(p[i][0] - ax, p[i][1] - az),
          m = Math.max(1, Math.ceil(l / 0.4))
        for (let k = i > 1 ? 1 : 0; k <= m; k++) {
          const x = ax + ((p[i][0] - ax) * k) / m,
            z = az + ((p[i][1] - az) * k) / m
          y = W.ground(x, z, y)
          const b = W.inside(x, z, y + 0.4)
          if (b && !r) {
            r = { p: [], w: clamp(w, 1.8, 3.4) / 2 + 0.2, a: null, b: null, id: e.id + '_' + id++, d: 0 }
            up.set(r.id, r.id)
            if (i > 1 || k) {
              r.a = this.edge(px, pz, x, z, y)
              r.p.push([...r.a, y])
            } else {
              join(r.id, key(p[0]))
              r.p.push([x, z, y])
            }
          } else if (!b && r) {
            r.b = this.edge(x, z, px, pz, y)
            r.p.push([...r.b, y])
            end()
          }
          if (r && b) {
            r.d = Math.max(r.d, this.deep(x, z))
            if (own.has(vk(b[1], b[2])) && own.has(vk(b[3], b[4]))) r.own = true
          }
          if (r && (k === m || !k)) r.p.push([x, z, y])
          px = x
          pz = z
        }
      }
      if (r) {
        join(r.id, key(p[p.length - 1]))
        end()
      }
      await slice()
    }
    const doors = new Map(),
      deep = new Map()
    for (const r of runs) {
      const k = root(r.id)
      doors.set(k, (doors.get(k) || 0) + (r.a ? 1 : 0) + (r.b ? 1 : 0))
      deep.set(k, Math.max(deep.get(k) || 0, r.d))
    } // a path that only grazes a wall is no passage: one walks round
    this.halls = runs.filter((r) => {
      r.p = r.p.filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.05)
      return doors.get(root(r.id)) > 1 && deep.get(root(r.id)) > 0.95 && r.p.length > 1
    })
    const g = (this.dg = new Map())
    for (const r of this.halls)
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1],
          [bx, bz] = r.p[i],
          s = [ax, az, bx, bz, r.w],
          R = r.w + 1
        for (let u = Math.floor((Math.min(ax, bx) - R) / 16); u <= Math.floor((Math.max(ax, bx) + R) / 16); u++)
          for (let v = Math.floor((Math.min(az, bz) - R) / 16); v <= Math.floor((Math.max(az, bz) + R) / 16); v++) {
            const k = (u + 512) * 4096 + v + 512
            g.has(k) ? g.get(k).push(s) : g.set(k, [s])
          }
      }
    W.door = (x, z) => {
      const l = g.get((Math.floor(x / 16) + 512) * 4096 + Math.floor(z / 16) + 512)
      if (l)
        for (let i = 0; i < l.length; i++) {
          const s = l[i],
            dx = s[2] - s[0],
            dz = s[3] - s[1],
            t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
          if (Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) < s[4]) return true
        }
      return false
    }
    for (const r of this.halls)
      for (const s of [-1, 1]) {
        const L = (r[s < 0 ? 'l' : 'r'] = r.p.map((q, i, a) => {
          const o = a[Math.max(0, i - 1)],
            n = a[Math.min(a.length - 1, i + 1)],
            d = (u, v) => {
              const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1
              return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]
            },
            A = i ? d(o, q) : d(q, n),
            B = i < a.length - 1 ? d(q, n) : A,
            c = Math.max(0.5, Math.sqrt((1 + A[0] * B[0] + A[1] * B[1]) / 2)),
            x = A[0] + B[0],
            z = A[1] + B[1],
            l = Math.hypot(x, z) || 1
          return [q[0] + ((-z / l) * r.w * s) / c, q[1] + ((x / l) * r.w * s) / c, q[2]]
        }))
        for (let i = 1; i < L.length; i++)
          this.line(
            WALL,
            L[i - 1][0],
            L[i - 1][1],
            L[i][0],
            L[i][1],
            L[i - 1][2] - 0.5,
            L[i][2] - 0.5,
            L[i - 1][2] + 3,
            L[i][2] + 3
          )
      }
    this.info.open.halls = this.halls.length
  }
  deep(x, z) {
    let b = 9
    for (const s of this.W.segs(x, z)) {
      const dx = s[2] - s[0],
        dz = s[3] - s[1],
        t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      b = Math.min(b, Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t))
    }
    return b
  } // how far from the nearest wall
  edge(ax, az, bx, bz, y) {
    for (let i = 0; i < 7; i++) {
      const x = (ax + bx) / 2,
        z = (az + bz) / 2
      if (this.W.inside(x, z, y + 0.4)) {
        bx = x
        bz = z
      } else {
        ax = x
        az = z
      }
    }
    return [bx, bz]
  } // where the wall is, from outside (a) to inside (b)
  // a path from (ax, az) to (bx, bz) at height y goes through a fence or a wall: open it there
  gap(ax, az, bx, bz, y, w) {
    const n = this.near(ax, az, 0.5)
    for (let j = 0; j < n; j++) {
      const i = this.buf[j],
        D = this.D,
        o = i * N
      if (this.K[i] > WALL || D[o + 5] > 0) continue
      const c = D[o + 2],
        s = D[o + 3],
        hx = D[o + 4],
        v0 = (ax - D[o]) * s + (az - D[o + 1]) * c,
        v1 = (bx - D[o]) * s + (bz - D[o + 1]) * c
      if (v0 > 0 === v1 > 0) continue
      const f = v0 / (v0 - v1),
        u = (ax + (bx - ax) * f - D[o]) * c - (az + (bz - az) * f - D[o + 1]) * s
      if (Math.abs(u) > hx + 0.5) continue
      const up = D[o + 9] * clamp(u, -hx, hx)
      if (D[o + 7] + up > y + 1.7 || D[o + 8] + up < y + 0.3) continue
      const sin = Math.abs(v0 - v1) / (Math.hypot(bx - ax, bz - az) || 1),
        g = Math.min(4, (w / 2 + 0.35) / Math.max(0.35, sin)),
        x = D[o],
        z = D[o + 1],
        y0 = D[o + 7],
        y1 = D[o + 8],
        sl = D[o + 9],
        r = D[o + 6],
        put = (a, b, own) => {
          const m = (a + b) / 2,
            h = (b - a) / 2
          if (own) {
            D[o] = x + c * m
            D[o + 1] = z - s * m
            D[o + 4] = h
            D[o + 7] = y0 + sl * m
            D[o + 8] = y1 + sl * m
          } else this.add(this.K[i], x + c * m, z - s * m, Math.atan2(s, c), h, 0, r, y0 + sl * m, y1 + sl * m, sl)
        }
      const L = u - g > -hx + 0.2,
        Rr = u + g < hx - 0.2
      this.info.open.gaps++
      if (L) put(-hx, u - g, true)
      if (Rr) put(u + g, hx, !L)
      if (!L && !Rr) D[o + 7] = D[o + 8] = -1e4
    }
  }
  // what was built is also to be seen: concrete steps and wooden boards, one mesh in the material of the plain world
  draw() {
    if (!(this.steps.length + this.halls.length + (this.aprons?.length || 0)) || !this.scene || !this.W.buildMat) return
    const P = [],
      T = [],
      Q = [],
      A = [],
      C = [],
      I = [],
      quad = (a, b, c, d, n, col) => {
        const o = P.length / 3
        P.push(...a, ...b, ...c, ...d)
        for (let i = 0; i < 4; i++) {
          Q.push(n[0] * 127, n[1] * 127, n[2] * 127, 0)
          A.push(80, 75, 5, 1)
          C.push(...col, 0)
        }
        T.push(0, 0, 0.02, 0, 0.02, 1, 0, 1)
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    const bar = (x0, z0, x1, z1, h, y0, y1, d, col) => {
      const l = Math.hypot(x1 - x0, z1 - z0) || 1,
        ux = (x1 - x0) / l,
        uz = (z1 - z0) / l,
        nx = -uz * h,
        nz = ux * h,
        a = [x0 + nx, z0 + nz],
        b = [x1 + nx, z1 + nz],
        c = [x1 - nx, z1 - nz],
        e = [x0 - nx, z0 - nz],
        v = (p, y) => [p[0], y, p[1]]
      quad(v(a, y0), v(b, y1), v(c, y1), v(e, y0), [0, 1, 0], col)
      quad(v(b, y1 - d), v(b, y1), v(a, y0), v(a, y0 - d), [-uz, 0, ux], col)
      quad(v(e, y0 - d), v(e, y0), v(c, y1), v(c, y1 - d), [uz, 0, -ux], col)
      quad(v(c, y1 - d), v(c, y1), v(b, y1), v(b, y1 - d), [ux, 0, uz], col)
      quad(v(a, y0 - d), v(a, y0), v(e, y0), v(e, y0 - d), [-ux, 0, -uz], col)
    }
    for (const s of this.steps) {
      const l = Math.hypot(s.bx - s.ax, s.bz - s.az),
        h = s.w / 2,
        H = s.ya - s.yb,
        at = (t) => [s.ax + (s.bx - s.ax) * t, s.az + (s.bz - s.az) * t]
      if (s.b) {
        const n = Math.max(1, Math.round(l / 2))
        for (let i = 0; i < n; i++) {
          const g = 128 + ((i * 37) % 5) * 3
          bar(...at((i + 0.004) / n), ...at((i + 0.996) / n), h, s.ya, s.ya, 0.28, [g, g - 14, g - 34])
        }
      } else if (H / l < 0.22) {
        bar(...at(0), ...at(1), h, s.ya, s.yb, 0.9, [150, 147, 140])
        const n = A.length - 80,
          u = T.length - 40
        for (let i = 0; i < 4; i++) {
          A[n + i * 4] = A[n + i * 4 + 1] = A[n + i * 4 + 3] = 0
          A[n + i * 4 + 2] = 10
          T[u + i * 2] = P[P.length - 60 + i * 3]
          T[u + i * 2 + 1] = P[P.length - 58 + i * 3]
        }
      } else {
        const n = Math.max(2, Math.round(H / 0.16))
        for (let i = 0; i < n; i++) {
          const y = s.ya - (H * i) / n
          bar(...at(i / n), ...at((i + 1) / n), h, y, y, H / n + 0.55, [150, 147, 140])
        }
      }
    }
    const pave = (a, b, c, d) => {
      quad(a, b, c, d, [0, 1, 0], [104, 103, 101])
      const n = A.length - 16,
        u = T.length - 8
      ;[a, b, c, d].forEach((q, i) => {
        A[n + i * 4] = A[n + i * 4 + 1] = A[n + i * 4 + 3] = 0
        A[n + i * 4 + 2] = 10
        T[u + i * 2] = q[0]
        T[u + i * 2 + 1] = q[2]
      })
    }
    for (const r of this.aprons || [])
      for (let k = 1; k < r.length; k++) {
        const q = r[k - 1],
          e = r[k],
          a = [q[0] - r.n[0], q[1] - 0.02, q[2] - r.n[1]],
          b = [e[0] - r.n[0], e[1] - 0.02, e[2] - r.n[1]],
          c = [e[3], e[4] + 0.01, e[5]],
          d = [q[3], q[4] + 0.01, q[5]],
          up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0
        if (up) pave(a, b, c, d)
        else pave(d, c, b, a)
      }
    const gates = []
    for (const h of this.halls) {
      if (h.own) continue
      let len = 0
      h.p.forEach((q, i) => {
        if (i) len += Math.hypot(q[0] - h.p[i - 1][0], q[1] - h.p[i - 1][1])
      })
      const z = h.p.at(-1),
        open = h.a && h.b && Math.hypot(z[0] - h.p[0][0], z[1] - h.p[0][1]) > len * 0.985 ? 1 : 0,
        run = { D: open ? Math.max(2, Math.min(40, len)) : 9, open },
        H = 2.9,
        pl = [158, 152, 142],
        v = (q, y) => [q[0], q[2] + y, q[1]]
      for (let i = 1; i < h.p.length; i++) {
        const a = h.l[i - 1],
          b = h.l[i],
          c = h.r[i - 1],
          d = h.r[i],
          f = (p, q, o) => {
            const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
            return [(-(q[1] - p[1]) / l) * o, 0, ((q[0] - p[0]) / l) * o]
          }
        quad(v(a, -0.3), v(b, -0.3), v(b, H), v(a, H), f(a, b, 1), pl)
        quad(v(d, -0.3), v(c, -0.3), v(c, H), v(d, H), f(c, d, -1), pl)
        quad(v(a, H), v(b, H), v(d, H), v(c, H), [0, -1, 0], pl)
      }
      for (const [e, n] of [
        [h.a, h.p[1]],
        [h.b, h.p.at(-2)]
      ]) {
        if (!e) continue
        const y = e === h.a ? h.p[0][2] : h.p.at(-1)[2]
        let ux = 0,
          uz = 0,
          bd = 1
        for (const s of this.W.segs(e[0], e[1])) {
          const dx = s[2] - s[0],
            dz = s[3] - s[1],
            l2 = dx * dx + dz * dz || 1,
            t = clamp(((e[0] - s[0]) * dx + (e[1] - s[1]) * dz) / l2, 0, 1),
            d = Math.hypot(e[0] - s[0] - dx * t, e[1] - s[1] - dz * t)
          if (d < bd) {
            bd = d
            const l = Math.sqrt(l2)
            ux = dx / l
            uz = dz / l
          }
        }
        if (bd === 1) continue
        let ox = uz,
          oz = -ux,
          ix = n[0] - e[0],
          iz = n[1] - e[1]
        const il = Math.hypot(ix, iz) || 1
        if (ox * ix + oz * iz > 0) {
          ox = -ox
          oz = -oz
        }
        const k = Math.max(0.5, Math.abs(ox * ix + oz * iz) / il),
          rx = oz,
          rz = -ox,
          gate = (w, h0, h1, o, col) => {
            const P = (s, y) => [e[0] + rx * w * s + ox * o, y, e[1] + rz * w * s + oz * o]
            quad(P(-1, y + h0), P(1, y + h0), P(1, y + h1), P(-1, y + h1), [ox, 0, oz], col)
          }
        gate(h.w / k + 0.22, -0.6, H + 0.24, 0.05, [150, 147, 140])
        gates.push({ e, y, rx, rz, ox, oz, w: h.w / k, H, ...run })
      }
    }
    if (gates.length) this.scene.add(gateways(gates))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(Q), 4, true))
    g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(A), 4))
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(C), 4, true))
    g.setIndex(I)
    const m = new THREE.Mesh(g, this.W.buildMat)
    m.name = 'steps'
    m.receiveShadow = true
    m.castShadow = true
    m.frustumCulled = false
    this.scene.add(m)
    this.mesh = m
  }
}
