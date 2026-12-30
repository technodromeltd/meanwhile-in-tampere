// The view of a small camera behind the windscreen: wide lens, the bonnet at the lower edge, date, time, street and speed written into the picture. Key C while driving.
// It is the outside view of the car with another place for the eye, so nothing is drawn twice; the dark corners are plain CSS.
import { day } from './screen.js'
const TYPE = { van: [1.98, -1.86], truck: [2.35, -2.95], bus: [2.05, -7.12] },
  two = (n) => String(n).padStart(2, '0')
export class DashCam {
  constructor(o) {
    Object.assign(this, o)
    this.on = false
    this.t = 0
    this.sx = 0
    this.sy = 0
  } // S, crowd, camera, where(): name of the street, wheels: steering wheel of each type
  toggle(on = !this.on) {
    if (on && this.S.mode !== 'drive') return
    if (on === this.on) return
    this.on = on
    const S = this.S
    if (on) {
      this.was = S.cam
      S.cam = 1
    } else if (S.mode === 'drive') S.cam = this.was || 0
    document.body.classList.toggle('dashcam', on)
    if (!on) return
    if (!this.el) {
      const st = document.createElement('style')
      st.textContent = `#dashcam{display:none;position:fixed;inset:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse at 50% 46%,transparent 52%,rgba(0,0,0,.16) 78%,rgba(0,0,0,.52) 100%);font:600 19px/1.3 Menlo,Consolas,monospace;color:#f4f2e6;text-shadow:0 0 3px #000,0 1px 2px #000}body.dashcam #dashcam{display:block}#dashcam p{position:absolute;margin:0;left:26px;bottom:20px;white-space:pre}#dashcam i{position:absolute;right:26px;top:20px;font-style:normal}#dashcam i::before{content:"";display:inline-block;width:12px;height:12px;border-radius:50%;background:#e3261c;margin-right:9px;animation:dcam 1.6s steps(2,jump-none) infinite}@keyframes dcam{0%{opacity:1}100%{opacity:.15}}body.dashcam #hud{opacity:0}`
      document.head.append(st)
      this.el = document.createElement('div')
      this.el.id = 'dashcam'
      this.el.innerHTML = '<i>REC</i><p></p>'
      document.body.append(this.el)
      this.p = this.el.querySelector('p')
    }
  }
  view(dt) {
    if (!this.on) return
    const S = this.S,
      c = S.car,
      C = this.camera
    if (S.mode !== 'drive' || S.cam !== 1) {
      this.toggle(false)
      return
    }
    const n = this.crowd.cars.me?.kt?.name || 'sedan',
      w = this.wheels[n] || [0, 0.97, -0.5],
      [y, z] = TYPE[n] || [w[1] + 0.37, w[2] - 0.3],
      v = Math.min(1, Math.abs(S.v) / 14),
      k = Math.min(1, dt * 16),
      T = S.time
    this.sx += ((Math.sin(T * 37.1) + Math.sin(T * 61.7)) * 0.0011 * v - this.sx) * k
    this.sy += (Math.sin(T * 29.3) * 0.0013 * v - this.sy) * k // the holder trembles a little
    C.rotation.set(c.p, c.a, c.r || 0, 'YXZ')
    C.updateMatrix()
    const e = C.matrix.elements
    C.position.set(c.x + e[4] * y + e[8] * z, c.y + e[5] * y + e[9] * z, c.z + e[6] * y + e[10] * z)
    C.rotation.set(c.p - 0.045 + this.sy, c.a + this.sx, c.r || 0)
    if (C.fov !== 74) {
      C.fov = 74
      C.updateProjectionMatrix()
    }
    if ((this.t -= dt) < 0) {
      this.t = 0.25
      const h = Math.floor(S.hour),
        m = (S.hour - h) * 60
      this.p.textContent = `2026-${day(S).map(two).join('-')}  ${two(h)}:${two(Math.floor(m))}:${two(Math.floor((m % 1) * 60))}\n${(this.where() || 'Tampere').padEnd(18)}  ${two(Math.round(Math.abs(S.v) * 3.6))} km/h`
    }
  }
}
