import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAL } from './quality.js'
import { patch } from './shared.js'
import { POST } from './solids.js'
import { warm } from './crowdgpu.js'
import { Ride } from './tramride.js'
import { CARS, FLOOR, toWorld } from './cabinlayout.js'
import { LINE } from './tramway.js'
import { STOPS } from './tramnet.js'
// What tells about the trams: the line at the edge of the screen, the displays at the stops, stops and trams on the maps, announcements
// and door sounds, and the people who get in and out while the player is near.
const LOW = QUAL.low,
  FONT = '"Avenir Next","Segoe UI",system-ui,sans-serif',
  el = (h) => {
    const d = document.createElement('div')
    d.innerHTML = h
    return d.firstChild
  },
  wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307
const key = (s) => s.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ /g, '')
// Recorded in Finnish with Supertonic 3 F5. Only nearby lines and stops are prefetched.
const stopNames = new Set(Object.values(STOPS).flatMap((line) => line.stops))
const SOUNDS = [
  'gong',
  'ding',
  'warn',
  'door_open',
  'door_shut',
  'bell',
  'last',
  'l_1w',
  'l_1e',
  'l_3w',
  'l_3e',
  ...Array.from(stopNames, (name) => 'n_' + key(name))
]
const CSS = `#tram{position:absolute;left:50%;top:20px;transform:translate(-50%,-8px);background:var(--plate);border-radius:8px;padding:9px 14px 10px;min-width:236px;max-width:min(430px,46vw);opacity:0;transition:opacity .3s,transform .3s;font-variant-numeric:tabular-nums}#tram.on{opacity:1;transform:translate(-50%,0)}#tram .h{display:flex;align-items:center;gap:9px;font-size:14px;color:var(--dim)}#tram .h i{margin-left:auto;font-style:normal;color:#fff;background:var(--red);border-radius:4px;padding:1px 8px;font-size:13px}#tram b.l{display:inline-block;min-width:22px;text-align:center;background:var(--red);color:#fff;border-radius:4px;font-weight:700;font-size:15px;line-height:22px}#tram .n{font-size:22px;font-weight:600;line-height:1.2;margin-top:5px;display:flex;gap:14px;align-items:baseline}#tram .n span,#tram .r span:last-child{margin-left:auto;font-size:15px;color:var(--dim);font-weight:500}#tram .s{font-size:13px;color:var(--dim);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tram .r{display:flex;gap:10px;align-items:center;margin-top:5px;font-size:16px}#tram .r span:last-child{color:#fff;font-size:16px}#job:not(:empty)~#tram{top:58px}#tram .n,#tram .r{white-space:nowrap}@media (max-width:1000px){#tram,#job:not(:empty)~#tram{top:auto;bottom:27%;min-width:200px;max-width:300px}#tram .s{display:none}}
.touch #tram{top:auto;bottom:74px;min-width:200px;padding:6px 11px 7px;max-width:min(330px,44vw)}.touch #tram .n{font-size:17px;margin-top:2px}.touch #tram .r{font-size:14px;margin-top:3px}.touch #tram .h{font-size:12px}.touch #tram.in{display:flex;align-items:center;gap:10px;min-width:0;padding:6px 12px 6px 7px}.touch #tram.in .h span,.touch #tram.in .s{display:none}.touch #tram.in .n{margin-top:0;white-space:nowrap}.touch #tram .r:nth-child(3){display:none}.touch #job:not(:empty)~#tram{top:auto;bottom:122px}@media (orientation:portrait){.touch #tram{bottom:210px;max-width:min(330px,84vw)}.touch #prompt{left:calc(50vw - 55px)}}`

export class Show {
  constructor(ride, o) {
    Object.assign(this, {
      r: ride,
      S: o.S,
      W: o.W,
      sound: o.sound,
      M: o.M,
      folk: o.crowd.folk,
      crowd: o.crowd,
      solids: o.solids,
      renderer: o.renderer,
      scene: o.scene,
      toast: o.toast,
      camera: o.camera
    })
    this.o = {}
    this.q = []
    this.hints = 0
    this.hintT = 6
    this.txt = ''
    this.crew = []
    this.spare = []
    this.mt = 0
    ride.hear = (e, t, x) => this.hear(e, t, x)
    ride.show = () => this.half()
    ride.crew = this
    const st = document.createElement('style')
    st.textContent = CSS
    document.head.append(st)
    this.box = el('<div id="tram"><div class="h"></div><div class="c"></div></div>')
    document.querySelector('#hud').append(this.box)
    this.big = document.querySelector('#map')
    this.posts()
    this.signs()
    const N = [this.post, this.sg, ...this.leds.map((l) => l.s)]
    warm(o.renderer, o.scene, o.camera, N).then(() => N.forEach((m) => o.scene.add(m))) // their shaders are ready before they are seen
  }
  // ---------------------------------------------------------------- the line at the edge of the screen
  half() {
    // twice a second
    this.W.tramway.update(this.camera.position)
    const S = this.S,
      r = this.r,
      t = r.on
    let h = '',
      c = ''
    const pl = S.mode === 'walk' ? this.W.tramway.on(S.p.x, S.p.z, 5) : null
    this.pl = pl
    if (t && S.mode === 'tram' && t.w) {
      const w = t.w,
        k = t.k,
        n = w.stop[k],
        stop = t.at,
        rest = w.stop.slice(k + 1, k + 5).map((s) => s.name)
      if (rest.length < 4 && w.open[1] && w.end !== n?.name) rest.push('… ' + w.end)
      h = `<b class="l">${w.no}</b><span>${w.to}</span>${t.stopReq && !stop ? '<i>Stopping</i>' : ''}`
      if (stop)
        c = `<div class="n">${stop.name}<span>${t.last ? 'last stop on this map' : t.st === 'shut' || t.st === 'ready' ? 'doors closing' : t.turn && !t.mid ? 'end of the line' : 'doors open'}</span></div><div class="s">${t.last ? 'Everybody gets off here' : rest.length ? 'Then ' + rest.join(', ') : ''}</div>`
      else if (n)
        c = `<div class="n">${n.name}<span>next stop, ${Ride.time({ s: r.eta(t, w, k) })}</span></div><div class="s">${rest.length ? 'Then ' + rest.join(', ') : 'End of the line'}</div>`
      else c = `<div class="n">${w.end}</div>`
    } else if (pl) {
      h = `<span>Tram stop</span><span style="color:#fff">${pl.name}</span>`
      c = r
        .departures(pl)
        .map((d) => `<div class="r"><b class="l">${d.no}</b><span>${d.to}</span><span>${Ride.time(d)}</span></div>`)
        .join('')
    }
    const on = !!c && S.play && !S.climb,
      s = h + c
    this.box.classList.toggle('on', on)
    this.box.classList.toggle('in', !!t && S.mode === 'tram')
    if (on && s !== this.txt) {
      this.txt = s
      this.box.children[0].innerHTML = h
      this.box.children[1].innerHTML = c
    }
    // a friendly word in the first minutes
    if (S.play && S.mode === 'walk' && this.hints < 3 && r.clock < 900 && (this.hintT -= 0.5) < 0 && !r.told) {
      const [p, D] = this.nearStop(S.p.x, S.p.z, 70)
      if (p && Math.abs(p.way.y(p.m) - S.p.y) < 5) {
        const d = r.departures(p, 1)[0]
        if (d && !d.here && d.s < 150 && d.s > 15) {
          this.hints++
          this.hintT = 100
          this.toast(
            `Raitiovaunu ${d.no}, ${d.to}, ${Ride.time(d)}`,
            D > 12
              ? `Tram stop ${p.name}, ${Math.round(D / 5) * 5} m from here. When the doors open, walk in.`
              : 'When the doors open, walk in. Inside you can walk about and sit down.',
            7500
          )
        }
      }
    }
    if ((this.mt ^= 1) && this.big.classList.contains('on')) this.redraw?.()
    this.led()
    this.crewAway()
    if (!this.solid && this.solids.state === 'ready') {
      this.solid = true
      for (const b of this.W.tramway.board) this.solids.add(POST, b.x, b.z, 0, 0, 0, 0.09, b.y - 0.5, b.y + 2.9)
    }
    const inn = S.mode === 'tram' && !S.cam && t
    r.deaf = inn ? 0.36 + 0.4 * Math.max(t.door[0], t.door[1]) : 1
  }
  nearStop(x, z, R) {
    let b = null,
      bd = R
    for (const p of this.W.tramway.plat) {
      const q = this.W.tramway.pt(p, p.m - 22, 2.6, this.o),
        d = Math.max(0, Math.hypot(q.x - x, q.z - z) - 18)
      if (d < bd) {
        bd = d
        b = p
      }
    }
    return [b, bd]
  }
  // ---------------------------------------------------------------- maps
  // g: the big map in its own pixels, MS pixels per metre; used: places of the names already there
  map(g, MS, used) {
    const M = this.M,
      X = (x) => (x - M.x0) * MS,
      Y = (z) => (z - M.z0) * MS,
      seen = new Set()
    g.save()
    g.font = `600 21px ${FONT}`
    g.textAlign = 'left'
    for (const p of this.W.tramway.plat) {
      if (seen.has(p.name)) continue
      seen.add(p.name)
      const q = this.W.tramway.pt(p, p.m - 24, -1.5, this.o),
        x = X(q.x),
        y = Y(q.z),
        tw = g.measureText(p.name).width
      g.fillStyle = '#fff'
      g.strokeStyle = '#0d1216'
      g.lineWidth = 3
      g.beginPath()
      g.rect(x - 7, y - 7, 14, 14)
      g.fill()
      g.stroke()
      let bx = 0,
        by = 0,
        ok = false
      for (const [ox, oy] of [
        [11, 24],
        [-tw / 2, 27],
        [-11 - tw, 24],
        [11, -12],
        [-11 - tw, -12],
        [-tw / 2, -14],
        [12, 7],
        [-12 - tw, 7]
      ]) {
        bx = x + ox
        by = y + oy
        if (
          bx > 4 &&
          bx + tw < 3840 * MS - 4 &&
          !used.some((u) => bx < u[0] + u[2] + 5 && bx + tw + 5 > u[0] && Math.abs(by - u[1]) < 23)
        ) {
          ok = true
          break
        }
      }
      if (!ok) continue
      used.push([bx, by, tw])
      g.lineWidth = 4
      g.strokeText(p.name, bx, by)
      g.fillStyle = '#d9dedb'
      g.fillText(p.name, bx, by)
    }
    g.textAlign = 'center'
    g.font = `700 17px ${FONT}`
    for (const t of this.r.trams)
      if (t.w && t.hx > M.x0 && t.hx < M.x0 + 3840) {
        const m = t.m[2].position,
          x = X(m.x),
          y = Y(m.z),
          a = Math.atan2(t.hz - m.z, t.hx - m.x)
        g.save()
        g.translate(x, y)
        g.rotate(a)
        g.fillStyle = '#d8342f'
        g.strokeStyle = '#fff'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(19, 0)
        g.lineTo(11, -9)
        g.lineTo(-12, -9)
        g.lineTo(-12, 9)
        g.lineTo(11, 9)
        g.closePath()
        g.fill()
        g.stroke()
        g.restore()
        g.fillStyle = '#fff'
        g.fillText(t.w.no, x, y + 6)
      }
    g.restore()
  }
  pick(x, z) {
    const [p] = this.nearStop(x, z, 26)
    if (!p) return null
    const q = this.W.tramway.pt(p, p.m - 20, 2.6, this.o)
    return [q.x, q.z, Math.atan2(-q.dx, -q.dz) + Math.PI, p]
  }
  // the round map: g is turned and moved so that the player is at 0, 0 and 1 is a pixel of the big map
  mini(g, MS) {
    const S = this.S,
      k = 128
    for (const p of this.W.tramway.plat) {
      if (p.l === 'B' && p.name !== 'Sammonaukio') continue
      const q = this.W.tramway.pt(p, p.m - 24, -1.5, this.o),
        x = (q.x - S.p.x) * MS,
        y = (q.z - S.p.z) * MS
      if (x * x + y * y > k * k) continue
      g.fillStyle = '#fff'
      g.fillRect(x - 3, y - 3, 6, 6)
      g.strokeStyle = '#0d1216'
      g.lineWidth = 1
      g.strokeRect(x - 3, y - 3, 6, 6)
    }
    g.font = `700 9px ${FONT}`
    g.textAlign = 'center'
    for (const t of this.r.trams) {
      if (!t.w) continue
      const m = t.m[2].position,
        x = (m.x - S.p.x) * MS,
        y = (m.z - S.p.z) * MS
      if (x * x + y * y > k * k || (t === this.r.on && S.mode === 'tram')) continue
      g.save()
      g.translate(x, y)
      g.fillStyle = '#d8342f'
      g.strokeStyle = '#fff'
      g.lineWidth = 1.2
      g.beginPath()
      g.arc(0, 0, 6.4, 0, 7)
      g.fill()
      g.stroke()
      g.rotate(-S.yaw)
      g.fillStyle = '#fff'
      g.fillText(t.w.no, 0, 3.2)
      g.restore()
    }
  }
  // ---------------------------------------------------------------- displays at the stops
  posts() {
    const B = this.W.tramway.board,
      box = (w, h, d, x, y, z, c) => {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
        g.translate(x, y, z)
        const n = g.attributes.position.count,
          a = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) a.set(c, i * 3)
        g.setAttribute('color', new THREE.BufferAttribute(a, 3))
        return g
      },
      D = [0.045, 0.048, 0.052],
      g = mergeGeometries([
        box(0.11, 2.95, 0.11, -0.62, 1.475, 0, D),
        box(1.22, 0.5, 0.13, 0.06, 2.62, 0, D),
        box(1.3, 0.035, 0.2, 0.06, 2.89, 0, [0.09, 0.095, 0.1])
      ])
    const m = patch(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3 }),
        {
          fm: 'float sn_=uSnow*step(.6,gN.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),sn_); gE=diffuseColor.rgb*lampL(vW,.6);'
        },
        'trampost'
      ),
      q = (this.post = new THREE.InstancedMesh(g, m, B.length)),
      M = new THREE.Matrix4()
    B.forEach((b, i) => {
      b.y = b.p.out ? b.p.way.y(b.p.m - 17.6) + 0.38 : this.W.ground(b.x, b.z, b.p.way.y(b.p.m) + 0.8)
      M.makeRotationY(b.a).setPosition(b.x, b.y, b.z)
      q.setMatrixAt(i, M)
    })
    q.castShadow = q.receiveShadow = true
    q.computeBoundingSphere()
    q.name = 'tram stop displays'
    this.scene.add(q)
    this.leds = [0, 1].map(() => {
      const c = document.createElement('canvas')
      c.width = 512
      c.height = 192
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      const mt = new THREE.MeshBasicMaterial({ map: t }),
        f = new THREE.PlaneGeometry(1.12, 0.42),
        a = f.clone().translate(0, 0, 0.069),
        b = f.clone().rotateY(Math.PI).translate(0, 0, -0.069),
        s = new THREE.Mesh(mergeGeometries([a, b]), mt)
      s.visible = false
      s.name = 'tram stop led'
      this.scene.add(s)
      return { c, t, s, b: null, key: '' }
    })
  }
  // where the trams go, on their front, back and sides: one small picture for all, laid over the display of the model
  signs() {
    const r = this.r
    if (!this.sg) {
      const K = (this.sgk = ['1W', '1E', '3E', '3W']),
        c0 = document.createElement('canvas'),
        g = c0.getContext('2d', { willReadFrequently: true })
      c0.width = c0.height = 128
      g.scale(0.25, 0.25)
      g.fillStyle = '#fff'
      g.textBaseline = 'middle'
      const f = (z) => (g.font = `700 ${z}px "DIN Alternate","Avenir Next","Segoe UI",Roboto,sans-serif`)
      K.forEach((k, i) => {
        const l = LINE[k === '3E' ? '3EB' : k === '3W' ? '3WB' : k],
          y = i * 128
        f(60)
        g.textAlign = 'left'
        g.fillText(l.no, 40, y + 35)
        g.textAlign = 'center'
        g.fillText(l.to, 286, y + 35, 400)
        f(58)
        g.textAlign = 'left'
        g.fillText(l.no, 8, y + 98)
        g.fillText(l.to, 48, y + 98, 150)
      }) // lamps in a grid of 128 x 128, as on the real trams
      const px = g.getImageData(0, 0, 128, 128).data,
        c = document.createElement('canvas'),
        G2 = c.getContext('2d'),
        Z = LOW ? 4 : 8
      c.width = c.height = 128 * Z
      G2.fillStyle = '#060606'
      G2.fillRect(0, 0, c.width, c.width)
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
          const on = px[(y * 128 + x) * 4 + 3] > 118
          if (!on && LOW) continue
          G2.fillStyle = on ? '#fff4e0' : '#0e0e0e'
          G2.beginPath()
          G2.arc((x + 0.5) * Z, (y + 0.5) * Z, Z * (on ? 0.47 : 0.36), 0, 7)
          G2.fill()
        }
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      const P = [],
        U = [],
        I = [],
        X = [
          [-0.7515, 2.703, 12.291, 2.467, 12.39],
          [-0.596, 2.73, 12.344, 2.486, 12.445],
          [-0.396, 2.752, 12.388, 2.502, 12.49],
          [-0.2, 2.764, 12.41, 2.51, 12.514],
          [0, 2.768, 12.417, 2.513, 12.521]
        ],
        R = [
          ...X,
          ...X.slice(0, 4)
            .reverse()
            .map(([x, ...q]) => [-x, ...q])
        ] // x, top y and z, bottom y and z, a finger's breadth in front of the glass
      R.forEach(([x, y1, z1, y0, z0], i) => {
        P.push(x, y1, -z1, x, y0, -z0)
        U.push(1 - i / 8, 1, 1 - i / 8, 0.5)
        if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
      })
      for (const s of [-1, 1]) {
        const o = P.length / 3,
          x0 = s * 1.322,
          x1 = s * 1.311,
          a = s > 0 ? 0.4 : 0
        P.push(x1, 2.82, -9.79, x0, 2.57, -9.79, x1, 2.82, -10.63, x0, 2.57, -10.63)
        U.push(0.4 - a, 0.5, 0.4 - a, 0, a, 0.5, a, 0)
        s > 0 ? I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) : I.push(o, o + 2, o + 1, o + 2, o + 3, o + 1)
      }
      const G = new THREE.BufferGeometry(),
        n = LOW ? 8 : 16
      G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
      G.setIndex(I)
      const k = (this.sgA = new THREE.InstancedBufferAttribute(new Float32Array(n), 1))
      G.setAttribute('aK', k)
      const m = new THREE.MeshBasicMaterial({
        map: t,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4
      })
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aK;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2(uv.x,1.-(aK+1.-uv.y)*.25);')
      }
      const q = (this.sg = new THREE.InstancedMesh(G, m, n))
      q.frustumCulled = false
      q.name = 'tram signs'
      q.count = 0
      this.scene.add(q)
      this.sm = new THREE.Matrix4()
      this.turn = new THREE.Matrix4().makeRotationY(Math.PI)
    }
    const q = this.sg,
      C = this.camera.position,
      cap = q.instanceMatrix.count
    let n = 0
    if (this.crowd.cars.tram3)
      for (const t of r.trams) {
        if (!t.w || n + 2 > cap) continue
        const m = t.m[2].position
        if (Math.abs(m.x - C.x) > 125 || Math.abs(m.z - C.z) > 125) continue
        const R = r.parts(t),
          k = this.sgk.indexOf(t.w.k.slice(0, 2))
        for (const i of [0, 2]) {
          this.sm.fromArray(R[i].d.m)
          if (i) this.sm.multiply(this.turn)
          q.setMatrixAt(n, this.sm)
          this.sgA.array[n++] = k
        }
      }
    q.visible = n > 0
    if (n) {
      q.count = n
      q.instanceMatrix.needsUpdate = true
      this.sgA.needsUpdate = true
      q.material.color.setScalar(1.05 / Math.max(0.02, this.renderer.toneMappingExposure))
    }
  }
  frame() {
    this.sounds()
    this.signs()
  }
  led() {
    // the two nearest ones are live
    const C = this.camera.position,
      l = (this.near2 ||= [])
    l.length = 0
    for (const b of this.W.tramway.board) {
      const d = Math.hypot(b.x - C.x, b.z - C.z, b.y + 2 - C.y)
      if (d < (LOW ? 40 : 60)) {
        b.dd = d
        l.push(b)
      }
    }
    l.sort((a, b) => a.dd - b.dd)
    l.length = Math.min(2, l.length)
    const ex = Math.max(0.02, this.renderer?.toneMappingExposure || 1)
    this.post.visible = C.y < 400
    for (const q of this.leds)
      if (q.b && !l.includes(q.b)) {
        q.b = null
        q.s.visible = false
      }
    for (const b of l) {
      let q = this.leds.find((e) => e.b === b)
      if (!q) {
        q = this.leds.find((e) => !e.b)
        q.b = b
        q.key = ''
        q.s.position.set(b.x + Math.cos(b.a) * 0.06, b.y + 2.62, b.z - Math.sin(b.a) * 0.06)
        q.s.rotation.y = b.a
        q.s.visible = true
      }
      q.s.material.color.setScalar(1.15 / ex)
      const D = this.r.departures(b.p, 3),
        h = this.S.hour,
        now = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`,
        k = now + D.map((d) => d.no + d.to + Ride.time(d)).join()
      if (k === q.key) continue
      q.key = k
      const g = q.c.getContext('2d')
      g.fillStyle = '#060504'
      g.fillRect(0, 0, 512, 192)
      g.fillStyle = '#ffae2b'
      g.font = '600 44px "DIN Alternate","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif'
      D.forEach((d, i) => {
        const y = 52 + i * 58
        g.textAlign = 'left'
        g.fillText(d.no, 20, y)
        g.fillText(d.to, 66, y, 290)
        g.textAlign = 'right'
        g.fillText(
          d.here ? '0 min' : d.s < 60 ? `${Math.max(5, Math.round(d.s / 5) * 5)} s` : `${Math.round(d.s / 60)} min`,
          494,
          y
        )
      })
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = '#00000038'
      for (let i = 0; i < 512; i += 4) g.fillRect(i, 0, 1, 192)
      for (let i = 0; i < 192; i += 4) g.fillRect(0, i, 512, 1)
      g.globalCompositeOperation = 'source-over'
      q.t.needsUpdate = true
    }
  }
  // ---------------------------------------------------------------- sounds
  hear(e, t, x) {
    const S = this.S,
      C = this.camera.position,
      r = this.r,
      on = r.on === t && S.mode === 'tram'
    if (e === 'step') {
      this.sound.step?.(0)
      return
    }
    const m = t.m[2].position,
      D = Math.hypot(m.x - C.x, m.z - C.z)
    if (e === 'open' && D < (LOW ? 45 : 70)) this.exchange(t, x)
    if (D > 95 && !on) return
    const inn = on && !S.cam,
      side = x?.side > 0 ? 1 : -1,
      near = () => {
        let b = null,
          bd = 1e9
        const R = r.parts(t)
        CARS.forEach((c, i) =>
          c.doors.forEach((d) => {
            if (d.side !== side) return
            const q = toWorld(R[i].d.m, d.x, 1.2, d.z, this.o),
              k = Math.hypot(q.x - C.x, q.y - C.y, q.z - C.z)
            if (k < bd) {
              bd = k
              b = [q.x, q.y, q.z]
            }
          })
        )
        return b
      }
    if (e === 'open' || e === 'shut')
      this.say(e === 'open' ? 'door_open' : 'door_shut', inn ? 0.5 : 0.6, 0, { pos: near(), ref: 4 })
    if (e === 'warn') this.say('warn', inn ? 0.3 : 0.4, 0, { pos: near(), ref: 4 })
    if (e === 'press') this.say('ding', 0.4, 0)
    if (e === 'bell') this.say('bell', on ? 0.4 : 0.75, 0, on ? {} : { pos: [t.hx, m.y + 1.4, t.hz], ref: 12 })
    if (e === 'open' && !on && this.pl === x.p && !t.turn && !t.last)
      this.say('l_' + t.w.no + (t.w.p === 'A' ? 'w' : 'e'), 0.42, 1.6, { pos: near(), ref: 5 })
    if (on && e === 'next') {
      this.say('gong', 0.3, 0)
      this.say('n_' + key(x.name), 0.62, 1.15)
    }
    if (on && e === 'arrive' && t.last) this.say('last', 0.62, 0.4)
    if (on && e === 'turn') this.say('l_' + t.w.no + (t.w.p === 'A' ? 'w' : 'e'), 0.6, 1.5)
  }
  say(n, v, wait = 0, o = {}) {
    if (this.sound.x) this.q.push({ n: 'tr_' + n, v, at: this.r.clock + wait, o })
  }
  sounds() {
    // a recording that is still on its way gets a second and a half
    const s = this.sound
    if (!s.idx) return
    if (!s.idx.tr_gong)
      for (const n of SOUNDS)
        s.idx['tr_' + n] = { ogg: `../tramride/sound/${n}.ogg`, mp3: `../tramride/sound/${n}.mp3`, channels: 1 }
    const c = this.r.clock,
      q = this.q
    if ((this.pre = (this.pre || 0) - this.r.dt) < 0) {
      this.pre = 5
      const C = this.camera.position
      const np = this.nearStop(C.x, C.z, 90)[0]
      if (np && !this.r.on) for (const n of ['l_1', 'l_3']) s.buf('tr_' + n + (np.l === 'A' ? 'w' : 'e'))
      if (this.r.on || np) {
        for (const n of ['door_open', 'door_shut', 'warn', 'bell', 'gong', 'ding']) s.buf('tr_' + n)
        const t = this.r.on
        if (t?.w) {
          for (const k of [t.k, t.k + 1]) if (t.w.stop[k]) s.buf('tr_n_' + key(t.w.stop[k].name))
          if (t.k >= t.w.stop.length - 2) s.buf('tr_last')
        }
      }
    }
    for (let i = 0; i < q.length; i++) {
      const e = q[i]
      if (c < e.at) continue
      if (s.shot(e.n, e.v, e.o) || c > e.at + 1.5) q.splice(i--, 1)
    }
  }
  // ---------------------------------------------------------------- people who get in and out
  exchange(t, s) {
    // at the doors nearest to the camera; who waits at the stop walks in, others come out
    const F = this.folk,
      L = F.live
    if (!F.on || !L || this.crew.length > (LOW ? 3 : 7)) return
    const pl = s.p,
      R = this.r.parts(t),
      C = this.camera.position,
      sh = this.W.tramway.shelter[this.W.tramway.plat.indexOf(pl)],
      D = []
    CARS.forEach((c, i) =>
      c.doors.forEach((d) => {
        if (d.side !== s.side) return
        const q = toWorld(R[i].d.m, d.side * 2.1, FLOOR, d.z, {})
        D.push({ i, d, x: q.x, z: q.z, k: Math.hypot(q.x - C.x, q.z - C.z) })
      })
    )
    D.sort((a, b) => a.k - b.k)
    const max = LOW ? 2 : 4
    let n = 0
    if (!t.last && !(t.turn && !t.mid))
      for (const c of F.still) {
        if (n >= max) break
        if (c.grp !== sh || !c.av || c.ph0 > 5 || F.rnd() < 0.3) continue
        let b = null,
          bd = 1e9
        for (const d of D) {
          const e = Math.hypot(d.x - c.x, d.z - c.z)
          if (e < bd) {
            bd = e
            b = d
          }
        }
        if (bd > 16) continue
        n++
        this.crew.push({
          c,
          t,
          b,
          in: true,
          home: [c.x, c.y, c.z, c.a, c.ph0],
          wait: 1.9 + n * 0.5 + F.rnd(),
          st: 0,
          v: 1.15 + F.rnd() * 0.35
        })
        c.ph0 += 10
        c.D0 = 99
        c.sh = 0
      }
    const m = Math.min(max, 1 + ((F.rnd() * 3 * (0.4 + t.load)) | 0))
    for (let i = 0; i < m; i++) {
      const b = D[(F.rnd() * Math.min(3, D.length)) | 0],
        c = this.spare.pop() || {}
      c.x = b.x
      c.z = b.z
      F.look(c, L.concat(this.crew.map((q) => q.c)))
      c.ph0 = F.rnd()
      c.still = false
      this.crew.push({
        c,
        t,
        b,
        in: false,
        wait: 2 + i * 0.8 + F.rnd() * 0.5,
        st: 0,
        v: 1.15 + F.rnd() * 0.35,
        pl,
        u: 2.15 + F.rnd() * 0.8,
        far: F.rnd() < 0.5 ? -1 : 1
      })
    }
  }
  crewAway() {
    const C = this.camera.position
    for (let i = 0; i < this.crew.length; i++) {
      const q = this.crew[i]
      if (!q.gone) continue
      if (q.back) {
        this.crew.splice(i--, 1)
        continue
      }
      const [x, y, z, a, p] = q.home || []
      if (q.home) {
        if (Math.hypot(x - C.x, z - C.z) < 90 && this.r.clock - q.gone < 45) continue
        if (Math.hypot(x - C.x, z - C.z) < 90 && this.crowd.cars.view.has(x, y + 1, z, 2)) continue
        q.c.x = x
        q.c.y = y
        q.c.z = z
        q.c.a = a
        q.c.ph0 = p
      } else this.spare.push(q.c)
      this.crew.splice(i--, 1)
    }
  }
  // called from people3d.js through ride.near(): moves them and hands them over to be drawn
  push(live) {
    const F = this.folk,
      dt = this.r.dt || 0,
      W = this.W
    if (!this.crew.length || !F.clip) return
    for (const q of this.crew) {
      if (q.gone) continue
      const c = q.c,
        K = F.clip[c.av.g],
        k = K.walk2 || K.walk,
        R = q.t.w ? this.r.parts(q.t) : null,
        open = q.t.w && (q.t.door[0] > 0.9 || q.t.door[1] > 0.9)
      let go = null,
        v = q.v
      q.wait -= dt
      if (q.in) {
        if (q.st < 9 && (!q.t.at || (!open && q.t.st !== 'open'))) q.st = 9
        const d = q.b.d
        if (q.st === 9) {
          const h = q.home
          go = [h[0], h[2]]
          if (Math.hypot(c.x - h[0], c.z - h[2]) < 0.25) {
            c.x = h[0]
            c.y = h[1]
            c.z = h[2]
            c.a = h[3]
            c.ph0 = h[4]
            q.gone = 1
            q.back = true
            continue
          }
        } else if (open && q.wait < 0) {
          if (q.st === 0) {
            go = [q.b.x, q.b.z]
            if (Math.hypot(c.x - go[0], c.z - go[1]) < 0.35) q.st = 1
          }
          if (q.st === 1) {
            const p = toWorld(R[q.b.i].d.m, d.side * 0.35, FLOOR, d.z, this.o)
            go = [p.x, p.z]
            if (Math.hypot(c.x - p.x, c.z - p.z) < 0.3) {
              q.gone = this.r.clock
              continue
            }
          }
        }
      } else {
        const d = q.b.d
        if (q.st === 0) {
          if (!open) {
            if (q.t.st !== 'open') {
              q.gone = 1
            }
            continue
          }
          const p = toWorld(R[q.b.i].d.m, d.side * 0.45, FLOOR, d.z, this.o)
          c.x = p.x
          c.y = p.y
          c.z = p.z
          c.a = Math.atan2(-(q.b.x - p.x), -(q.b.z - p.z))
          if (q.wait > 0) continue
          q.st = 1
        }
        const P = q.pl,
          w = P.way
        if (q.st === 1) {
          go = [q.b.x, q.b.z]
          if (Math.hypot(c.x - go[0], c.z - go[1]) < 0.4) q.st = 2
        }
        if (q.st === 2) {
          const s = w.find(c.x, c.z, P.a - 20, P.b + 20),
            e = q.far > 0 ? P.b + 7 : P.a - 7
          if (Math.abs(s - e) < 3) {
            this.release(q)
            continue
          }
          const p = W.tramway.pt(P, s + q.far * 2.5, q.u, this.o)
          go = [p.x, p.z]
        }
      }
      let mv = 0
      if (go) {
        const a = Math.atan2(-(go[0] - c.x), -(go[1] - c.z)),
          da = wrap(a - c.a)
        c.a += Math.max(-4.5 * dt, Math.min(4.5 * dt, da))
        if (Math.abs(da) > 1.1) v *= 0.3
        if (this.S.mode === 'walk') {
          const px = this.S.p.x - c.x,
            pz = this.S.p.z - c.z,
            D = Math.hypot(px, pz),
            f = px * -Math.sin(a) + pz * -Math.cos(a)
          if (D < 1.5 && f > 0) {
            const s = px * Math.cos(a) - pz * Math.sin(a),
              k = (s > 0 ? 1 : -1) * Math.min(1.45, (1.5 - D) * 2.2)
            if (Math.abs(s) < 0.6) c.a += wrap(a + k - c.a) * Math.min(1, dt * 6)
            if (D < 0.6) v = 0
          }
        }
        c.x -= Math.sin(c.a) * v * dt
        c.z -= Math.cos(c.a) * v * dt
        mv = v > 0.2 ? 1 : 0
        const y =
          q.st === 1 && R && Math.abs(c.y - (R[1].d.m[13] + FLOOR)) < 0.3 && Math.hypot(c.x - q.b.x, c.z - q.b.z) > 0.5
            ? c.y
            : W.ground(c.x, c.z, c.y + 0.1)
        c.y += (y - c.y) * Math.min(1, dt * 10)
      }
      if (this.S.mode === 'walk') {
        const px = this.S.p.x - c.x,
          pz = this.S.p.z - c.z,
          D = Math.hypot(px, pz)
        if (D < 0.5 && D > 0.01 && Math.abs(this.S.p.y - c.y) < 1.5) {
          const h = (0.5 - D) / D / 2
          c.x -= px * h
          c.z -= pz * h
          this.S.p.x += px * h
          this.S.p.z += pz * h
        }
      } // nobody walks through anybody
      c.k = k
      c.ph = (c.ph || 0) + (mv * v * dt) / (k.speed * k.dur * c.s)
      c.ph -= Math.floor(c.ph)
      c.mv = (c.mv ?? 0) + (mv - (c.mv ?? 0)) * Math.min(1, dt * 6)
      c.D0 = 99
      c.sh = 0
      live.push(c)
    }
  }
  release(q) {
    // walks on as one of the many
    const F = this.folk,
      P = F.P,
      c = q.c
    q.gone = 1
    let e = null,
      bd = 7,
      at = 0
    for (const u of [-1, 0, 1])
      for (const v of [-1, 0, 1])
        for (const n of P.gr.get(Math.floor(c.x / 80) + u + ',' + (Math.floor(c.z / 80) + v)) || [])
          for (let d = 0; d <= n.L; d += 3) {
            P.net.at(n, d, this.o)
            const D =
              Math.hypot(this.o.x - c.x, this.o.z - c.z) +
              (this.o.dx * -Math.sin(c.a) + this.o.dz * -Math.cos(c.a) < 0 ? 5 : 0)
            if (D < bd) {
              bd = D
              e = n
              at = d
            }
          }
    if (!e) return
    let k = -1,
      far = 60
    P.p.forEach((w, i) => {
      const D = w.e ? w.D0 || 0 : 1e4
      if (D > far) {
        far = D
        k = i
      }
    })
    if (k < 0) return
    const w = P.p[k],
      n = {}
    Object.assign(n, w, {
      av: c.av,
      m: c.m,
      e_: c.e_,
      D: c.D,
      s: c.s,
      w: c.w,
      l: c.l,
      x: c.x,
      y: c.y,
      z: c.z,
      a: c.a,
      ph: c.ph,
      ph0: c.ph0,
      k: c.k,
      v: c.k.speed * c.s,
      mv: 1,
      sh: 0,
      e,
      d: at,
      nx: null,
      side: 0.4,
      lag: 0,
      late: 0,
      ghost: 0,
      dodge: 0,
      first: false
    })
    P.p[k] = n
    q.c = {}
    q.home = null
  }
}
