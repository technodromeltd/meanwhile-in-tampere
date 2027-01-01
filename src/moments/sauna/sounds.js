// The sounds of the sauna, made on the spot from noise: water on stones, fire, breath, heart, a boat far out. While one sits inside, the
// city is heard through the wall. Without sound (muted, not allowed yet) every call does nothing.
const rnd = (a, b) => a + Math.random() * (b - a)
export class Sounds {
  constructor(sound) {
    this.s = sound
    this.t = this.crack = this.bird = 0
  }
  get x() {
    return this.s.awake ? this.s.x : null
  }
  /** everything goes through one filter, which the steam and the water close for a moment */
  get to() {
    if (!this.bus && this.x) {
      const x = this.x
      this.bus = x.createBiquadFilter()
      this.bus.type = 'lowpass'
      this.bus.Q.value = 0.3
      this.bus.frequency.value = 14000
      this.vol = x.createGain()
      this.vol.gain.value = 0.8
      this.bus.connect(this.vol).connect(this.s.limiter || this.s.out)
    }
    return this.bus
  }
  begin() {
    this.end()
  }
  city(v, t = 0.4) {
    if (this.s.x && this.s.out) this.s.set(this.s.out.gain, 0.7 * v, t)
  }
  muffle(v, t = 0.15) {
    if (this.to) this.s.set(this.bus.frequency, 14000 * (1 - v) ** 2.2 + 300, t)
  }
  noise(type, f, q, v, at, up, down, f1, hold = 0) {
    const x = this.x
    if (!x || !this.to) return
    const s = x.createBufferSource(),
      k = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime + at,
      end = t + up + hold + down
    s.buffer = this.s.b
    s.loop = true
    s.playbackRate.value = rnd(0.9, 1.1)
    k.type = type
    k.Q.value = q
    k.frequency.setValueAtTime(f, t)
    if (f1) k.frequency.exponentialRampToValueAtTime(f1, end)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + up)
    if (hold) g.gain.setValueAtTime(Math.max(0.0002, v), t + up + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    s.connect(k).connect(g).connect(this.bus)
    s.start(t, Math.random() * 3)
    s.stop(end + 0.05)
    s.onended = () => g.disconnect()
  }
  tone(type, f, v, at, up, hold, down, f1, cut, q = 1) {
    const x = this.x
    if (!x || !this.to) return
    const o = x.createOscillator(),
      g = x.createGain(),
      k = x.createBiquadFilter(),
      t = x.currentTime + at
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + up + hold + down)
    k.type = 'lowpass'
    k.Q.value = q
    k.frequency.value = cut || 8000
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + up)
    g.gain.setValueAtTime(v, t + up + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + up + hold + down)
    o.connect(k).connect(g).connect(this.bus)
    o.start(t)
    o.stop(t + up + hold + down + 0.05)
    o.onended = () => g.disconnect()
  }
  /** water on hot stones, p 0..1: a hard crack, a roar that opens, and a tail that is longer the more there was; drops dance on it */
  hiss(p) {
    const tail = 1.2 + 5.2 * p
    this.noise('highpass', rnd(3000, 3800), 0.5, 1.5 * p + 0.75, 0, 0.003, 0.16)
    this.noise('lowpass', 190, 0.6, 1.7 * p + 0.3, 0, 0.006, 0.3, 70)
    this.noise('bandpass', rnd(3400, 4200), 0.5, 2 * p + 0.35, 0.015, 0.05, 0.5 + 0.9 * p, 2100)
    this.noise('bandpass', rnd(2500, 2900), 0.45, 1.1 * p + 0.1, 0.06, 0.12, tail, 1500)
    this.noise('highpass', rnd(5200, 6400), 0.4, 0.9 * p + 0.12, 0.05, 0.1, tail * 0.85, 3600)
    this.noise('lowpass', 480, 0.4, 1.1 * p, 0.03, 0.14, 0.7 + 1.5 * p, 130)
    const n = Math.round(7 + 20 * p)
    for (let i = 0; i < n; i++) {
      const at = 0.06 + tail * 0.75 * Math.random() ** 1.7
      this.noise(
        'bandpass',
        rnd(1500, 5600),
        rnd(4, 11),
        rnd(0.25, 1.1) * (1 - at / (tail + 1)),
        at,
        0.002,
        rnd(0.02, 0.07)
      )
    }
  }
  /** water where there is nothing hot: on the floor, or flat against the bricks, where it runs down */
  splat(p, wall) {
    this.noise('bandpass', wall ? 1500 : 900, 0.6, 0.7 + 0.7 * p, 0, 0.003, wall ? 0.16 : 0.24, wall ? 600 : 320)
    this.noise('lowpass', wall ? 420 : 260, 0.6, 0.6 + 0.6 * p, 0, 0.004, 0.13, 90)
    for (let i = 0; i < 9 + 8 * p; i++)
      this.tone('sine', rnd(500, 1700), 0.03, rnd(0.08, wall ? 1.3 : 0.6), 0.004, 0, rnd(0.03, 0.07), rnd(900, 2400))
  }
  /** somebody is not content: a short growl from deep down */
  growl(who, at = 0, v = 1) {
    const f = [104, 84, 96][who % 3] * rnd(0.95, 1.05)
    this.tone('sawtooth', f * 1.25, 0.1 * v, at, 0.04, 0.1, 0.28, f * 0.8, 520, 2)
    this.noise('bandpass', 430, 1.6, 0.3 * v, at, 0.05, 0.34, 250)
  }
  /** one stone that cools down: the sound of nobody saying anything */
  tick() {
    const f = rnd(1900, 2700)
    this.noise('bandpass', f, 14, 2.4, 0, 0.001, 0.05)
    this.tone('sine', f * 1.02, 0.08, 0, 0.001, 0, rnd(0.05, 0.1), f * 0.98)
  }
  whoosh(p) {
    this.noise('bandpass', 380, 0.8, 0.5 + 0.35 * p, 0, 0.13, 0.16, 1000)
  }
  scoop() {
    this.noise('bandpass', rnd(480, 620), 1.4, 0.75, 0, 0.03, 0.3, 1300)
    for (let i = 0; i < 4; i++)
      this.tone('sine', rnd(260, 420), 0.07, 0.03 + i * rnd(0.05, 0.1), 0.01, 0.01, 0.1, rnd(560, 900))
  }
  /** the ladle is full: the last drops run off it */
  brim() {
    this.tone('sine', 700, 0.11, 0, 0.006, 0, 0.07, 1150)
    this.tone('sine', 820, 0.08, 0.14, 0.006, 0, 0.06, 1300)
  }
  tap() {
    this.noise('bandpass', rnd(820, 1050), 3, 0.7, 0, 0.002, 0.06)
    this.tone('sine', rnd(195, 225), 0.12, 0, 0.003, 0, 0.09, 150)
  }
  bench(v = 1) {
    this.noise('lowpass', rnd(260, 330), 0.8, 0.6 * v, 0, 0.01, 0.14)
    this.noise('bandpass', rnd(560, 800), 7, 0.3 * v, 0.05, 0.07, 0.18, rnd(420, 520))
  }
  /** somebody on the benches is content: air through the nose, and a little voice under it. who: a number that sets the voice */
  sigh(who, at = 0, v = 1) {
    const f = [112, 88, 148][who % 3] * rnd(0.96, 1.04),
      l = rnd(0.9, 1.35)
    this.noise('bandpass', rnd(620, 820), 1, 0.62 * v, at, 0.22, l, 420)
    for (const [k, a, cut] of [
      [1, 0.055, 420],
      [1.007, 0.04, 640]
    ])
      this.tone('sawtooth', f * 1.16 * k, a * v, at + 0.06, 0.16, 0.08, l * 0.8, f * 0.8, cut, 3)
  }
  gulp() {
    this.tone('sine', rnd(150, 180), 0.2, 0, 0.02, 0.02, 0.1, 92)
    this.noise('lowpass', 520, 1.2, 0.4, 0.02, 0.02, 0.1, 230)
    this.tone('sine', rnd(300, 380), 0.05, 0.11, 0.01, 0, 0.07, 540)
  }
  /** after the first one of the evening */
  aah() {
    this.noise('bandpass', 1050, 0.8, 0.6, 0, 0.06, 1, 560)
    this.sigh(0, 0.02, 0.6)
  }
  /** one's own breath out through the nose after the heat has passed */
  nose(v = 1) {
    this.noise('bandpass', rnd(980, 1120), 0.9, 0.7 * v, 0, 0.18, 1.1, 620)
    this.noise('lowpass', 260, 0.6, 0.3 * v, 0, 0.2, 0.9, 150)
  }
  door() {
    this.noise('lowpass', 260, 0.7, 1, 0, 0.01, 0.25)
    this.tone('sawtooth', rnd(150, 185), 0.02, 0, 0.1, 0.25, 0.2, 260, 900)
  }
  step(snow) {
    if (snow) {
      // dry snow under bare feet: many small breaks
      for (let i = 0; i < 9; i++)
        this.noise('bandpass', rnd(1300, 2600), 3, rnd(0.3, 0.8), i * 0.018 + rnd(0, 0.012), 0.004, 0.03)
      this.noise('lowpass', 240, 0.7, 0.35, 0, 0.01, 0.14)
      return
    }
    this.noise('lowpass', rnd(280, 400), 0.9, 1.3, 0, 0.005, 0.13, 130)
    this.noise('bandpass', rnd(900, 1300), 1.2, 0.35, 0.01, 0.004, 0.06)
    if (Math.random() < 0.4) this.noise('bandpass', rnd(500, 700), 8, 0.3, 0.07, 0.05, 0.12, 430)
  }
  /** swallows over the harbour, in summer by day */
  swallow() {
    const a = rnd(0.3, 1),
      n = 2 + Math.floor(Math.random() * 5)
    let at = 0
    for (let i = 0; i < n; i++) {
      const f = rnd(3600, 5200)
      this.tone('sine', f, 0.055 * a, at, 0.012, 0, rnd(0.04, 0.11), f * rnd(0.75, 1.25))
      at += rnd(0.06, 0.15)
    }
  }
  splash(p) {
    this.noise('lowpass', 900, 0.5, 1.2 * p, 0, 0.012, 0.5 + 0.5 * p, 260)
    this.noise('bandpass', rnd(2000, 2600), 0.6, 1.1 * p, 0.02, 0.03, 0.4 + 0.6 * p, 1100)
    for (let i = 0; i < 4 + 5 * p; i++)
      this.tone('sine', rnd(380, 880), 0.035 * p, rnd(0.12, 0.8), 0.01, 0, 0.09, rnd(900, 1400))
  }
  /** everything above is gone, and air runs past the ears */
  under() {
    this.muffle(0.97, 0.02)
    this.city(0.02, 0.03)
    this.noise('lowpass', 160, 0.8, 2.2, 0, 0.02, 0.9, 60)
    for (let i = 0; i < 16; i++) this.tone('sine', rnd(140, 260), 0.16, rnd(0.02, 0.75), 0.01, 0, 0.08, rnd(300, 480))
  }
  gasp(v = 1) {
    this.noise('bandpass', 1250, 1.4, 1.9 * v, 0, 0.2, 0.09, 2500)
    this.noise('bandpass', 2900, 2, 0.9 * v, 0.02, 0.18, 0.08, 3600)
    this.noise('bandpass', 700, 0.9, 0.8 * v, 0.34, 0.05, 0.22, 480)
  }
  heart(v) {
    this.tone('sine', 66, 0.62 * v, 0, 0.01, 0.02, 0.12, 44)
    this.tone('triangle', 92, 0.12 * v, 0, 0.005, 0, 0.05, 60)
    this.tone('sine', 56, 0.42 * v, 0.2, 0.01, 0.02, 0.12, 40)
  }
  /** the breath that goes with the ring, and the stillness under it. air: how fast it moves now 0..1, out: outwards, still: 0..1 */
  calm(air, out, still) {
    const x = this.x
    if (!x || !this.to) return
    if (!this.pad) {
      const s = x.createBufferSource(),
        f = x.createBiquadFilter(),
        g = x.createGain(),
        p = x.createGain(),
        o = []
      s.buffer = this.s.b
      s.loop = true
      f.type = 'bandpass'
      f.Q.value = 0.8
      g.gain.value = p.gain.value = 0
      s.connect(f).connect(g).connect(this.bus)
      s.start()
      // an open fifth, a little out of tune with itself, so that it moves
      for (const [q, v] of [
        [110, 0.5],
        [110.4, 0.4],
        [165.2, 0.34],
        [220.7, 0.16],
        [277.4, 0.09]
      ]) {
        const k = x.createOscillator(),
          h = x.createGain()
        k.frequency.value = q
        h.gain.value = v
        k.connect(h).connect(p)
        k.start()
        o.push(k)
      }
      p.connect(this.bus)
      this.pad = { s, f, g, p, o }
    }
    const { f, g, p } = this.pad
    this.s.set(g.gain, 0.5 * air, 0.07)
    this.s.set(f.frequency, out ? 560 : 1050, 0.25)
    this.s.set(p.gain, 0.085 * still, 0.8)
  }
  hush() {
    if (!this.pad) return
    const { s, g, p, o } = this.pad
    this.pad = null
    this.s.set(g.gain, 0, 0.1)
    this.s.set(p.gain, 0, 0.7)
    const t = this.s.x.currentTime + 4
    for (const k of [s, ...o]) k.stop(t)
    s.onended = () => (g.disconnect(), p.disconnect())
  }
  /** an old boat far out on the lake, and its echo from the other shore */
  horn() {
    for (const [at, v] of [
      [0, 1],
      [0.75, 0.3]
    ])
      for (const f of [139, 175, 277])
        this.tone('sawtooth', f, 0.04 * v, at, 0.16, 1.35, 0.7, f * 0.985, 620 - at * 250)
  }
  bell() {
    for (const k of [0, 2.3])
      for (const [f, v] of [
        [392, 0.07],
        [784, 0.03],
        [1046, 0.016],
        [196, 0.05]
      ])
        this.tone('sine', f, v, k, 0.006, 0, 3, f * 0.998)
  }
  /** the fire, in every picture while one is inside. v: how much of it is heard */
  fire(dt, v = 1) {
    if ((this.t -= dt) < 0) {
      this.t = 1.1
      this.noise('lowpass', 240, 0.5, 0.22 * v, 0, 0.6, 1.3, 170)
    }
    if ((this.crack -= dt) < 0) {
      this.crack = (0.08 + Math.random() ** 3 * 1.6) / Math.max(0.3, v)
      this.noise('bandpass', rnd(900, 3500), 3, (0.1 + 0.6 * Math.random() ** 4) * v, 0, 0.002, rnd(0.03, 0.07))
    }
  }
  /** small waves against the jetty, or bubbles of the pump; swallows when there are any */
  lap(dt, winter, birds) {
    if (birds && (this.bird -= dt) < 0) {
      this.bird = rnd(0.9, 4)
      this.swallow()
    }
    if ((this.t -= dt) > 0) return
    this.t = winter ? rnd(0.09, 0.21) : rnd(0.9, 2.5)
    if (winter) this.tone('sine', rnd(190, 510), 0.03, 0, 0.012, 0, 0.08, rnd(420, 920))
    else this.noise('bandpass', rnd(420, 720), 1.2, rnd(0.3, 0.55), 0, 0.12, 0.45, 260)
  }
  end() {
    this.city(1, 0.3)
    this.hush()
    const { bus, vol } = this
    if (bus) {
      this.s.set(vol.gain, 0, 0.1)
      setTimeout(() => vol.disconnect(), 900)
    }
    this.bus = this.vol = null
  }
}
