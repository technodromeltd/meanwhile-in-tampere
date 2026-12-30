// The doors of the places one can enter, the market hall and the cathedral: loads a room (hall.js, church.js) when somebody comes near its door, lets him in and out, and keeps the city still while he is inside.
import * as THREE from 'three'
import { U } from './shared.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { propMat } from './models.js'
import { photo } from './texgpu.js'
import { stoneGate } from './stonegate.js'
// where one stands outside, and where one looks when coming out. 0: under the sign on Hämeenkatu, 1: Hallituskatu
const DOORS = [
    { x: -210.8, z: 116.2, yaw: 0.16, n: 'Hämeenkatu' },
    { x: -191.5, z: 215.4, yaw: 0.15 + Math.PI, n: 'Hallituskatu' }
  ],
  ORG = new THREE.Vector3(-200.3, 0, 156.2),
  $ = (s) => document.querySelector(s)
// The entrance under the sign on Hämeenkatu: dark wooden doors standing open, behind them a view into the hall. The view is a picture taken from the threshold (summer day, winter evening),
// looked up by the direction of the eye as if it hung 9 m further in, so it moves behind the frame as a real room does.
const portal = (y0, r) => {
  const P = [],
    WOOD = [0.085, 0.03, 0.018],
    ST = [0.3, 0.31, 0.32],
    BR = [0.42, 0.27, 0.08],
    b = (x0, x1, a, c, z0, z1, k = WOOD) => {
      const g = new THREE.BoxGeometry(x1 - x0, c - a, z1 - z0).translate((x0 + x1) / 2, (a + c) / 2, (z0 + z1) / 2),
        n = g.attributes.position.count
      g.setAttribute(
        'color',
        new THREE.BufferAttribute(
          new Float32Array(n * 3).map((_, i) => k[i % 3]),
          3
        )
      )
      g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n), 1))
      P.push(g)
    }
  b(-1.86, 1.86, 3.02, 3.22, 0.26, 0.64)
  b(-1.92, 1.92, 3.22, 3.28, 0.26, 0.7)
  b(-1.65, 1.65, 2.36, 2.48, 0.3, 0.54)
  b(-1.9, 1.9, -0.06, 0.03, 0.26, 0.95, [0.17, 0.16, 0.15])
  for (const x of [-0.85, 0, 0.85]) b(x - 0.03, x + 0.03, 2.48, 3.02, 0.36, 0.5)
  for (const s of [-1, 1]) {
    const q = (u, v, ...r) => b(Math.min(s * u, s * v), Math.max(s * u, s * v), ...r)
    q(1.65, 1.86, 0, 3.02, 0.26, 0.64)
    q(1.52, 1.65, 0, 2.36, 0.38, 0.47)
    q(0.85, 0.98, 0, 2.36, 0.38, 0.47)
    q(0.98, 1.52, 2.23, 2.36, 0.38, 0.47)
    q(0.98, 1.52, 0, 0.98, 0.39, 0.46)
    q(1.02, 1.48, 0.08, 0.5, 0.46, 0.468, ST)
    q(0.9, 0.93, 0.95, 1.65, 0.5, 0.53, BR)
    for (const y of [0.98, 1.6]) q(0.9, 0.93, y, y + 0.03, 0.46, 0.51, BR)
    q(1.235, 1.265, 0.98, 2.23, 0.4, 0.45)
    // the open leaf of each pair, folded out against the frame
    q(0.8, 0.85, 0, 2.36, 0.42, 1.18)
    q(0.795, 0.8, 0.08, 0.5, 0.5, 1.1, ST)
  }
  const g = new THREE.Group(),
    pic = (n, i) => {
      const t = new THREE.DataTexture(new Uint8Array([70, 60, 50, 255]), 1, 1)
      t.needsUpdate = true
      photo(r, import.meta.env.BASE_URL + 'photo/hall/' + n, 0, 0, { plain: true, flip: true, an: 4 })
        .then((x) => {
          if (g.userData.v.t.value === t) g.userData.v.t.value = x
          T[i] = x
        })
        .catch((e) => console.warn('hall door:', e.message))
      return t
    },
    T = [pic('door.webp', 0), pic('door2.webp', 1)],
    m = new THREE.Mesh(mergeGeometries(P), propMat({ r: 0.45, m: 0.05 })),
    v = new THREE.Mesh(
      new THREE.PlaneGeometry(3.32, 3.04).translate(0, 1.51, 0.36),
      new THREE.ShaderMaterial({
        uniforms: {
          t: { value: T[0] },
          k: { value: 0.6 },
          e: { value: new THREE.Vector3() },
          s: { value: new THREE.Vector3() }
        },
        vertexShader:
          'varying vec3 P; void main(){ P=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'uniform sampler2D t; uniform float k; uniform vec3 e,s; varying vec3 P; void main(){ vec3 d=normalize(P-e); vec3 h=P+d*(9./max(.2,-d.z)); vec2 u=vec2(h.x/9.,(h.y-1.62)/9.)/vec2(TX,TY)*.5+.5; vec3 c=pow(texture2D(t,clamp(u,.004,.996)).rgb,vec3(1.85)); c*=k; bool gl=abs(P.x)>.85||P.y>2.4; if(gl) c=c*.72+s*(.05+.6*pow(1.-abs(d.z),4.)); else c*=.55+.45*smoothstep(0.,.5,P.y); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
      })
    )
  const ty = Math.tan((62 * Math.PI) / 360)
  v.material.defines = { TX: ((ty * 1512) / 860).toFixed(4), TY: ty.toFixed(4) }
  m.receiveShadow = true
  g.add(m, v)
  g.name = 'hall door'
  g.position.set(-210.4, y0, 119)
  g.rotation.y = 0.1633 + Math.PI
  g.updateMatrixWorld(true)
  const I = g.matrixWorld.clone().invert()
  v.onBeforeRender = (r, sc, cam) => {
    v.material.uniforms.e.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(I)
    v.material.uniformsNeedUpdate = true
  }
  g.userData.v = v.material.uniforms
  g.userData.T = T
  return g
}
// a place: its doors (where one stands outside, where one looks when coming out), its room, what is said inside; pass: both sides of a gate house in the wall before it, which the model of the city has closed
const PLACES = [
  {
    id: 'market hall',
    doors: DOORS,
    org: ORG,
    room: () => import('./hall.js').then((m) => m.Hall),
    s: 'enter the market hall',
    high: 95,
    low: 45,
    portal,
    told: ['Kauppahalli', 'The market hall of Tampere, open since 1901. Walk up to a counter to buy something.', 6500],
    hud: ['Kauppahalli', 'market hall, Hämeenkatu 19, opened in 1901']
  },
  {
    id: 'cathedral',
    doors: [{ x: 366.5, z: -442.55, yaw: Math.PI / 2 + 0.15, n: 'Tuomiokirkonkatu' }],
    pass: [
      { x: 353.2, z: -441.6, yaw: Math.PI / 2 + 0.15, s: 'go through the gate to the cathedral' },
      { x: 361, z: -441.9, yaw: 0.15 - Math.PI / 2, s: 'go through the gate to the street' }
    ],
    org: new THREE.Vector3(368.3, 0, -442.8),
    room: () => import('./church.js').then((m) => m.Church),
    s: 'enter the cathedral',
    high: 85,
    low: 45,
    told: [
      'Tuomiokirkko',
      'Tampere Cathedral, built of granite by Lars Sonck and opened in 1907. The paintings are by Hugo Simberg and Magnus Enckell. Two doors under the gallery lead up the stairs.',
      9000
    ],
    hud: ['Tuomiokirkko', 'cathedral by Lars Sonck, 1907']
  },
  {
    id: 'Nokia Arena',
    doors: [{ x: 659.6, z: 518.6, yaw: -1.234, n: 'Ratapihankatu' }],
    org: new THREE.Vector3(609.4, 0, 546.5),
    room: () => import('./arena.js').then((m) => m.Arena),
    s: 'enter Nokia Arena',
    high: 75,
    low: 40,
    show: (d, o, q) => {
      if (d < 240 && !q.sd)
        q.sd = import('./arenadoor.js')
          .then((m) => (q.dr = new m.ArenaDoor(o)))
          .catch((e) => console.warn('arena door:', e.message))
      q.dr?.frame(d)
    },
    told: [
      'Nokia Arena',
      'Tappara plays Ilves tonight, the derby of Tampere. Go through an opening of the corridor to the stands and take a seat, or walk down to the ice and play yourself.',
      9500
    ],
    hud: ['Nokia Arena', 'Kansikatu 3, opened in 2021']
  }
]
export class HallGate {
  constructor(o) {
    this.o = o
    this.in = false
    this.P = PLACES.map((q) => ({ ...q, state: 'far', t: Math.random() }))
    this.k = 0
    this.t = 0
    this.busy = 0
    const f = (this.f = document.createElement('div'))
    f.style.cssText =
      'position:fixed;inset:0;background:#0b0a09;opacity:0;pointer-events:none;transition:opacity .28s;z-index:4'
    document.body.append(f)
  }
  get at() {
    return this.P[this.k]
  } // the place one is in, or was in last
  get h() {
    return this.at.h
  }
  get state() {
    return this.at.state
  }
  near(d, q = this.at) {
    const S = this.o.S
    for (let i = 0; i < q.doors.length; i++) if (Math.hypot(q.doors[i].x - S.p.x, q.doors[i].z - S.p.z) < d) return i
    return -1
  }
  load(q = this.at) {
    return (q.p ||=
      (q.state = 'loading') &&
      q
        .room()
        .then((R) => new R({ org: q.org, exit: (i) => this.go(i, false), fade: (f) => this.fade(f), ...this.o }).load())
        .then((h) => {
          q.h = h
          q.state = 'ready'
        })
        .catch((e) => {
          q.state = 'failed'
          console.warn(q.id + ':', e.message)
        }))
  }
  offer() {
    if (this.in) return this.busy ? null : this.h.offer()
    const S = this.o.S
    if (S.mode !== 'walk' || this.busy) return null
    for (let k = 0; k < this.P.length; k++) {
      const q = this.P[k],
        i = this.near(4.6, q)
      if (i >= 0 && Math.abs(S.p.y - this.o.W.ground(q.doors[i].x, q.doors[i].z)) <= 3)
        return { t: 'hall', in: i, k, s: q.s }
      for (const j of q.pass ? [0, 1] : [])
        if (Math.hypot(q.pass[j].x - S.p.x, q.pass[j].z - S.p.z) < 2.4)
          return { t: 'hall', pass: q.pass[1 - j], s: q.pass[j].s }
    }
    return null
  }
  use(n) {
    if (this.in) return this.h.use(n)
    if (n.pass)
      return this.fade(() => {
        this.o.tp(n.pass.x, n.pass.z, n.pass.yaw)
        this.o.S.pitch = 0
      })
    this.go(n.in, true, n.k)
  }
  dark(on) {
    this.f.style.opacity = on ? 1 : 0
    return new Promise((r) => setTimeout(r, on ? 300 : 0))
  }
  async fade(f) {
    if (this.busy) return
    this.busy = 1
    await this.dark(1)
    f()
    await new Promise((r) => setTimeout(r, 120))
    this.dark(0)
    this.busy = 0
  } // stairs inside a place
  async go(i, into, k = this.k) {
    if (this.busy) return
    this.busy = 1
    await this.dark(1)
    const S = this.o.S
    this.k = k
    const q = this.at
    if (into) {
      await this.load(q)
      if (q.h) {
        q.h.enter(i)
        this.in = true
        const s = this.o.sound
        s.x && s.thump(0.3, 140, 0.25)
        if (!q.said) {
          q.said = 1
          this.o.toast(...q.told)
        }
      }
    } else {
      q.h.leave()
      this.in = false
      const d = q.doors[i]
      this.o.tp(d.x, d.z, d.yaw)
      S.pitch = 0
      const s = this.o.sound
      s.x && s.thump(0.3, 140, 0.25)
    }
    await new Promise((r) => setTimeout(r, 120))
    this.dark(0)
    this.busy = 0
  }
  quit() {
    if (this.in) {
      this.h.leave()
      this.in = false
    }
  } // the map takes one elsewhere
  key(c) {
    return this.h.key?.(c) || c === 'KeyF' || (this.busy && (c === 'KeyE' || c === 'KeyP'))
  } // no flying in here
  // the open entrance on Hämeenkatu
  gate(dt, q) {
    if ((this.t2 = (this.t2 || 0) - dt) < 0) {
      this.t2 = 0.5
      const p = this.o.S.p,
        d = Math.hypot(p.x + 210.4, p.z - 119)
      if (d < 190 && !this.d) this.o.scene.add((this.d = q.portal(this.o.W.ground(-210.6, 117.9), this.o.renderer)))
      if (this.d) {
        this.d.visible = d < 190
        const e = this.o.sky.dir.y,
          l = Math.max(0, Math.min(1, (e + 0.1) / 0.5)),
          u = this.d.userData.v
        u.t.value = this.d.userData.T[this.o.S.snow || e < -0.07 ? 1 : 0]
        u.k.value = 0.86 - 0.24 * l // the second picture: winter coats, dark lantern
        u.s.value.set(0.5, 0.6, 0.75).multiplyScalar(0.03 + l)
      }
    }
  }
  frame(dt) {
    if (!this.in) {
      for (const q of this.P) {
        if (q.show) q.show(Math.hypot(q.doors[0].x - this.o.S.p.x, q.doors[0].z - this.o.S.p.z), this.o, q)
        else if (q.portal) this.gate(dt, q)
        else {
          const p = this.o.S.p,
            d = Math.hypot(p.x - 356, p.z + 441)
          if (d < 240 && !this.sg) this.o.scene.add((this.sg = stoneGate()))
          if (this.sg) this.sg.visible = d < 260
        }
        /* granite and a gate of boards on the gate house */ if (q.state === 'far' && (q.t -= dt) < 0) {
          q.t = 0.7
          if (
            this.o.S.play &&
            this.o.S.mode === 'walk' &&
            !this.o.S.mount &&
            this.near(this.o.low ? q.low : q.high, q) >= 0
          )
            this.load(q)
        }
      }
      return false
    }
    const S = this.o.S
    if (S.photo?.on) dt = S.photo.tick(dt)
    S.time += dt
    U.uTime.value = S.time
    S.hour = (S.hour + dt / 150) % 24
    this.h.frame(dt)
    if ((this.t -= dt) < 0) {
      this.t = 0.2
      this.hud()
    }
    return true
  }
  hud() {
    const S = this.o.S,
      I = this.o.input,
      h = Math.floor(S.hour),
      m = Math.floor((S.hour % 1) * 60),
      n = this.offer(),
      e = $('#prompt')
    const T = this.h.hud?.() || this.at.hud
    $('#street').textContent = T[0]
    $('#sub').textContent = T[1]
    $('#clock b').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    $('#clock span').textContent =
      `${S.snow ? '14 February' : '15 July'}, ${['clear', 'overcast', S.snow ? 'snow' : 'rain'][S.weather]}`
    e.classList.toggle('on', !!n)
    if (n) e.innerHTML = I.touch && !I.pad ? n.s[0].toUpperCase() + n.s.slice(1) : `<kbd>${I.pad || 'E'}</kbd>${n.s}`
    $('#speed').classList.remove('on')
    this.o.drawMini()
  }
}
