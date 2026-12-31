import { FROST, nextSeason } from './frost.js'
import * as THREE from 'three'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { QUAL } from './quality.js'
import { input } from './touch.js'
import { readJSON, write } from './store.js'
import { notch, button } from './screen.js'
// Photo mode (key P): the world stands still, all texts are away, a free camera moves round the player. Hour, weather and season can be tried out,
// the background can be blurred like with a real lens, and the picture is saved in full size. Everything is as before when it is closed.
// Also the clean look (key U): playing without texts on the screen.
const $ = (s) => document.querySelector(s),
  { min, max, tan, atan, sin, cos, round, floor, hypot, abs, sign, PI } = Math
const CSS = `body.photo #hud,body.photo #touch,body.clean #hud{display:none!important}#ph{position:fixed;inset:0;display:none;pointer-events:none;overflow:hidden}body.photo #ph{display:block}
#ph .fr{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 1px #ffffff80,0 0 0 4000px #0009}#ph .fr.full{box-shadow:none}#ph .fr.th{background:linear-gradient(90deg,#0000 calc(33.33% - .5px),#fff6 0 calc(33.33% + .5px),#0000 0 calc(66.67% - .5px),#fff6 0 calc(66.67% + .5px),#0000 0),linear-gradient(#0000 calc(33.33% - .5px),#fff6 0 calc(33.33% + .5px),#0000 0 calc(66.67% - .5px),#fff6 0 calc(66.67% + .5px),#0000 0)}
#ph .pn{position:absolute;right:28px;bottom:24px;width:286px;background:var(--plate);border-radius:8px;padding:14px 16px 13px;font-size:14px}#ph.bare .pn{display:none}#ph h4{font-size:18px;font-weight:600;margin-bottom:7px}#ph .r{display:flex;justify-content:space-between;padding:3px 8px;margin:0 -8px;border-radius:4px;color:var(--dim)}#ph .r b{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}#ph .r.on{background:#fff2;color:var(--ink)}#ph .r.on b::before{content:"‹ ";color:var(--dim)}#ph .r.on b::after{content:" ›";color:var(--dim)}
#ph .k{margin-top:10px;padding-top:9px;border-top:1px solid #fff2;color:var(--dim);font-size:12.5px;line-height:1.75}#ph .k span{display:inline-block;white-space:nowrap;margin-right:9px}#ph .k kbd{font-size:11px;padding:1px 5px;margin-right:3px}#ph .say{position:absolute;left:28px;bottom:24px;font-weight:600;opacity:0;transition:opacity .3s;text-shadow:0 1px 3px #000a}#ph .say.on{opacity:1}#ph .fl{position:absolute;inset:0;background:#fff;opacity:0}#ph .fl.on{animation:phfl .35s ease-out}@keyframes phfl{from{opacity:.75}to{opacity:0}}`
const FR = [
    ['Screen', 0],
    ['3:2', 1.5],
    ['16:9', 16 / 9],
    ['4:3', 4 / 3],
    ['1:1', 1],
    ['4:5', 0.8],
    ['9:16', 9 / 16],
    ['21:9', 21 / 9]
  ],
  BL = [
    ['Off', 0],
    ['Light', 1],
    ['Medium', 2.4],
    ['Strong', 5]
  ],
  RANGE = 150
// blur by distance: every point gathers its neighbours in a spiral, a sharp one in front never smears over what is behind it
const dof = () =>
  new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      z: { value: null },
      nf: { value: new THREE.Vector2() },
      px: { value: new THREE.Vector2() },
      a: { value: 0 },
      f: { value: 0 },
      R: { value: 10 }
    },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform highp sampler2D z; uniform vec2 nf,px; uniform float a,f,R; varying vec2 v;
float D(vec2 u){ float q=textureLod(z,u,0.).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-q*(nf.y-nf.x)); } float C(float d,float F){ return min(a*abs(d-F)/max(d,.05),R); }
void main(){ float F=f; if(F<=0.){ F=0.; for(int i=0;i<5;i++) F+=1./D(vec2(.5)+px*R*vec2(i==1?1.:i==2?-1.:0.,i==3?1.:i==4?-1.:0.)); F=5./F; } float k=a/max(F,.3); float d0=D(v),s0=min(k*abs(d0-F)/max(d0,.05),R); vec3 c=min(textureLod(tDiffuse,v,0.).rgb,vec3(40.)); float t=1.,r=.55,g=0.;
 for(int i=0;i<140;i++){ if(r>R) break; vec2 u=v+vec2(cos(g),sin(g))*px*r; vec3 q=min(textureLod(tDiffuse,u,0.).rgb,vec3(40.)); float d=D(u),s=min(k*abs(d-F)/max(d,.05),R); if(d>d0) s=clamp(s,0.,s0*2.); c+=mix(c/t,q,smoothstep(r-.5,r+.5,s)); t+=1.; g+=2.39996323; r+=R*R/(260.*r); } gl_FragColor=vec4(c/t,1.); }`
  })
export class PhotoMode {
  // o: S, W, K, renderer, comp, ao, camera, grade, refl, buf, sound, size() back to the normal size, frame(dt), street(), sky(): weather and season at once
  constructor(o) {
    Object.assign(this, o)
    this.on = false
    this.p = new THREE.Vector3()
    this.v = new THREE.Vector3()
    this.row = 0
    this.n = 0
    this.held = {}
    this.set = { frame: 0, lines: 1, blur: 0, focus: 0, jpg: 1 }
    Object.assign(this.set, readJSON('tre-photo', {}))
    const st = document.createElement('style')
    st.textContent = CSS
    document.head.append(st)
    const e = (this.el = document.createElement('div'))
    e.id = 'ph'
    e.innerHTML =
      '<div class="fr"></div><div class="fl"></div><div class="say"></div><div class="pn"><h4>Photo mode</h4><div class="rs"></div><div class="k"></div></div>'
    document.body.append(e)
    this.fr = e.querySelector('.fr')
    this.rs = e.querySelector('.rs')
    const S = this.S,
      c01 = (v, n) => ((v % n) + n) % n,
      s = this.set
    this.rows = [
      ['Lens', () => `${round(12 / tan((this.fov * PI) / 360))} mm`, (d) => this.zoom(d)],
      [
        'Tilt',
        () => `${round(this.roll * 57.3)}°`,
        (d) => (this.roll = max(-0.785, min(0.785, round(this.roll * 57.3 + d) / 57.3)))
      ],
      [
        'Hour',
        () => {
          const m = round(S.hour * 60) % 1440
          return `${String(floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
        },
        (d) => (S.hour = c01(round(S.hour * 4 + d) / 4, 24))
      ],
      [
        'Weather',
        () => ['Clear', 'Overcast', S.snow ? 'Snowfall' : 'Rain'][S.weather],
        (d) => {
          S.weather = c01(S.weather + d, 3)
          this.sky()
        }
      ],
      [
        'Season',
        () => (S.snow ? 'Winter' : S.frost ? FROST.name : 'Summer'),
        () => {
          nextSeason(S)
          this.sky()
        }
      ],
      ...(this.ao
        ? [
            ['Blur', () => BL[s.blur][0], (d) => (s.blur = c01(s.blur + d, BL.length))],
            [
              'Focus',
              () => (s.focus ? `${s.focus < 10 ? s.focus.toFixed(1) : round(s.focus)} m` : 'Centre'),
              (d) => {
                const f = s.focus ? s.focus * 1.12 ** d : d > 0 ? 1 : 200
                s.focus = f < 0.95 || f > 220 ? 0 : f
                if (!s.blur) s.blur = 2
              }
            ]
          ]
        : []),
      ['Frame', () => FR[s.frame][0], (d) => (s.frame = c01(s.frame + d, FR.length))],
      ['Lines', () => (s.lines ? 'Thirds' : 'Off'), () => (s.lines = s.lines ? 0 : 1)],
      [
        'You',
        () =>
          !this.canMe
            ? 'Not in view'
            : S.mode === 'drive'
              ? S.cam
                ? 'Car from outside'
                : 'At the wheel'
              : S.cam
                ? 'In the picture'
                : 'Hidden',
        () => {
          if (this.canMe) {
            S.cam = S.cam ? 0 : 1
            if (S.mode === 'drive') this.seat()
            else if (S.cam) this.back()
          }
        }
      ],
      ['File', () => (s.jpg ? 'JPG' : 'PNG'), () => (s.jpg = s.jpg ? 0 : 1)]
    ]
    addEventListener(
      'wheel',
      (e) => {
        if (this.on && e.deltaY) this.zoom(-notch(e))
      },
      { passive: true }
    )
    addEventListener('resize', () => this.on && this.draw())
  }
  zoom(d) {
    const F = (12 / tan((this.fov * PI) / 360)) * 1.06 ** d
    this.fov = max(6, min(100, (atan(12 / F) * 360) / PI))
    this.draw()
  }
  back() {
    const S = this.S,
      d = hypot(this.p.x - S.p.x, this.p.z - S.p.z)
    if (S.mode === 'walk' && d < 1.6 && abs(this.p.y - S.p.y) < 2.6)
      for (let i = 0; i < 14; i++) this.go(sin(this.yaw) * 0.22, 0, cos(this.yaw) * 0.22)
  } // not from inside one's own head
  // the car has two shapes, one from inside and one from outside: the camera goes with them, back to the wheel or some metres off
  eye0() {
    const c = this.S.car,
      s = sin(c.a),
      k = cos(c.a)
    return this.v.set(c.x - s * 0.15 - k * 0.36, c.y + 1.24, c.z - k * 0.15 + s * 0.36)
  }
  seat() {
    const c = this.S.car
    if (!this.S.cam) {
      this.p.copy(this.eye0())
      this.pitch = this.pit ?? this.pitch
      return
    }
    this.pit = this.pitch
    if (hypot(this.p.x - c.x, this.p.z - c.z) > 3.4) return
    this.p.set(c.x, c.y + 1.75, c.z)
    for (let i = 0; i < 25; i++) this.go(sin(this.yaw) * 0.26, 0, cos(this.yaw) * 0.26)
    this.pitch = min(this.pitch, -0.08)
  }
  open() {
    const S = this.S,
      c = this.camera
    if (this.on || !S.play || S.climb || S.down) return
    this.on = true
    this.was = {
      hour: S.hour,
      weather: S.weather,
      snow: S.snow,
      frost: S.frost,
      cam: S.cam,
      yaw: S.yaw,
      pitch: S.pitch,
      speed: S.speed
    }
    this.canMe = S.mode === 'walk' || S.mode === 'drive' || !!S.mount
    this.p.copy(c.position)
    this.c0 = c.position.clone()
    this.yaw = c.rotation.y
    this.pitch = c.rotation.x
    this.roll = c.rotation.z
    this.fov = c.fov
    this.f0 = c.fov
    this.ms = [S.yaw, S.pitch]
    document.body.classList.add('photo')
    if (S.tour) S.tour.g.visible = false
    this.el.classList.remove('bare')
    this.sound?.sleep(true)
    if (this.ao && !this.dof) {
      this.dof = dof()
      this.comp.insertPass(this.dof, this.comp.passes.indexOf(this.ao) + 1)
      this.dof.setSize?.()
    }
    this.keys()
    this.draw()
    this.say('The world stands still')
  }
  close() {
    if (!this.on) return
    this.on = false
    const S = this.S
    Object.assign(S, this.was)
    if (S.mode === 'tram' || S.mode === 'boat') S.cam = this.was.cam
    this.sky()
    this.camera.fov = this.f0
    this.camera.updateProjectionMatrix()
    document.body.classList.remove('photo')
    if (this.dof) this.dof.enabled = false
    input.x = input.y = input.th = 0
    this.sound?.sleep(false)
    write('tre-photo', JSON.stringify(this.set))
  }
  // every key press of the game comes here first; true: it was for the photo mode
  press(c) {
    if (c === 'KeyP') {
      this.on ? this.close() : this.open()
      return true
    }
    if (c === 'KeyU' && !this.on) {
      this.clean()
      return true
    }
    if (!this.on) return false
    if (c === 'Escape') this.close()
    else if (c === 'Enter' || c === 'NumpadEnter') this.shoot()
    else if (c === 'KeyH') this.el.classList.toggle('bare')
    else if (c === 'ArrowUp' || c === 'ArrowDown') this.pick(c === 'ArrowUp' ? -1 : 1)
    else if (c === 'ArrowLeft' || c === 'ArrowRight') {
      this.change(c === 'ArrowLeft' ? -1 : 1)
      this.rep = 0.4
    } else {
      const i = { KeyR: 'Weather', KeyN: 'Season', KeyV: 'You', KeyL: 'Lines' }[c]
      if (i) this.rows.find((r) => r[0] === i)[2](1)
      if (c === 'KeyT' || c === 'KeyG') this.S.hour = (this.S.hour + (c === 'KeyT' ? 1 : 23)) % 24
      this.draw()
    }
    return true
  }
  clean() {
    const b = document.body.classList
    if (b.contains('clean') || this.ct) {
      b.remove('clean')
      clearTimeout(this.ct)
      this.ct = 0
      this.toast('Texts are back', '', 1500)
      return
    }
    this.toast('Clean look', 'All texts are hidden now. Press U on the keyboard to bring them back.', 2600)
    this.ct = setTimeout(() => {
      this.ct = 0
      b.add('clean')
    }, 2600)
  }
  pick(d) {
    this.row = (this.row + d + this.rows.length) % this.rows.length
    this.draw()
  }
  change(d) {
    this.rows[this.row][2](d)
    this.draw()
  }
  keys() {
    const k = (a, b) => `<span><kbd>${a}</kbd>${b}</span> `,
      p = input.pad,
      b = (n) => button(p, n)
    this.el.querySelector('.k').innerHTML = p
      ? k('Sticks', 'move, look') +
        k(`${b('R2')} ${b('L2')}`, 'up, down') +
        k(`${b('L1')} ${b('R1')}`, 'zoom') +
        k('D-pad', 'settings') +
        k(b('A'), 'take the photo') +
        k(b('X'), 'copy view link') +
        k(p, 'hide this') +
        k(b('B'), 'leave')
      : k('W A S D', 'move') +
        k('Space C', 'up, down') +
        k('Q E', 'tilt') +
        k('Wheel', 'zoom') +
        k('↑ ↓ ← →', 'settings') +
        k('Enter', 'take the photo') +
        k('Y', 'copy view link') +
        k('H', 'hide this') +
        k('P', 'leave')
    this.kp = p
  }
  draw() {
    this.rs.innerHTML = this.rows
      .map(([n, v], i) => `<div class="r${i === this.row ? ' on' : ''}"><span>${n}</span><b>${v()}</b></div>`)
      .join('')
    const a = FR[this.set.frame][1],
      [w, h] = this.crop(innerWidth, innerHeight),
      f = this.fr
    f.style.width = w + 'px'
    f.style.height = h + 'px'
    f.classList.toggle('full', !a)
    f.classList.toggle('th', !!this.set.lines)
  }
  crop(W, H) {
    const a = FR[this.set.frame][1]
    return !a ? [W, H] : W / H > a ? [round(H * a), H] : [W, round(W / a)]
  }
  say(t, ms = 2600) {
    const e = this.el.querySelector('.say')
    e.textContent = t
    e.classList.add('on')
    clearTimeout(this.st)
    this.st = setTimeout(() => e.classList.remove('on'), ms)
  }
  // one step of the camera, not into walls, not under the ground or the water, not far from the player
  go(x, y, z) {
    const p = this.p,
      W = this.W,
      S = this.S,
      c = this.c0
    if (this.hall?.in) return this.hall.h.roam(p, x, y, z, c, RANGE)
    for (const [dx, dy, dz] of [
      [x, 0, 0],
      [0, y, 0],
      [0, 0, z]
    ]) {
      const X = p.x + dx,
        Y = p.y + dy,
        Z = p.z + dz
      if (hypot(X - c.x, Z - c.z) > RANGE) continue
      const g = max(W.ground(X, Z, Y + 0.3), S.snow ? -99 : W.water(X, Z)) + 0.25
      if (Y > W.height(X, Z) + 130) continue
      if (S.mode !== 'tram' && !W.inside(p.x, p.z, p.y) && W.inside(X, Z, Y)) continue
      p.set(X, max(Y, g), Z)
    }
  }
  tick(dt) {
    // the time of the world while the mode is open: none
    const K = this.K,
      S = this.S,
      ip = input.pad ? 1 : 0
    if (this.kp !== input.pad) this.keys()
    if (this.busy) return 0
    const k = this.fov / 62
    this.yaw += (S.yaw - this.ms[0]) * k
    this.pitch = max(-1.55, min(1.55, this.pitch + (S.pitch - this.ms[1]) * k))
    S.pitch = max(-1.4, min(1.4, this.pitch))
    S.yaw = this.yaw
    this.ms = [S.yaw, S.pitch]
    const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) - ip * input.y,
      s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + ip * input.x,
      u = (K.Space ? 1 : 0) - (K.KeyC ? 1 : 0) + ip * (input.th || 0),
      v = (K.ShiftLeft || K.ShiftRight ? 9 : 2.2) * dt
    this.v.set(s, 0, -f).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'))
    this.go(this.v.x * v, this.v.y * v + u * v, this.v.z * v)
    if (S.mode === 'drive' && !S.cam && this.p.distanceTo(this.eye0()) > 0.8) {
      S.cam = 1
      this.draw()
    } // out through the window: now the car is seen from outside
    const q = (K.KeyQ ? 1 : 0) - (K.KeyE ? 1 : 0)
    if (q) {
      this.roll = max(-0.785, min(0.785, this.roll + q * dt * 0.35))
      this.draw()
    }
    const a = (K.ArrowRight || this.held.r ? 1 : 0) - (K.ArrowLeft || this.held.l ? 1 : 0)
    if (a && (this.rep -= dt) < 0) {
      this.rep = 0.07
      this.change(a)
    }
    return 0
  }
  cam() {
    const c = this.camera
    c.position.copy(this.p)
    c.rotation.set(this.pitch, this.yaw, this.roll)
    if (c.fov !== this.fov) {
      c.fov = this.fov
      c.updateProjectionMatrix()
    }
    this.lens()
  }
  lens() {
    const d = this.dof
    if (!d) return
    const s = this.set,
      u = d.uniforms,
      h = this.buf.y,
      F = 12 / tan((this.fov * PI) / 360)
    d.enabled = s.blur > 0
    if (!d.enabled) return
    u.z.value = this.ao.beautyRenderTarget.depthTexture
    u.nf.value.set(this.camera.near, this.camera.far)
    u.px.value.set(1 / this.buf.x, 1 / h)
    u.R.value = h * 0.011 * min(1.5, 0.7 + BL[s.blur][1] * 0.16)
    u.a.value = h * BL[s.blur][1] * 0.0065 * (F / 20) ** 1.2
    u.f.value = s.focus
  }
  // the controller, called by gamepad.js: p = sticks and buttons, hit(name) = pressed just now
  pad(p, hit, look, dt) {
    input.x = p.l[0]
    input.y = p.l[1]
    input.th = p.r2 - p.l2
    if (p.r[0] || p.r[1]) {
      const c = (v) => sign(v) * abs(v) ** 1.6
      look((c(p.r[0]) * 1.9 * dt) / 0.0021, (c(p.r[1]) * 1.2 * dt) / 0.0021)
    }
    const z = (p.b.r1 ? 1 : 0) - (p.b.l1 ? 1 : 0)
    if (z) this.zoom(z * dt * 14)
    this.held.r = p.b.right
    this.held.l = p.b.left
    if (hit('up') || hit('down')) this.pick(hit('up') ? -1 : 1)
    if (hit('left') || hit('right')) {
      this.change(hit('left') ? -1 : 1)
      this.rep = 0.4
    }
    if (hit('a')) this.shoot()
    if (hit('x')) this.share()
    if (hit('y') || hit('menu')) this.el.classList.toggle('bare')
    if (hit('b') || hit('r3')) this.close()
  }
  name() {
    const S = this.S,
      m = round(S.hour * 60) % 1440,
      w = (
        this.hall?.in
          ? this.hall.at.id === 'cathedral'
            ? 'Tuomiokirkko'
            : this.hall.at.id === 'Nokia Arena'
              ? 'Nokia Arena'
              : 'Kauppahalli'
          : this.street() || 'city'
      )
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    return `tampere-2027-${w}-${S.snow ? 'winter' : S.frost ? 'frost' : 'summer'}-${String(floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}-${String(++this.n).padStart(2, '0')}.${this.set.jpg ? 'jpg' : 'png'}`
  }
  async shoot() {
    if (this.busy) return
    this.busy = true
    this.say('Taking the photo…', 9000)
    await new Promise((r) => setTimeout(r, 60))
    const r = this.renderer,
      iw = innerWidth,
      ih = innerHeight,
      long = QUAL.low ? 2560 : 3840,
      k = min(max(long / max(iw, ih), min(devicePixelRatio, 2)), r.capabilities.maxTextureSize / max(iw, ih))
    let blob = null,
      w = 0,
      h = 0
    const g = this.grade.uniforms,
      up = g.up.value
    try {
      r.setPixelRatio(k)
      r.setSize(iw, ih, false)
      this.comp.setPixelRatio(k)
      this.comp.setSize(iw, ih)
      this.buf.set(floor(iw * k), floor(ih * k))
      r.hpx = this.buf.y
      g.sc.value.set(this.comp.renderTarget1.width, this.comp.renderTarget1.height)
      g.up.value = 0
      this.refl?.size(iw * k, ih * k)
      for (let i = 0; i < 3; i++) this.frame(0)
      const cv = r.domElement
      ;[w, h] = this.crop(cv.width, cv.height)
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d').drawImage(cv, (cv.width - w) >> 1, (cv.height - h) >> 1, w, h, 0, 0, w, h)
      blob = await new Promise((q) => c.toBlob(q, this.set.jpg ? 'image/jpeg' : 'image/png', 0.94))
    } catch (e) {
      console.warn('photo', e)
    } finally {
      g.up.value = up
      this.size()
      this.busy = false
    }
    if (!blob) return this.say('The photo could not be saved')
    const a = document.createElement('a'),
      n = this.name()
    a.href = URL.createObjectURL(blob)
    a.download = n
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4)
    const f = this.el.querySelector('.fl')
    f.classList.remove('on')
    void f.offsetWidth
    f.classList.add('on')
    this.say(`Saved ${n}, ${w} × ${h}`, 5000)
    this.last = { n, w, h, size: blob.size }
  }
}
