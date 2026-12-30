// How sharp the picture is, by the time the device really has. Windows of 32 pictures are judged; single long frames (loading) do not count.
//  down: the pictures come too late and the graphics card is the reason: to the size that fits, but by a twentieth at a time (a tenth when it is very slow), so that
//        no jump is seen; it stops on the way as soon as the pictures come in time
//        if that brings nothing, back to the sharp picture: then the pixels are not the reason
//  light: still far too slow at the smallest size, or when fewer pixels bring nothing: the costly effects go in steps (1, 2; back when there is
//        plenty of time again, later each time), and step 3 tells the page to offer the lighter graphics
//  up:   only when the card is done well before the next picture, a little at a time; a size that was too much is not tried again for a while (15 s, 30 s, 60 s ...)
// Phone screens with 120 pictures a second get every second one (QUAL.fps): even steps, half the heat, and the time goes into sharpness.
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1],
  T = 1000 / 60
export class Pace {
  // o: pr (now), min, max() (highest), fps (limit, 0 = none), set(pr), loading()
  constructor(gl, o) {
    Object.assign(this, {
      gl,
      ...o,
      raw: [],
      dt: [],
      js: [],
      gp: [],
      per: T,
      last: 0,
      r: 0,
      n: 0,
      slow: 0,
      calm: 0,
      wait: 0,
      back: 15e3,
      bad: 1e9,
      was: null,
      hold: 0,
      idle: 2e4,
      log: [],
      step: 0,
      to: 0,
      late: 0,
      heavy: 0,
      ease: 0,
      need: 30
    })
  }
  // every refresh of the screen: draw now?
  tick(n) {
    const d = n - this.r
    this.r = n
    if (d > 3 && d < 60) {
      this.raw.push(d)
      if (this.raw.length > 40) {
        this.raw.sort((a, b) => a - b)
        this.per = this.raw[8]
        this.raw.length = 0
      }
    }
    if (this.fps && this.per < 10 && n - this.last < 1000 / this.fps - this.per / 2) return false
    const t = n - this.last
    this.last = n
    if (t < 250) this.dt.push(t)
    if (this.next) {
      this.set(this.next)
      this.next = 0
    }
    return true // a new size empties the canvas: only right before drawing
  }
  // after the picture is handed over; t0 = when its work began
  done(t0) {
    this.js.push(performance.now() - t0)
    if (++this.n % 5 === 0 && !this.s) {
      const gl = this.gl,
        s = (this.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)),
        t1 = performance.now(),
        look = () => {
          const q = performance.now()
          if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED || q - t1 > 120) {
            this.gp.push(q - t0)
            gl.deleteSync(s)
            this.s = null
          } else setTimeout(look, 1)
        }
      if (s) {
        gl.flush()
        setTimeout(look, 1)
      }
    }
    if (this.dt.length >= (this.to ? 16 : 32)) this.judge()
  }
  judge() {
    const a = this.dt.sort((x, y) => x - y),
      k = Math.floor(a.length * 0.85),
      m = a.slice(0, k).reduce((p, q) => p + q, 0) / k,
      j = med(this.js),
      g = this.gp.length > 2 ? med(this.gp) : null,
      g1 = g && this.gp[this.gp.length >> 2],
      n = performance.now(),
      ld = this.loading?.()
    this.dt = []
    this.js = []
    this.gp = []
    this.m = m
    this.j = j
    this.g = g
    this.g1 = g1 // other work of the card only ever adds, so the lower quarter tells what is possible
    const own = j < m * 0.75 && (g === null || g > m * 0.7) // it is the drawing, not the page's own work and not a screen that runs at 30
    this.late = m > 22 ? this.late + 1 : 0
    const may = own || this.late > 3 // a page that waits for a full card looks busy itself: after four windows of more than 22 ms it is tried all the same (and taken back when it brings nothing)
    if (this.to) {
      const d = this.to - this.pr
      if (Math.abs(d) < 0.03 || (d < 0 ? m < T * 1.02 : m > T * 1.12 && !this.sure)) this.to = 0
      else
        return this.go(
          d < 0 ? Math.max(this.to, this.pr * (m > T * 1.8 ? 0.9 : 0.95)) : Math.min(this.to, this.pr * 1.05)
        )
    } // on the way
    if (this.light && !ld) {
      if (m > T * (this.step > 1 ? 1.5 : 1.15) && own && (this.pr <= this.min * 1.03 || n < this.hold)) {
        this.ease = 0
        if (this.step < 3 && ++this.heavy >= 4) {
          this.heavy = this.hold = 0
          this.was = null
          this.need *= 2
          return this.light(++this.step)
        }
      } else {
        this.heavy = 0
        if (this.step > 0 && m < T * 1.12 && g1 && g1 < T * 0.8 && this.pr > this.min * 1.1) {
          if (++this.ease >= this.need) {
            this.ease = 0
            this.light(--this.step)
          }
        } else if (m > T * 1.12) this.ease = 0
      }
    }
    if (this.was) {
      const w = this.was
      this.was = null
      if (m > T * 1.15 && m > w.m * 0.93) {
        this.hold = n + this.idle
        this.idle = Math.min(this.idle * 2, 24e4)
        return this.glide(w.pr, true)
      }
    } // fewer pixels brought nothing: something else is slow, so keep the sharp picture
    if (m > T * 1.15 && may && n > this.hold) {
      this.calm = 0
      if (++this.slow >= (m > T * 1.8 && !ld ? 1 : ld ? 4 : 2)) {
        if (this.up && n - this.up < 6e3) this.back = Math.min(this.back * 2, 24e4)
        else this.re = 0
        this.bad = this.pr
        this.wait = n + this.back
        this.was = { pr: this.pr, m }
        this.glide(this.pr * Math.min(0.93, Math.max(0.7, Math.sqrt((T * 0.95) / m))))
      }
    } else if (m < T * 1.12 && g !== null && !ld) {
      this.slow = 0
      let f = Math.min(1.15, Math.sqrt(((!this.fps && this.per < 10 && m < 12 ? this.per : T) * 0.75) / g1))
      /* a desktop screen that gets its 120 pictures keeps them */ const again =
        f <= 1.06 && this.re < 2 && n > this.wait && this.pr * 1.1 <= this.bad
      if (again) f = 1.1 /* made smaller by something that may be over: twice at most back towards the old size */
      if (
        f > 1.06 &&
        ++this.calm >= 3 &&
        !(n < this.wait && this.pr * f > this.bad * 0.96) &&
        this.pr < this.max() - 0.02
      ) {
        this.up = n
        if (again) this.re++
        this.glide(this.pr * f)
      }
    } else this.slow = this.calm = 0
  }
  glide(v, sure = false) {
    this.sure = sure /* whatever the time says */
    this.to = Math.min(this.max(), Math.max(this.min, v))
    this.go(
      v > this.pr ? Math.min(this.to, this.pr * 1.05) : Math.max(this.to, this.pr * (this.m > T * 1.8 ? 0.9 : 0.95))
    )
  }
  go(v) {
    this.slow = this.calm = 0
    v = Math.round(Math.min(this.max(), Math.max(this.min, v)) * 40) / 40
    if (Math.abs(v - this.pr) < 0.02) return
    this.pr = v
    this.log.push([
      Math.round(performance.now()),
      v,
      Math.round(this.m * 10) / 10,
      Math.round(this.j * 10) / 10,
      this.g && Math.round(this.g * 10) / 10
    ])
    if (this.log.length > 60) this.log.shift()
    this.next = v
  }
}
