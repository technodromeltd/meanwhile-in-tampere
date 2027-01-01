// The sounds of the sauna, made on the spot from noise: hiss, fire, water, breath, heart, a boat far out. While one sits inside, the
// city is heard through the wall. Without sound (muted, not allowed yet) every call does nothing.
export class Sounds {
  constructor(sound) {
    this.s = sound
    this.t = 0
    this.crack = 0
  }
  get x() {
    return this.s.awake ? this.s.x : null
  }
  /** everything goes through one filter, which the steam closes for a moment */
  get to() {
    if (!this.bus && this.x) {
      const x = this.x
      this.bus = x.createBiquadFilter()
      this.bus.type = 'lowpass'
      this.bus.frequency.value = 14000
      this.vol = x.createGain()
      this.vol.gain.value = 0.8
      this.bus.connect(this.vol).connect(this.s.limiter || this.s.out)
    }
    return this.bus
  }
  begin() {
    if (this.vol) this.s.set(this.vol.gain, 0.8, 0.1)
  }
  city(v, t = 0.4) {
    if (this.s.x && this.s.out) this.s.set(this.s.out.gain, 0.7 * v, t)
  }
  muffle(v) {
    if (this.to) this.s.set(this.bus.frequency, 14000 * (1 - v) ** 2.2 + 420, 0.15)
  }
  noise(type, f, q, v, at, up, down, f1) {
    const x = this.x
    if (!x || !this.to) return
    const s = x.createBufferSource(),
      k = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime + at
    s.buffer = this.s.b
    s.loop = true
    k.type = type
    k.Q.value = q
    k.frequency.setValueAtTime(f, t)
    if (f1) k.frequency.exponentialRampToValueAtTime(f1, t + up + down)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + up)
    g.gain.exponentialRampToValueAtTime(0.0001, t + up + down)
    s.connect(k).connect(g).connect(this.bus)
    s.start(t, Math.random() * 3)
    s.stop(t + up + down + 0.05)
    s.onended = () => g.disconnect()
  }
  tone(type, f, v, at, up, hold, down, f1, cut) {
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
    k.frequency.value = cut || 8000
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + up)
    g.gain.setValueAtTime(v, t + up + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + up + hold + down)
    o.connect(k).connect(g).connect(this.bus)
    o.start(t)
    o.stop(t + up + hold + down + 0.05)
    o.onended = () => g.disconnect()
  }
  /** water on hot stones: a crack, then a long breath of steam */
  hiss(p) {
    this.noise('highpass', 5200, 0.5, 1.5 * p + 0.15, 0, 0.02, 0.5 + 1.1 * p, 2400)
    this.noise('bandpass', 2600, 0.5, 1.1 * p + 0.1, 0.03, 0.08, 1 + 2.1 * p, 1100)
    this.noise('lowpass', 420, 0.4, 1.3 * p, 0.02, 0.12, 0.6 + p, 130)
    for (let i = 0; i < 5; i++)
      this.noise('bandpass', 1800 + Math.random() * 3000, 4, 0.5, 0.1 + Math.random() * 1.3, 0.004, 0.05)
  }
  scoop() {
    this.noise('bandpass', 620, 1.6, 0.5, 0, 0.05, 0.28, 1300)
    this.tone('sine', 300, 0.06, 0.05, 0.02, 0.02, 0.16, 680)
  }
  tap() {
    this.noise('bandpass', 950, 3, 0.45, 0, 0.003, 0.06)
    this.tone('sine', 210, 0.1, 0, 0.003, 0, 0.09, 150)
  }
  bench() {
    this.noise('lowpass', 300, 0.8, 0.6, 0, 0.01, 0.14)
    this.noise('bandpass', 700, 6, 0.12, 0.06, 0.05, 0.14, 480)
  }
  door() {
    this.noise('lowpass', 260, 0.7, 0.9, 0, 0.01, 0.25)
    this.tone('sawtooth', 170, 0.012, 0, 0.1, 0.25, 0.2, 260, 900)
  }
  step(wet) {
    this.noise('lowpass', wet ? 800 : 380, 0.7, wet ? 0.35 : 0.5, 0, 0.008, 0.12)
  }
  splash(p) {
    this.noise('lowpass', 900, 0.5, 0.9 * p, 0, 0.03, 0.5 + 0.4 * p, 300)
    this.noise('bandpass', 2300, 0.6, 0.45 * p, 0.03, 0.05, 0.4 + 0.5 * p, 1200)
    for (let i = 0; i < 4; i++)
      this.tone(
        'sine',
        380 + Math.random() * 500,
        0.03 * p,
        0.15 + Math.random() * 0.5,
        0.01,
        0,
        0.09,
        900 + Math.random() * 500
      )
  }
  gasp() {
    this.noise('bandpass', 1500, 1.1, 0.5, 0, 0.24, 0.14, 2300)
  }
  breath(out, long) {
    if (out) this.noise('bandpass', 760, 0.9, 0.34, 0, long * 0.3, long * 0.6, 430)
    else this.noise('bandpass', 1050, 1.2, 0.2, 0, long * 0.7, long * 0.25, 1500)
  }
  heart(v) {
    this.tone('sine', 62, 0.42 * v, 0, 0.012, 0.02, 0.1, 44)
    this.tone('sine', 54, 0.28 * v, 0.2, 0.012, 0.02, 0.1, 40)
  }
  /** an old boat far out on the lake, and its echo from the other shore */
  horn() {
    for (const [at, v] of [
      [0, 1],
      [0.75, 0.3]
    ])
      for (const f of [139, 175, 277])
        this.tone('sawtooth', f, 0.035 * v, at, 0.16, 1.35, 0.7, f * 0.985, 620 - at * 250)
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
  /** the fire, in every picture while one is inside */
  fire(dt) {
    if ((this.t -= dt) < 0) {
      this.t = 1.1
      this.noise('lowpass', 240, 0.5, 0.2, 0, 0.6, 1.3, 170)
    }
    if ((this.crack -= dt) < 0) {
      this.crack = 0.08 + Math.random() ** 3 * 1.6
      this.noise(
        'bandpass',
        900 + Math.random() * 2600,
        3,
        0.06 + 0.3 * Math.random() ** 4,
        0,
        0.002,
        0.03 + Math.random() * 0.04
      )
    }
  }
  /** small waves against the jetty, or bubbles of the pump */
  lap(dt, winter) {
    if ((this.t -= dt) > 0) return
    this.t = winter ? 0.09 + Math.random() * 0.12 : 0.9 + Math.random() * 1.6
    if (winter) this.tone('sine', 190 + Math.random() * 320, 0.035, 0, 0.012, 0, 0.08, 420 + Math.random() * 500)
    else this.noise('bandpass', 420 + Math.random() * 300, 1.2, 0.2 + Math.random() * 0.16, 0, 0.12, 0.45, 260)
  }
  end() {
    this.city(1, 0.3)
    const { bus, vol } = this
    if (bus) {
      this.s.set(vol.gain, 0, 0.1)
      setTimeout(() => vol.disconnect(), 900)
    }
    this.bus = this.vol = null
  }
}
