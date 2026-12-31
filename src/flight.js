// The way to a far place while its houses are loaded: a flight over the city as it looks from above, in place of a dark screen.
// The picture lies on a tilted sheet that the browser itself moves (Web Animations), so it stays smooth while the game is busy.
// The picture is made by tools/build_flight.py.
import { opened } from './later.js'
export const SHEET = { x: -12096, z: -5216, m: 5, w: 4250, h: 2765 } // its north-west corner, metres a pixel, size
const TILT = 50,
  smooth = (t) => t * t * (3 - 2 * t)
/** The way of the camera: [share of the time, x, z, pixels of the screen for one of the picture]. */
export function route(a, b, low = 1.7, n = 24) {
  const way = Math.hypot(b.x - a.x, b.z - a.z),
    high = Math.max(0.55, low / (1 + way / 2600)),
    out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      k = smooth(t),
      up = Math.sin(Math.PI * t) ** 0.8
    out.push([t, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, low * (high / low) ** up])
  }
  return out
}
/** How long the flight takes when nothing hurries it, in ms. */
export const length = (a, b) => Math.min(4600, 1900 + 0.36 * Math.hypot(b.x - a.x, b.z - a.z))
const CSS = `#flight{position:fixed;inset:0;z-index:3;overflow:hidden;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .28s,visibility 0s .5s;background:#a9bcc6;perspective:900px;perspective-origin:50% 40%}
#flight.on{opacity:1;visibility:visible;transition:opacity .22s}
#flight.off{transition:opacity .5s,visibility 0s .5s}
#flight .dive{position:absolute;left:50%;top:62%;transition:transform .55s cubic-bezier(.5,0,.9,.6)}
#flight.off .dive{transform:translateZ(420px)}
#flight .dive,#flight .sink{transform-style:preserve-3d}
#flight .sheet{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;max-width:none}
#flight .air{position:absolute;inset:0;background:linear-gradient(#a9bcc6 0,#a9bcc6e6 9%,#a9bcc600 42%)}
#flight .tint{position:absolute;inset:0}
#flight .where{position:absolute;left:0;right:0;bottom:9vh;text-align:center;color:#fff;text-shadow:0 1px 14px #0b1013b0,0 0 3px #0b101380}
#flight b{display:block;font-size:clamp(26px,3.4vw,46px);font-weight:700;line-height:1.15}
#flight small{display:block;margin-top:4px;font-size:16px;font-variant-numeric:tabular-nums}
#flight .bar{width:180px;height:3px;margin:14px auto 0;border-radius:2px;background:#ffffff55;overflow:hidden}
#flight .bar i{display:block;height:100%;background:#fff;transform-origin:0 50%;transform:scaleX(0);transition:transform .3s}`
export class Flight {
  constructor(url) {
    this.url = url
    opened.then(() => this.load())
    this.calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  }
  // the picture comes when the game has opened, before anybody travels
  load() {
    if (this.el) return
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }))
    const e = (this.el = Object.assign(document.createElement('div'), { id: 'flight' }))
    e.innerHTML =
      '<div class="dive"><div class="sink"><img class="sheet" alt=""></div></div><div class="air"></div><div class="tint"></div><div class="where" role="status"><b></b><small></small><div class="bar"><i></i></div></div>'
    this.img = e.querySelector('img')
    this.img.width = SHEET.w
    this.img.height = SHEET.h
    this.img.decoding = 'async'
    this.img.src = this.url
    document.body.append(e)
  }
  /** a, b: {x, z}; o: name of the place, night 0..1, snow 0..1 */
  start(a, b, { name = '', night = 0, snow = 0 } = {}) {
    this.load()
    const e = this.el,
      km = Math.hypot(b.x - a.x, b.z - a.z) / 1000,
      low = Math.max(1.7, innerWidth / 1100)
    e.querySelector('b').textContent = name
    e.querySelector('small').textContent = km < 0.95 ? Math.round(km * 20) * 50 + ' m' : km.toFixed(1) + ' km'
    e.querySelector('.tint').style.background = night > 0.5 ? '#0a1430b8' : snow > 0.5 ? '#e9f0f680' : 'none'
    this.part(0)
    const turn = -Math.atan2(b.x - a.x, a.z - b.z), // the way lies ahead
      pose = ([offset, x, z, s]) => ({
        offset,
        transform: `rotateX(${TILT}deg) rotateZ(${turn}rad) scale(${s}) translate(${(SHEET.x - x) / SHEET.m}px,${(SHEET.z - z) / SHEET.m}px)`
      }),
      way = route(a, b, low),
      ms = length(a, b),
      last = way.at(-1)
    this.move?.cancel()
    this.sink?.cancel()
    this.move = this.sink = null
    if (this.calm?.matches) this.img.style.transform = pose(last).transform
    else {
      this.move = this.img.animate(way.map(pose), { duration: ms, fill: 'both' })
      // a slow line: the camera goes on sinking towards the place
      this.sink = e.querySelector('.sink').animate([{ transform: 'none' }, { transform: 'translateZ(260px)' }], {
        delay: ms * 0.8,
        duration: 14000,
        easing: 'cubic-bezier(.3,.1,.5,1)',
        fill: 'both'
      })
    }
    e.classList.remove('off')
    e.classList.add('on')
  }
  // how much of the place is there, 0..1
  part(k) {
    if (this.el) this.el.querySelector('.bar i').style.transform = `scaleX(${k})`
  }
  /** The place is there: the rest of the way goes fast. Fulfilled when the camera is over it. */
  async near(ms = 550) {
    this.part(1)
    const m = this.move,
      left = m && !this.calm?.matches ? m.effect.getTiming().duration - (m.currentTime || 0) : 0
    if (left > ms) m.updatePlaybackRate(left / ms)
    if (left > 0) await Promise.race([m.finished.catch(() => {}), new Promise((r) => setTimeout(r, ms + 150))])
  }
  // down into the place, which stands there already
  end(dive = true) {
    if (!this.el) return
    this.el.classList.toggle('off', dive && !this.calm?.matches)
    this.el.classList.remove('on')
  }
}
