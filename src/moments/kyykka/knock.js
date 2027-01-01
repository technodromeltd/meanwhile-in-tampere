// Dry wood on wood. A few knocks are made once from damped tones and a click, and played at many pitches: a throw that clears a row is
// a handful of them within a tenth of a second, and that sound is half of the fun.
export class Knocks {
  constructor(sound) {
    this.s = sound
    this.bank = null
    this.gap = 0
  }
  make() {
    const x = this.s.x,
      one = (len, tones, click) => {
        const n = Math.round(x.sampleRate * len),
          b = x.createBuffer(1, n, x.sampleRate),
          d = b.getChannelData(0)
        for (let i = 0; i < n; i++) {
          const t = i / x.sampleRate
          let v = (Math.random() * 2 - 1) * click * Math.exp(-t * 900)
          for (const [f, a, k] of tones) v += a * Math.sin(6.2832 * f * t) * Math.exp(-t * k)
          d[i] = v * Math.min(1, i / 12)
        }
        return b
      }
    this.bank = {
      pin: [1, 1.13, 0.9].map((k) =>
        one(
          0.16,
          [
            [1240 * k, 0.5, 52],
            [2310 * k, 0.28, 80],
            [3720 * k, 0.16, 120]
          ],
          0.5
        )
      ),
      bat: [1, 1.1].map((k) =>
        one(
          0.26,
          [
            [410 * k, 0.55, 26],
            [905 * k, 0.4, 38],
            [1710 * k, 0.2, 70]
          ],
          0.55
        )
      ),
      clap: [0, 1]
        .map(() => one(0.07, [[950, 0.1, 90]], 0))
        .map((b) => {
          const d = b.getChannelData(0)
          for (let i = 0; i < d.length; i++) d[i] += (Math.random() * 2 - 1) * Math.exp(-i / 500) * 0.5
          return b
        })
    }
  }
  play(list, v, rate, at = 0, cut = 0) {
    const s = this.s,
      x = s.x
    if (!x || !s.awake || s.off) return
    if (!this.bank) this.make()
    const b = this.bank[list],
      n = x.createBufferSource(),
      g = x.createGain()
    n.buffer = b[(Math.random() * b.length) | 0]
    n.playbackRate.value = rate
    g.gain.value = v
    if (cut) {
      const f = x.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = cut
      n.connect(f).connect(g)
    } else n.connect(g)
    g.connect(s.out)
    n.start(x.currentTime + at)
    n.onended = () => g.disconnect()
  }
  /** what the solver heard; far: 0 beside the ear, 1 from far away; slow: everything lower while time is slow */
  hits(list, far = 0, slow = 1) {
    list.sort((a, b) => b.v - a.v)
    let n = 0
    for (const h of list) {
      const loud = Math.min(1, h.v / 9) ** 0.8 * (1 - far * 0.75)
      if (loud < 0.03 || n++ > 5) continue
      if (!h.wood) this.s.thump?.(loud * (h.bat ? 0.75 : 0.14), h.bat ? 260 : 700, h.bat ? 0.16 : 0.05)
      else {
        this.play(h.bat ? 'bat' : 'pin', loud * 0.75, (0.9 + Math.random() * 0.28) * (0.55 + 0.45 * slow))
        if (h.bat) this.play('pin', loud * 0.5, (0.85 + Math.random() * 0.3) * (0.55 + 0.45 * slow), 0.004)
      }
    }
  }
  claps(v = 0.25, len = 1.6) {
    for (let k = 0; k < 3; k++)
      for (let t = Math.random() * 0.2; t < len; t += 0.19 + k * 0.021 + Math.random() * 0.02)
        this.play(
          'clap',
          v * (0.5 + Math.random() * 0.5) * Math.min(1, (len - t) * 2),
          0.85 + k * 0.13 + Math.random() * 0.06,
          t
        )
  }
  /** the turning bat in the air */
  whoosh(v = 0.3) {
    const s = this.s,
      x = s.x
    if (!x || !s.awake || s.off) return
    const n = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime
    n.buffer = s.b
    f.type = 'bandpass'
    f.Q.value = 1.4
    f.frequency.setValueAtTime(320, t)
    f.frequency.exponentialRampToValueAtTime(900, t + 0.16)
    f.frequency.exponentialRampToValueAtTime(260, t + 0.55)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + 0.14)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.6)
    n.connect(f).connect(g).connect(s.out)
    n.start(t, Math.random() * 2, 0.65)
    n.onended = () => g.disconnect()
  }
}
