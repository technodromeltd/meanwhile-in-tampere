// What one hears in Nokia Arena, all made here: a murmur of many voices without words, the shout at a goal, horn, whistle, skates, stick and boards, in a big hall.
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  R = Math.random
export class ArenaSound {
  constructor(s) {
    this.s = s
    this.on = false
  }
  async voices(secs, n, shout) {
    const sr = 22050,
      x = new OfflineAudioContext(1, sr * (secs + 1), sr),
      out = x.createGain()
    out.gain.value = shout ? 0.11 : 0.075
    out.connect(x.destination)
    for (let i = 0; i < n; i++) {
      const o = x.createOscillator(),
        g = x.createGain(),
        f0 = (i % 3 ? 95 + R() * 70 : 175 + R() * 80) * (shout ? 1.9 : 1)
      o.type = 'sawtooth'
      o.frequency.value = f0
      let t = R() * 0.4
      g.gain.value = 0
      const far = 0.25 + R() * 0.75
      if (shout) {
        const a = 0.05 + R() * 0.5
        o.frequency.setValueAtTime(f0 * 0.8, 0)
        o.frequency.linearRampToValueAtTime(f0 * (1.1 + R() * 0.3), a + 0.3)
        o.frequency.linearRampToValueAtTime(f0 * 0.8, secs)
        g.gain.setValueAtTime(0, a * 0.5)
        g.gain.linearRampToValueAtTime(far, a + 0.15)
        g.gain.setTargetAtTime(0, 1.6 + R() * 2.5, 0.6 + R())
      } else
        while (t < secs + 1) {
          if (R() < 0.24) {
            t += 0.5 + R() * 1.8
            continue
          }
          const l = 0.09 + R() * 0.17
          o.frequency.setValueAtTime(f0 * (0.88 + R() * 0.3), t)
          g.gain.setValueAtTime(0, t)
          g.gain.linearRampToValueAtTime(far * (0.4 + R() * 0.6), t + l * 0.3)
          g.gain.linearRampToValueAtTime(0, t + l)
          t += l + 0.02 + R() * 0.05
        }
      for (const [f, q, v] of [
        [shout ? 750 + R() * 250 : 380 + R() * 320, 5, 1],
        [shout ? 1250 + R() * 400 : 950 + R() * 800, 7, 0.5],
        [2500 + R() * 500, 6, shout ? 0.3 : 0.12]
      ]) {
        const b = x.createBiquadFilter(),
          k = x.createGain()
        b.type = 'bandpass'
        b.frequency.value = f
        b.Q.value = q
        k.gain.value = v
        o.connect(b).connect(k).connect(g)
      }
      g.connect(out)
      o.start()
    }
    const nb = x.createBuffer(1, sr * 2, sr),
      d = nb.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1
    const s = x.createBufferSource()
    s.buffer = nb
    s.loop = true
    const b = x.createBiquadFilter(),
      g = x.createGain()
    b.type = 'bandpass'
    b.frequency.value = shout ? 1500 : 520
    b.Q.value = 0.5
    if (shout) {
      g.gain.setValueAtTime(0, 0)
      g.gain.linearRampToValueAtTime(5, 0.5)
      g.gain.setTargetAtTime(0, 1.8, 1.3)
    } else g.gain.value = 0.55
    s.connect(b).connect(g).connect(out)
    s.start()
    const B = await x.startRendering(),
      a = B.getChannelData(0),
      N = sr * secs,
      F = sr
    const o = this.s.x.createBuffer(1, N, sr),
      c = o.getChannelData(0)
    for (let i = 0; i < N; i++) c[i] = a[i]
    if (!shout)
      for (let i = 0; i < F; i++) {
        const w = i / F
        c[i] = a[i] * Math.sqrt(w) + a[N + i] * Math.sqrt(1 - w)
      }
    return o
  }
  start() {
    const s = this.s,
      x = s.x
    this.on = true
    if (!x) return
    if (!this.bus) {
      this.bus = x.createGain()
      const dry = x.createGain(),
        wet = x.createGain(),
        cv = x.createConvolver(),
        n = (x.sampleRate * 1.7) | 0,
        b = x.createBuffer(2, n, x.sampleRate)
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c)
        let l = 0
        for (let i = 0; i < n; i++) {
          const t = i / n
          l += (R() * 2 - 1 - l) * (0.6 - 0.45 * t)
          d[i] = l * Math.pow(1 - t, 3.2)
        }
      }
      cv.buffer = b
      dry.gain.value = 0.8
      wet.gain.value = 0.35
      this.bus.connect(dry).connect(s.out)
      this.bus.connect(cv).connect(wet).connect(s.out)
      this.lp = x.createBiquadFilter()
      this.lp.type = 'lowpass'
      this.lp.frequency.value = 9000
      this.cg = x.createGain()
      this.cg.gain.value = 0
      this.lp.connect(this.cg).connect(s.out)
      this.make = Promise.all([this.voices(9, 64), this.voices(6, 70, 1)])
        .then(([a, b]) => {
          this.mb = a
          this.cb = b
        })
        .catch(() => {})
      this.sk = x.createGain()
      this.sk.gain.value = 0
      const q = x.createBufferSource(),
        f = (this.skf = x.createBiquadFilter())
      q.buffer = s.b
      q.loop = true
      f.type = 'bandpass'
      f.frequency.value = 3400
      f.Q.value = 0.7
      q.connect(f).connect(this.sk).connect(this.bus)
      q.start()
    }
    this.make.then(() => {
      if (!this.on || !this.mb || this.ms) return
      this.ms = [0, 0.37].map((o, i) => {
        const q = x.createBufferSource(),
          p = x.createStereoPanner()
        q.buffer = this.mb
        q.loop = true
        q.playbackRate.value = 1 - i * 0.07
        p.pan.value = i ? 0.6 : -0.6
        q.connect(p).connect(this.lp)
        q.start(0, o * 9)
        return q
      })
    })
  }
  stop() {
    this.on = false
    const x = this.s.x
    if (!x || !this.cg) return
    this.s.set(this.cg.gain, 0, 0.2)
    this.s.set(this.sk.gain, 0, 0.1)
    this.s.set(this.bus.gain, 0, 0.2) // a cheer of six seconds does not follow one out into the street
    const m = this.ms
    this.ms = null
    setTimeout(() => m?.forEach((q) => q.stop()), 900)
  }
  get ok() {
    return this.on && this.s.x && this.bus && this.s.x.state === 'running'
  }
  burst(v, f, q, t, type = 'bandpass', at = 0) {
    const x = this.s.x,
      s = x.createBufferSource(),
      b = x.createBiquadFilter(),
      g = x.createGain(),
      n = x.currentTime + at
    s.buffer = this.s.b
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.0006, n + t)
    s.connect(b).connect(g).connect(this.bus)
    s.start(n, R() * 3, t + 0.03)
    s.onended = () => g.disconnect()
  }
  tone(v, f, t, type = 'sine', to) {
    const x = this.s.x,
      o = x.createOscillator(),
      g = x.createGain(),
      n = x.currentTime
    o.type = type
    o.frequency.setValueAtTime(f, n)
    if (to) o.frequency.exponentialRampToValueAtTime(to, n + t)
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.0005, n + t)
    o.connect(g).connect(this.bus)
    o.start(n)
    o.stop(n + t)
    o.onended = () => g.disconnect()
  }
  stick(v) {
    if (!this.ok || v < 0.02) return
    this.burst(v * 1.6, 1500 + R() * 700, 1.4, 0.05)
    this.tone(v * 0.28, 620 + R() * 160, 0.05, 'triangle')
  }
  board(v, glass) {
    if (!this.ok || v < 0.02) return
    this.burst(v * 2.6, glass ? 900 : 260, 0.8, 0.22)
    this.tone(v * 0.5, glass ? 190 : 105, 0.18, 'sine', 60)
    if (glass) this.burst(v * 0.7, 3200, 2, 0.12)
  }
  check(v) {
    if (!this.ok || v < 0.04) return
    this.burst(v * 2.2, 190, 0.7, 0.26)
    if (v > 0.2) this.burst(v * 0.6, 1100, 0.8, 0.15)
  }
  post(v) {
    if (!this.ok) return
    for (const f of [1870, 2790, 4120]) this.tone(v * 0.25, f, 0.7)
  }
  whistle() {
    if (!this.ok) return
    const x = this.s.x,
      n = x.currentTime,
      g = x.createGain(),
      m = x.createOscillator(),
      mg = x.createGain()
    m.frequency.value = 34
    mg.gain.value = 0.035
    m.connect(mg).connect(g.gain)
    g.gain.setValueAtTime(0.0, n)
    g.gain.linearRampToValueAtTime(0.06, n + 0.02)
    g.gain.setValueAtTime(0.06, n + 0.42)
    g.gain.linearRampToValueAtTime(0, n + 0.5)
    for (const f of [2720, 2905]) {
      const o = x.createOscillator()
      o.frequency.value = f
      o.connect(g)
      o.start(n)
      o.stop(n + 0.52)
    }
    m.start(n)
    m.stop(n + 0.52)
    g.connect(this.bus)
    setTimeout(() => g.disconnect(), 900)
  }
  horn(t) {
    if (!this.ok) return
    const x = this.s.x,
      n = x.currentTime,
      g = x.createGain(),
      f = x.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1500
    f.Q.value = 0.8
    g.gain.setValueAtTime(0, n)
    g.gain.linearRampToValueAtTime(0.16, n + 0.06)
    g.gain.setValueAtTime(0.16, n + t)
    g.gain.linearRampToValueAtTime(0, n + t + 0.25)
    for (const h of [174, 175.2, 220, 262, 87]) {
      const o = x.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = h
      o.connect(f)
      o.start(n)
      o.stop(n + t + 0.3)
    }
    f.connect(g).connect(this.bus)
    setTimeout(() => g.disconnect(), t * 1000 + 900)
  }
  cheer(v) {
    if (!this.on || !this.s.x) return
    this.up = 1
    if (!this.cb) return
    const x = this.s.x
    for (const [p, r] of [
      [-0.5, 1],
      [0.5, 0.92]
    ]) {
      const q = x.createBufferSource(),
        g = x.createGain(),
        n = x.createStereoPanner()
      q.buffer = this.cb
      q.playbackRate.value = r
      g.gain.value = v * 0.75
      n.pan.value = p
      q.connect(g).connect(n).connect(this.bus)
      q.start(x.currentTime + R() * 0.12)
      q.onended = () => n.disconnect()
    }
  }
  ooh(v) {
    this.up = Math.max(this.up || 0, v)
    if (v > 0.4 && this.cb) this.cheer(0.28)
  }
  update(dt, o) {
    const s = this.s,
      x = s.x
    if (!x) return
    if (this.on && !this.bus) this.start()
    if (!this.bus) return
    const M = o.M
    this.up = Math.max(0, (this.up || 0) - dt * 0.28)
    const zone = Math.abs(M.puck.x) > 12 && M.state === 'play' ? 0.25 : 0
    this.ex = (this.ex || 0) + (zone - (this.ex || 0)) * Math.min(1, dt * 0.8)
    s.set(this.cg.gain, (o.out ? 0.2 : 0.42) * (1 + this.ex + this.up * 1.1), 0.25)
    s.set(this.lp.frequency, o.out ? 900 : 3200 + 2600 * (this.up + this.ex), 0.3)
    s.set(this.bus.gain, o.out ? 0.35 : 1, 0.2)
    let k = 0
    const e = o.eye
    for (const m of M.men) {
      const d = Math.hypot(m.x - e.x, m.z - e.z, e.y),
        c = Math.max(0, Math.sin(((m.ph * 2) % 1) * 3.14)) ** 2
      k += (((m.v || 0) / 8) * (0.25 + 0.75 * c * (m._p || 0))) / (1 + d * d * 0.05)
    }
    s.set(this.sk.gain, cl(k * 0.3, 0, 0.16) * (o.out ? 0.1 : 1), 0.03)
    s.set(this.skf.frequency, 2600 + 2200 * cl(k), 0.05)
  }
}
