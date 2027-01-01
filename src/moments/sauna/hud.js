import { AIM } from './lines.js'
// What lies over the picture in the sauna and in the lake: drops on the lens, the small bar, the ring to breathe with, and a veil of
// light or cold water. Two small canvases and a few elements, no library.
const el = (c, n = 'div') => {
    const e = document.createElement(n)
    e.className = c
    return e
  },
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  rnd = (a, b) => a + Math.random() * (b - a)

/** a drop as a lens shows it out of focus: the world upside down in it, so light below and dark above */
function bead() {
  const c = document.createElement('canvas'),
    x = c.getContext('2d')
  c.width = c.height = 64
  let g = x.createRadialGradient(32, 32, 10, 32, 32, 31)
  g.addColorStop(0, '#fff1')
  g.addColorStop(0.66, '#fff2')
  g.addColorStop(0.86, '#1a2a3a52')
  g.addColorStop(1, '#0000')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  g = x.createRadialGradient(32, 47, 1, 32, 44, 20)
  g.addColorStop(0, '#fffc')
  g.addColorStop(0.5, '#fff5')
  g.addColorStop(1, '#fff0')
  x.fillStyle = g
  x.beginPath()
  x.arc(32, 32, 28, 0, 6.3)
  x.fill()
  g = x.createRadialGradient(23, 17, 0, 23, 17, 7)
  g.addColorStop(0, '#fffd')
  g.addColorStop(1, '#fff0')
  x.fillStyle = g
  x.fillRect(8, 4, 30, 28)
  return c
}
export class Hud {
  constructor(box) {
    this.mist = el('mist')
    this.lens = el('lens', 'canvas')
    this.edge = el('edge')
    this.veil = el('veil')
    this.heat = el('heat')
    this.track = el('gauge')
    this.zone = el('', 'u')
    this.soon = el('soon', 'i')
    this.fill = el('', 'i')
    this.wish = el('', 'span')
    this.track.append(this.zone, this.soon, this.fill)
    this.heat.append(this.track, this.wish)
    // the ladle under the picture: first how full it is, then where a swing would take the water
    this.cup = el('cup')
    this.line = el('line')
    this.hit = el('hit', 'u')
    this.level = el('level', 'i')
    this.needle = el('needle', 'b')
    this.line.append(this.level, this.hit, this.needle)
    this.names = AIM.map((w) => {
      const e = el('', 'span')
      e.textContent = w
      return e
    })
    this.cup.append(this.line, ...this.names)
    this.ring = el('breath', 'canvas')
    this.ring.width = this.ring.height = 300
    this.lens.width = 640
    this.lens.height = 360
    this.say = el('way')
    // where one looks, and so where the water goes
    this.dot = el('dot')
    box.prepend(this.mist, this.edge, this.veil, this.lens)
    box.append(this.heat, this.cup, this.ring, this.say, this.dot)
    this.x = this.lens.getContext('2d')
    this.r = this.ring.getContext('2d')
    this.bead = bead()
    this.drops = []
    this.clock = 0
    this.show = 0
  }
  /** wet: 0..1 how many drops of sweat hang there. They grow at the edges and run down when they are heavy */
  sweat(dt, wet) {
    if (this.drops.length < 34 * wet && Math.random() < dt * 7 * wet) this.drop(rnd(1.5, 3), rnd(0.35, 1.1), 1)
    this.draw(dt)
  }
  /** n drops at once: out of the water */
  rain(n) {
    for (let i = 0; i < n; i++) this.drop(3 + 17 * Math.random() ** 1.7, rnd(-0.5, 0.2), 0, true)
  }
  /** air that runs up past the eyes */
  bubbles(n) {
    for (let i = 0; i < n; i++) {
      this.drop(rnd(2, 9), 3, 0, true)
      Object.assign(this.drops.at(-1), { up: rnd(260, 620), y: rnd(120, 420), t: -rnd(0, 0.35), end: 0.9 })
    }
  }
  drop(size, grow, sweat, anywhere) {
    let x,
      y,
      tries = 0
    // sweat comes from the brow: along the top and the sides, never in the middle
    do {
      x = Math.random()
      y = Math.random()
    } while (
      (!anywhere && Math.hypot((x - 0.5) * 1.05, (y - 0.56) * 1.15) < 0.47) ||
      // two drops that touch are one drop
      (tries++ < 9 && this.drops.some((d) => Math.hypot(d.x - x * 640, d.y - y * 360) < (d.s + size) * 1.3))
    )
    this.drops.push({
      x: x * 640,
      y: y * 360,
      s: size,
      g: grow,
      v: 0,
      a: 0,
      sweat,
      t: 0,
      end: rnd(5, 10),
      lim: rnd(9, 15)
    })
  }
  draw(dt) {
    if (!this.drops.length && !this.dirty) return
    // every second picture is enough for what is out of focus
    this.clock += dt
    if (this.clock < 0.03) return
    dt = this.clock
    this.clock = 0
    const { x } = this
    x.clearRect(0, 0, 640, 360)
    this.dirty = this.drops.length > 0
    this.drops = this.drops.filter((d) => {
      d.t += dt
      d.s = Math.max(0, d.s + d.g * dt)
      if (d.up) d.v = -d.up
      else if (d.s > d.lim || (!d.sweat && d.s > 8)) d.v += dt * (d.sweat ? 46 : 190)
      d.y += d.v * dt
      d.x += Math.sin(d.y * 0.09 + d.lim) * d.v * dt * 0.16
      d.a = Math.min(1, d.t * 4, (d.end - d.t) * 0.7)
      if (d.t < 0) return true
      if (d.a <= 0 || d.y > (d.up ? 480 : 385) || d.s < 0.4) return false
      const tall = 1 + Math.min(1.1, Math.abs(d.v) * (d.up ? 0.0012 : 0.012))
      x.globalAlpha = d.a * (d.sweat ? 0.62 : 0.85)
      x.drawImage(this.bead, d.x - d.s, d.y - d.s * tall, d.s * 2, d.s * 2 * tall)
      return true
    })
    x.globalAlpha = 1
  }
  /** the picture goes soft: v 0..1 */
  fog(v) {
    this.mist.style.opacity = v.toFixed(3)
    const b = v > 0.12 ? Math.round(v * 9) : 0
    if (b !== this.blur) this.mist.style.backdropFilter = (this.blur = b) ? `blur(${b * 0.6}px)` : 'none'
  }
  cold(v) {
    this.edge.style.opacity = clamp(v).toFixed(3)
  }
  /** a colour over everything, v 0..1 */
  cover(v, colour) {
    this.veil.style.opacity = clamp(v).toFixed(3)
    if (colour) this.veil.style.background = colour
  }
  bar(on, heat, soon, from, to, tone, word) {
    this.heat.classList.toggle('on', on)
    if (!on) return
    this.fill.style.transform = `scaleX(${clamp(heat).toFixed(3)})`
    this.soon.style.transform = `scaleX(${clamp(soon).toFixed(3)})`
    this.zone.style.left = from * 100 + '%'
    this.zone.style.width = (to - from) * 100 + '%'
    this.heat.dataset.tone = tone
    if (this.wish.textContent !== word) this.wish.textContent = word
  }
  /** mode: 'fill', 'full', 'aim' or nothing. v: how full, or how hard the swing is. a, b: the swings that reach the stones */
  /** zone: the swings that reach the stones, or null while one looks past them */
  ladle(mode, v = 0, zone = null) {
    const now = mode && mode + (zone ? '' : ' past')
    if (this.mode !== now) {
      this.cup.className = 'cup ' + ((this.mode = now) ? 'on ' + now : '')
      this.dot.className = 'dot' + (mode === 'aim' || mode === 'full' ? ' on' : '') + (zone ? ' there' : '')
    }
    if (!mode) return
    if (mode === 'aim') {
      this.needle.style.left = (v * 100).toFixed(1) + '%'
      if (!zone) return
      const [a, b] = zone
      this.hit.style.left = a * 100 + '%'
      this.hit.style.width = (b - a) * 100 + '%'
      for (const [i, x] of [a / 2, (a + b) / 2, (1 + b) / 2].entries()) this.names[i].style.left = x * 100 + '%'
      const at = v < a ? 0 : v > b ? 2 : 1
      this.names.forEach((e, i) => e.classList.toggle('now', i === at))
    } else this.level.style.transform = `scaleX(${clamp(v).toFixed(3)})`
  }
  /** one line over the keys, or nothing */
  way(text = '') {
    if (this.say.textContent !== text && text) this.say.textContent = text
    this.say.classList.toggle('on', !!text)
  }
  /** ring and mine: 0..1, how big the breath to follow and one's own are. rough: 0 a circle, 1 a shiver. v: how visible */
  breathe({ ring, mine, out, held, rough, time, v, good, beat }) {
    this.show = v
    this.ring.style.opacity = v.toFixed(3)
    if (v < 0.01) return
    const c = this.r,
      R = (k) => 38 + 88 * k,
      warm = '255,205,138',
      cool = '205,232,250'
    c.clearRect(0, 0, 300, 300)
    // one's own breath: a soft disc
    const m = R(mine) + beat * 3,
      g = c.createRadialGradient(150, 150, m * 0.15, 150, 150, m),
      tint = held ? warm : cool
    g.addColorStop(0, `rgba(${tint},0.05)`)
    g.addColorStop(0.8, `rgba(${tint},${held ? 0.34 : 0.2})`)
    g.addColorStop(1, `rgba(${tint},0)`)
    c.fillStyle = g
    c.beginPath()
    c.arc(150, 150, m, 0, 6.3)
    c.fill()
    const q = R(ring)
    for (const [w, a] of [
      [9, 0.16],
      [3.2, 0.95]
    ]) {
      c.beginPath()
      for (let i = 0; i <= 120; i++) {
        const t = (i / 120) * 2 * Math.PI,
          // a shiver: it runs round in bursts and is never the same twice
          burst = 0.35 + 0.65 * Math.sin(t * 2 + time * 7.3) * Math.sin(t * 3 - time * 4.1),
          n =
            (Math.sin(t * 23 + time * 29 + 2 * Math.sin(t * 5)) * 0.75 + Math.sin(t * 37 - time * 41) * 0.5) * burst +
            Math.sin(t * 4 + time * 13) * 0.35,
          r = q * (1 + rough * 0.13 * n) + beat * 4 * rough
        c.lineTo(150 + r * Math.cos(t), 150 + r * Math.sin(t))
      }
      c.closePath()
      c.lineWidth = w
      c.lineJoin = 'round'
      c.strokeStyle = `rgba(${good > 0 ? '185,255,216' : out ? warm : '255,255,255'},${a})`
      c.stroke()
    }
  }
}
