// The people in the seats of Nokia Arena: thousands of cards from pictures of the game's own people (photo/arena/people.webp: every one from five sides, sitting, talking, standing, cheering),
// the ones close by are real figures with the same clothes. They jump up when their team scores.
import * as THREE from 'three'
import { at, where, LEN, AISLE, ROW, TOP, WALL, HALL, GATE, DOOR_S } from './arenageo.js'
import { cheerClip } from './arenaclip.js'
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  rnd = (s) => () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
export const CARD_V = `attribute vec4 iS,iC; varying vec2 vU; varying vec3 vE; uniform vec4 uAt,uGo; uniform float uSec; LIGHT
void main(){ vec3 c=iS.xyz,r=uEye-c; float a=atan(r.x,r.z)-iS.w; a-=floor(a/6.28318+.5)*6.28318; float v=floor(abs(a)/.7853982+.5),m=a<0.?-1.:1.; float ph=iC.y,ch=floor(iC.x+.5),tm=floor(iC.z+.5); bool fan=tm>1.5; if(fan) tm-=2.; float t=uGo.x-ph*.9,ps=0.; bool mine=uGo.x>=0.&&abs(uGo.y-tm)<.5&&ph<.96; float up=0.;
 ps=fract(uSec*.043+ph*7.)<.34?1.:0.; if(fan){ ps=fract(uSec*(.07+ph*.05)+ph*5.)<.4?3.:2.; up=ps>2.5?abs(sin(uSec*5.2+ph*1.5))*.06:0.; if(uGo.x>=0.&&uGo.x<9.&&abs(uGo.y-tm)>.5){ ps=2.; up=0.; } } if(mine&&t>0.&&t<6.5+ph*3.){ ps=t<4.5+ph*2.5&&fract(ph*13.)<.82?3.:2.; up=abs(sin(uSec*(6.+ph*3.)+ph*20.))*.13*smoothstep(5.,2.,t)*step(2.5,ps); } else if(!fan&&uGo.z>.5&&fract(ph*31.)<.16){ ps=2.; }
 float s=iC.w; vec3 f=normalize(vec3(r.x,0.,r.z)),x=vec3(f.z,0.,-f.x)*m; vec2 q=position.xy; vec3 p=c+x*q.x*uAt.z*s+vec3(0.,1.,0.)*(q.y*uAt.w*s+up-.02)+f*(ps<1.5?.10:.0); float cell=(ch*4.+ps)*5.+min(v,4.); float col=mod(cell,uAt.x),row=floor(cell/uAt.x); vec2 e=vec2(.5+q.x*.985,mix(.008,.992,q.y)); vU=vec2((col+e.x)/uAt.x,1.-(row+1.-e.y)/uAt.y); vec3 n=normalize(vec3(sin(iS.w),.9,cos(iS.w))); vE=lightAt(c+vec3(0.,1.,0.),n)*(.80+.42*fract(ph*17.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`
export const CARD_F = `varying vec2 vU; varying vec3 vE; uniform sampler2D tP; void main(){ vec4 c=texture2D(tP,vU); float w=fwidth(c.a)+.02; if((c.a-.42)/w+.5<.5) discard; vec3 k=c.rgb/max(c.a,.35); gl_FragColor=vec4(k*k*1.25*vE,1.);`
export class Stand {
  constructor(A, H, low) {
    this.A = A
    this.H = H
    this.low = low
    this.list = []
    this.F = A.crowd.folk
    this.P = null
    this.nt = 0
    this.empty = H.seats.filter((s) => !s[4] && s[6] === 1 && s[5] % 3 === 1)
  } // free seats beside the stairs for the visitor, in every third row
  async load(DIR, u, mat, add, LIGHT, END) {
    const J = await fetch(DIR + 'people.json').then((r) => {
      if (!r.ok) throw new Error('people.json')
      return r.json()
    })
    this.J = J
    const im = await createImageBitmap(await (await fetch(DIR + 'people.webp')).blob(), {
      premultiplyAlpha: 'premultiply',
      colorSpaceConversion: 'none',
      imageOrientation: 'flipY',
      ...(this.low ? { resizeWidth: J.w / 2, resizeHeight: J.h / 2 } : {})
    })
    const tP = new THREE.Texture(im)
    tP.flipY = false
    tP.premultiplyAlpha = false
    tP.anisotropy = 2
    tP.minFilter = THREE.LinearMipmapLinearFilter
    tP.generateMipmaps = true
    tP.needsUpdate = true
    const R = rnd(312),
      S = this.H.seats,
      n = J.n,
      T = J.looks.map((l) => l.t)
    const by = [0, 1, 2].map((k) => T.map((t, i) => (t === k ? i : -1)).filter((i) => i >= 0)),
      out = []
    this.used = new Map()
    S.forEach((s, i) => {
      const [x, y, z, a, r, row, j] = s
      if (!r && j === 1 && row % 3 === 1) return
      const block = Math.sin(s[7] * 0.37 + r) * 0.5 + Math.sin(s[7] * 0.11 + 2) * 0.5,
        full = r ? 0.8 + 0.1 * block : row > 17 ? 0.86 : 0.955
      const fan = !r && Math.abs(x) > 30 && Math.abs(z) < 8.8 && row > 1 && row < 14
      if (R() > (fan ? 0.99 : full)) return
      const away = x > 18 && z > -4 ? 0.92 : x < -18 && z < 4 ? 0.06 : 0.42 + 0.12 * block,
        team = fan ? (x > 0 ? 1 : 0) : R() < away ? 1 : 0
      const pool = fan || R() < (x > 18 && z > -4 ? 0.62 : x < -18 && z < 4 ? 0.6 : 0.24) ? by[team] : by[2]
      let c = pool[(R() * pool.length) | 0],
        w = this.used.get(i - 1)
      if (c === w) c = pool[(R() * pool.length) | 0]
      const u_ = this.used
      u_.set(i, c)
      out.push([
        x + (R() - 0.5) * 0.1,
        y,
        z + (R() - 0.5) * 0.06,
        a + (R() - 0.5) * 0.5,
        c,
        R(),
        team + (fan ? 2 : 0),
        0.93 + R() * 0.13,
        s
      ])
    })
    this.list = out
    const g = new THREE.InstancedBufferGeometry(),
      N = out.length,
      A = new Float32Array(N * 4),
      C = new Float32Array(N * 4)
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)
    )
    g.setIndex([0, 1, 2, 0, 2, 3])
    out.forEach((o, i) => {
      A.set(o.slice(0, 4), i * 4)
      C.set([o[4], o[5], o[6], o[7]], i * 4)
    })
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(A, 4))
    g.setAttribute('iC', (this.C = new THREE.InstancedBufferAttribute(C, 4)))
    g.instanceCount = N
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    Object.assign(u, {
      tP: { value: tP },
      uAt: { value: new THREE.Vector4(J.cols, J.rows, J.mw, J.mh) },
      uGo: { value: new THREE.Vector4(-1, 0, 0, 0) },
      uSec: { value: 0 }
    })
    this.u = u
    this.mesh = add('people', g, mat(CARD_V.replace('LIGHT', LIGHT), CARD_F + END, { side: THREE.DoubleSide }))
    this.A.renderer.initTexture(tP)
  }
  // the nearest free seat
  free_(x, z) {
    let b = null,
      d = 1.55
    for (const s of this.empty) {
      const e = Math.hypot(s[0] - x, s[2] - z)
      if (e < d) {
        d = e
        b = s
      }
    }
    return b
  }
  // ---- real figures: in the corridor and in the seats close to the eye
  enter() {
    this.F.act = []
    this.F.live = []
    this.P = null
    this.nt = 0
    this.real = new Map()
    this.folk()
  }
  leave() {
    this.show([...(this.real?.keys() || [])], true)
    this.real = null
    this.P = null
    cheerClip(this.F, this.A.renderer, false)
  }
  show(l, on) {
    if (!this.C) return
    for (const i of l) this.C.array[i * 4 + 3] = on ? this.list[i][7] : 0
    if (l.length) this.C.needsUpdate = true
  }
  folk() {
    const F = this.F,
      A = this.A
    if (!F.on || this.P) return
    cheerClip(F, A.renderer, true)
    const near = [],
      act = [],
      live = [],
      Y0 = A.g.position.y,
      T = new THREE.Vector3(),
      rot = A.g.rotation.y,
      R = rnd(77)
    const mk = (x, y, z, a, clip) => {
      A.world(x, z, T)
      const c = {
        x: T.x,
        z: T.z,
        y: Y0 + y,
        a: a + rot + Math.PI,
        clip,
        ph0: R(),
        still: true,
        bench: true,
        lx: x,
        lz: z
      }
      this.dress(c, near)
      near.push(c)
      return c
    }
    // small groups before the counters and by the pillars, a few on their way
    for (let i = 0; i < (this.low ? 5 : 16); i++) {
      const g = i < 7 ? DOOR_S + (R() - 0.5) * 46 : R() * LEN,
        d = 24.6 + R() * 5.4,
        p = at(g, d, {})
      if (Math.hypot(p.x - 61, p.z) < 3 || A.H.M.cols.some((c) => Math.hypot(c[0] - p.x, c[1] - p.z) < 1.5)) continue
      const n = 1 + ((R() * 2.6) | 0),
        a0 = R() * 6.28
      for (let k = 0; k < n; k++) {
        const a = a0 + (k * 6.28) / n,
          r = n > 1 ? 0.52 : 0
        act.push(
          mk(
            p.x + Math.sin(a) * r,
            HALL.y,
            p.z + Math.cos(a) * r,
            a + Math.PI + (R() - 0.5) * 0.4,
            ['wait', 'chat', 'pocket', 'fold', 'text', 'talk'][(R() * 6) | 0]
          )
        )
      }
    }
    for (let i = 0; i < (this.low ? 2 : 6); i++) {
      const c = mk(0, HALL.y, 0, 0, 'walk')
      c.s_ = DOOR_S + (R() - 0.5) * 60
      c.d_ = 25.2 + R() * 4
      c.dr = R() < 0.5 ? 1 : -1
      c.v = 0.95 + R() * 0.35
      c.ph = R()
      c.mv = 1
      const K = F.clip[c.av.g]
      c.k = c.v > 1.1 ? K.walk2 : K.walk
      live.push(c)
    }
    this.P = { act, live, near }
    F.live = live
    this.near(true)
  }
  dress(c, near) {
    const F = this.F
    F.look(c, near.slice(-10))
    const odd = () => c.w4 && (c.w4[1][0] & 4 || (!this.A.S.snow && c.w4[1][0] & 66048))
    for (let k = 0; k < 24 && odd(); k++) F.look(c, near.slice(-10))
    c.e_[1][3] = 1
    c.w = c.s
  }
  near(force) {
    const F = this.F,
      P = this.P,
      A = this.A
    if (!F.on || !P || !this.J) return
    const e = A.u.uEye.value,
      R_ = this.low ? 3.2 : 6.5,
      cap = this.low ? 6 : 26
    const c = []
    if (where(e.x, e.z).d < WALL)
      this.list.forEach((o, i) => {
        const d = Math.hypot(o[0] - e.x, o[1] + 1 - e.y, o[2] - e.z)
        if (d < R_) c.push([d, i])
      })
    c.sort((a, b) => a[0] - b[0])
    const want = new Set(c.slice(0, cap).map((q) => q[1])),
      off = [],
      on = []
    for (const [i, q] of this.real)
      if (!want.has(i)) {
        this.real.delete(i)
        on.push(i)
        q.dead = 1
      }
    let made = 0
    for (const i of want)
      if (!this.real.has(i) && (force || made < 2)) {
        made++
        const o = this.list[i],
          T = A.world(o[0], o[2]),
          l = this.J.looks[o[4]],
          a = F.have.find((v) => v.name === l.n)
        if (!a) continue
        const q = {
          x: T.x,
          z: T.z,
          y: A.g.position.y + o[1],
          a: o[3] + A.g.rotation.y + Math.PI,
          clip: 'sit',
          ph0: o[5],
          still: true,
          bench: true,
          team: o[6] % 2,
          fan: o[6] > 1,
          i
        }
        this.wear(q, a, l, o[7])
        this.real.set(i, q)
        off.push(i)
      }
    this.show(on, true)
    this.show(off, false)
    F.act = [...P.act, ...this.real.values()]
  }
  // the same clothes as on the card
  wear(c, a, l, s) {
    const F = this.F,
      r = F.rnd
    c.av = a
    c.renew = false
    c.kid = false
    c.old = 0
    c.s = s * l.s
    c.m = new Float32Array(16)
    c.e_ = l.e.map((q) => Float32Array.from(q))
    c.e_[1][1] = a.i
    c.e_[1][3] = 1
    c.sn = F.key()
    c.tram = true
    c.D = { m: c.m, e: c.e_, c }
    c.l = 2
    c.w = c.s * l.w
    c.t2 = new Float32Array(4)
    c.gt = r() * 3
    c.fl = l.fl
    c.old = l.old
    c.w4 = l.w4.map((q) => Float32Array.from(q))
    c.u4 = l.u.map((q) => q.slice())
    c.X = [
      { m: c.m, e: [c.e_[0], c.e_[1], c.u4[0], c.u4[1], c.w4[0], c.t2] },
      { m: c.m, e: [c.e_[0], c.e_[1], c.u4[2], c.u4[3], c.w4[1], c.t2] }
    ]
    c.coat = !!l.coat
    c.items = !!l.items
  }
  update(dt) {
    const u = this.u,
      A = this.A
    if (!u) return
    const g = A.T - A.goalT
    u.uSec.value = A.T
    u.uGo.value.set(g < 10 && A.goalBy !== undefined ? g : -1, A.goalWho ?? 0, A.match.state === 'break' ? 1 : 0, 0)
    if (!this.F.on) return
    if (!this.P) this.folk()
    if ((this.nt -= dt) < 0) {
      this.nt = 0.25
      this.near(false)
    }
    if (!this.P) return
    const T = (this.T ||= new THREE.Vector3()),
      rot = A.g.rotation.y,
      p = A.lp,
      s = {}
    this.F.st = 1
    for (const c of this.P.live) {
      const w = (8.5 + c.d_) / 8.5
      at(c.s_, c.d_, s)
      const rd = A.round(c.s_),
        dx = p.x - s.x,
        dz = p.z - s.z,
        near = Math.hypot(dx, dz) < 1.1,
        v = near ? 0 : c.v
      c.mv += ((v ? 1 : 0) - c.mv) * Math.min(1, dt * 5)
      c.s_ += (c.dr * v * dt) / (rd ? w : 1)
      const q = at(c.s_ + c.dr * 1.2, c.d_),
        h = Math.atan2(q.x - s.x, q.z - s.z)
      let col = 0
      for (const k of A.H.M.cols) if (Math.hypot(k[0] - s.x, k[1] - s.z) < 1.8) col = 1
      if (col) c.d_ += (c.d_ > 27.4 ? 1 : -1) * dt * 0.5
      c.d_ = cl(c.d_, 24, 30.2)
      c.lf ??= h
      let e = h - c.lf
      e -= Math.round(e / 6.2832) * 6.2832
      c.lf += e * Math.min(1, dt * 4)
      c.a = c.lf + rot + Math.PI
      A.world(s.x, s.z, T)
      c.x = T.x
      c.z = T.z
      c.y = A.g.position.y + HALL.y
      c.ph += (v * dt) / (c.k.speed * c.k.dur)
      c.ph -= Math.floor(c.ph)
    }
    for (const c of this.real.values()) {
      const t = g - c.ph0 * 0.9,
        up = A.goalBy !== undefined && c.team === A.goalWho && t > 0 && t < 6.5 + c.ph0 * 3
      c.clip = up
        ? t < 4.5 + c.ph0 * 2.5 && (c.ph0 * 13) % 1 < 0.82 && this.F.clip.m.cheer
          ? 'cheer'
          : 'wait'
        : c.fan
          ? !(A.goalBy !== undefined && c.team !== A.goalWho && g > 0 && g < 9) &&
            (A.T * (0.07 + c.ph0 * 0.05) + c.ph0 * 5) % 1 < 0.4 &&
            this.F.clip.m.cheer
            ? 'cheer'
            : 'wait'
          : (A.T * 0.043 + c.ph0 * 7) % 1 < 0.34
            ? 'table'
            : 'sit'
    }
  }
}
void AISLE
void ROW
void TOP
void GATE
