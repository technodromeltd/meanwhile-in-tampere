// The sounds close to the ice, sampled stick impacts mixed with noise and tones, never twice the same. They go into the hall of arenasound.js, which has
// the crowd, the horn and the whistle. x: the sound of the browser, out: where it goes, b: a buffer of noise.
const R = Math.random
export class Noises {
  constructor(x, out, b, fx) {
    this.fx = fx
    Object.assign(this, { x, out, b })
  }
  hiss(v, f, q, t, { type = 'bandpass', at = 0, to = 0, rise = 0 } = {}) {
    const x = this.x,
      s = x.createBufferSource(),
      k = x.createBiquadFilter(),
      g = x.createGain(),
      n = x.currentTime + at
    s.buffer = this.b
    s.loop = true
    k.type = type
    k.frequency.setValueAtTime(f, n)
    if (to) k.frequency.exponentialRampToValueAtTime(to, n + t)
    k.Q.value = q
    if (rise) {
      g.gain.setValueAtTime(0.0005, n)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0005, v), n + rise)
    } else g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.0005, n + t)
    s.connect(k).connect(g).connect(this.out)
    s.start(n, R() * 3)
    s.stop(n + t + 0.02)
    s.onended = () => g.disconnect()
  }
  tone(v, f, t, { type = 'sine', at = 0, to = 0, rise = 0.001 } = {}) {
    const x = this.x,
      o = x.createOscillator(),
      g = x.createGain(),
      n = x.currentTime + at
    o.type = type
    o.frequency.setValueAtTime(f, n)
    if (to) o.frequency.exponentialRampToValueAtTime(to, n + t)
    g.gain.setValueAtTime(0.0005, n)
    g.gain.linearRampToValueAtTime(v, n + rise)
    g.gain.exponentialRampToValueAtTime(0.0005, n + t)
    o.connect(g).connect(this.out)
    o.start(n)
    o.stop(n + t + 0.01)
    o.onended = () => g.disconnect()
  }
  /** the blade meets the puck: tick and tock */
  touch(v) {
    this.tock = !this.tock
    const f = (this.tock ? 1180 : 920) * (0.94 + R() * 0.12)
    this.hiss(1.4 * v + 0.24, f * 1.7, 1.6, 0.035)
    this.tone(0.32 * v + 0.08, f * 0.55, 0.045, { type: 'triangle' })
  }
  /** the shaft under load */
  creak(v) {
    for (let i = 0; i < 3; i++)
      this.tone(0.15 * v, 210 + R() * 60 + i * 35, 0.05, { type: 'sawtooth', at: i * (0.05 + R() * 0.04) })
  }
  /** the shot: a crack, the body of it, and air */
  crack(v) {
    if (this.fx?.play(this.out, 'puck', 0.4 + 0.65 * v, { rate: 0.9 + 0.15 * v + R() * 0.06 })) {
      this.tone(0.16 * v, 230, 0.07, { type: 'triangle', to: 120 })
      return
    }
    this.hiss(1.5 * v + 0.5, 2600 + R() * 500, 0.9, 0.045)
    this.hiss(1.5 * v + 0.4, 720 + 260 * v + R() * 90, 1.1, 0.085)
    this.tone(0.5 * v + 0.12, 260 + 80 * v, 0.09, { type: 'triangle', to: 120 })
    this.hiss(0.16 + 0.3 * v, 1300, 0.7, 0.26, { at: 0.02, to: 420 })
  }
  /** steel cuts into the ice */
  carve(v) {
    this.hiss(0.85 * v, 2600 + R() * 1400, 0.8, 0.2 + 0.16 * v, { rise: 0.05, to: 1700 })
    this.hiss(0.5 * v, 5200 + R() * 900, 1.6, 0.16, { rise: 0.03 })
  }
  glove() {
    this.hiss(2.4, 560 + R() * 120, 1.1, 0.06)
    this.hiss(1.5, 1900 + R() * 400, 0.8, 0.05)
    this.tone(0.5, 150 + R() * 20, 0.11, { to: 75 })
  }
  pad() {
    this.hiss(1.9, 240 + R() * 70, 0.9, 0.13)
    this.hiss(0.7, 1000 + R() * 300, 0.9, 0.05)
    this.tone(0.6, 125 + R() * 20, 0.13, { to: 66 })
  }
  /** the pipe: loud, and it rings */
  ping() {
    const k = 0.985 + R() * 0.03
    this.hiss(1.4, 3800, 0.8, 0.03)
    for (const [f, v, t] of [
      [1168, 0.2, 1.5],
      [1871, 0.18, 1.9],
      [2793, 0.13, 1.3],
      [4127, 0.1, 0.7]
    ]) {
      this.tone(v, f * k, t)
      this.tone(v * 0.5, f * k * 1.004, t * 0.9) // two that beat against each other
    }
  }
  net(v) {
    this.hiss(1.0 * v + 0.3, 1500 + R() * 400, 0.6, 0.2, { rise: 0.012, to: 600 })
    for (let i = 0; i < 3; i++) this.hiss(0.3 * v, 3000 + R() * 1800, 2, 0.05, { at: 0.03 + i * 0.045 + R() * 0.02 })
  }
  bottle() {
    this.hiss(0.7, 820 + R() * 120, 3, 0.07)
    this.tone(0.2, 420, 0.08, { to: 300 })
    for (const at of [0.89, 1.03]) this.hiss(0.4, 700 + R() * 200, 3, 0.05, { at })
  }
  /** sticks against the boards, every one a little late */
  bang(v) {
    for (let i = 0; i < 6; i++) {
      const at = R() * 0.07
      this.hiss((0.9 + R() * 0.9) * v, 300 + R() * 260, 1.3, 0.09, { at })
      this.hiss(0.55 * v, 1400 + R() * 500, 1.5, 0.03, { at })
    }
  }
  heart(v) {
    for (const [at, k] of [
      [0, 1],
      [0.17, 0.7]
    ]) {
      this.tone(0.72 * v * k, 74, 0.16, { at, to: 42, rise: 0.012 })
      this.tone(0.22 * v * k, 148, 0.07, { at, to: 84, rise: 0.008 })
    }
  }
  breath(v, out) {
    this.hiss(0.5 * v, out ? 760 : 1250, 0.9, out ? 0.75 : 0.55, { rise: out ? 0.16 : 0.3, to: out ? 430 : 1700 })
  }
  /** big switches: half of the hall goes dark */
  clunk() {
    this.hiss(1.4, 150, 1.2, 0.2)
    this.tone(0.45, 82, 0.3, { to: 48 })
    this.hiss(0.5, 1900, 1.5, 0.04)
  }
  shutters(n = 24, t = 1.8) {
    for (let i = 0; i < n; i++) this.hiss(0.45 + R() * 0.5, 3800 + R() * 2500, 3, 0.02, { at: R() * R() * t })
  }
  /** ten thousand people who had already stood up. cb: the shout of arenasound.js, slow and deep */
  groan(v, cb) {
    const x = this.x
    if (!cb) return
    for (const r of [0.6, 0.52]) {
      const s = x.createBufferSource(),
        k = x.createBiquadFilter(),
        g = x.createGain(),
        n = x.currentTime + R() * 0.05
      s.buffer = cb
      s.playbackRate.setValueAtTime(r * 1.16, n)
      s.playbackRate.linearRampToValueAtTime(r * 0.86, n + 1.7)
      k.type = 'lowpass'
      k.frequency.setValueAtTime(1100, n)
      k.frequency.linearRampToValueAtTime(420, n + 1.8)
      g.gain.setValueAtTime(0.0005, n)
      g.gain.linearRampToValueAtTime(0.85 * v, n + 0.16)
      g.gain.setTargetAtTime(0, n + 0.9, 0.5)
      s.connect(k).connect(g).connect(this.out)
      s.start(n, 0.25)
      s.stop(n + 3.6)
      s.onended = () => g.disconnect()
    }
  }
}
