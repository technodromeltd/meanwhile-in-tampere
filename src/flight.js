import { FlightClouds } from './flightclouds.js'

// Durations in seconds, on the same clock as the camera. Only the time in
// clear air above the clouds can stretch when the destination is late.
export const CLIMB = 1.8,
  DESCENT = 3.2
export const crossing = (a, b) => Math.min(3, 1.4 + Math.hypot(a.x - b.x, a.z - b.z) / 5000)

const CSS = `#flight{position:fixed;inset:0;z-index:3;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .35s,visibility 0s .35s;background:linear-gradient(transparent 62%,#091d352e 78%,#091d3570)}
#flight.on{opacity:1;visibility:visible;transition:opacity .45s}
#flight.calm{background:#1c3143;transition:none}
body:has(#flight.on) :is(#hud,#touch){opacity:0!important;visibility:hidden;transition:opacity .25s,visibility 0s .25s}
#flight .where{position:absolute;left:0;right:0;bottom:max(7vh,env(safe-area-inset-bottom));text-align:center;color:#fff;text-shadow:0 1px 9px #0b10139c}
#flight b{display:block;font-size:clamp(22px,3vw,40px);font-weight:600;line-height:1.15}
#flight small{display:block;margin-top:4px;font-size:14px;font-variant-numeric:tabular-nums}
#flight .bar{width:148px;height:2px;margin:12px auto 0;background:#ffffff55;overflow:hidden}
#flight .bar i{display:block;height:100%;background:#fff;transform-origin:0 50%;transition:transform .25s linear}`

export class Flight {
  constructor(low) {
    this.low = low
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  }
  // Include these materials in the normal parallel shader warm-up. Compiling
  // the volume on the first frame of a trip can otherwise stall takeoff.
  materials() {
    if (this.motion?.matches) return []
    this.clouds ||= new FlightClouds(this.low)
    return [this.clouds.cloud.material, this.clouds.copy.material]
  }
  load() {
    if (this.el) return
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }))
    const e = (this.el = document.createElement('div'))
    e.id = 'flight'
    e.innerHTML = '<div class="where" role="status"><b></b><small></small><div class="bar"><i></i></div></div>'
    this.bar = e.querySelector('i')
    document.body.append(e)
  }
  start(a, b, name) {
    this.load()
    this.calm = !!this.motion?.matches
    const km = Math.hypot(b.x - a.x, b.z - a.z) / 1000
    this.el.querySelector('b').textContent = name || ''
    this.el.querySelector('small').textContent = km < 0.95 ? Math.round(km * 20) * 50 + ' m' : km.toFixed(1) + ' km'
    this.el.classList.toggle('calm', this.calm)
    this.el.classList.add('on')
    this.duration = crossing(a, b)
    this.yaw = Math.atan2(a.x - b.x, a.z - b.z)
    this.phase = this.calm ? 'cruise' : 'climb'
    this.time = this.elapsed = this.loaded = this.frame = 0
    this.bar.style.transform = 'scaleX(0)'
    this.lift = this.calm ? Promise.resolve() : new Promise((resolve) => (this.cover = resolve))
  }
  part(k) {
    this.loaded = Math.max(this.loaded, k)
    if (this.calm) this.bar.style.transform = 'scaleX(' + this.loaded + ')'
  }
  // Wait for the surrounding meshes to survive several drawn frames. Missing
  // optional detail must never hold a player over an otherwise usable place.
  near(ready) {
    if (this.calm) return Promise.resolve()
    this.ready = ready
    this.frames = 0
    this.limit = Math.max(this.time, this.duration) + 2
    return new Promise((resolve) => (this.arrive = resolve))
  }
  get landing() {
    return !!this.ready || this.phase === 'descent'
  }
  // Keep simulation, tile work and GPU uploads running. Draw the hidden city
  // periodically, then every frame during the final approach to warm it up.
  get drawCity() {
    return (
      this.phase !== 'cruise' || this.calm || this.frame % 6 === 0 || (this.landing && this.time >= this.duration - 0.4)
    )
  }
  update(dt) {
    if (!this.phase || this.calm) return
    this.frame++
    this.elapsed += dt
    this.time += dt
    if (this.phase === 'climb' && this.time >= CLIMB) {
      this.phase = 'cruise'
      this.time = 0
      this.cover()
      this.cover = null
    }
    if (this.phase === 'cruise' && this.arrive && this.time >= this.duration - 0.4) {
      this.frames = this.ready() ? this.frames + 1 : 0
      if (this.time >= this.duration && (this.frames >= 3 || this.time >= this.limit)) {
        this.arrive()
        this.arrive = null
      }
    }
    if (this.phase === 'descent') {
      if (this.time >= DESCENT * 0.58) this.el.classList.remove('on')
      if (this.time >= DESCENT) this.end(false)
      return
    }
    const progress = 0.54 * Math.min(1, this.elapsed / (CLIMB + this.duration)) + 0.36 * this.loaded
    this.bar.style.transform = 'scaleX(' + progress + ')'
  }
  render(renderer, sky, weather) {
    if (!this.phase || this.calm) return
    const up = this.phase === 'climb' ? this.time / CLIMB : 1,
      down = this.phase === 'descent' ? this.time / DESCENT : 0
    if (up < 0.09 || down >= 0.72) return
    this.clouds ||= new FlightClouds(this.low)
    this.clouds.render(renderer, this.elapsed, up, down, this.yaw, sky, weather)
  }
  end(dive = true) {
    if (dive && !this.calm) {
      this.ready = null
      this.phase = 'descent'
      this.time = 0
      this.bar.style.transform = 'scaleX(1)'
      return
    }
    this.cover?.()
    this.arrive?.()
    this.cover = this.arrive = this.ready = this.phase = null
    this.el?.classList.remove('on')
  }
}
