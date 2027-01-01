// The sounds of the game, sampled impacts and synthesized details: dry wood on wood in layers (a bright crack, the hollow body, a low thud for the weight of the
// bat), the swing in the air, and four students who shout. Every sound has a few takes and none comes twice in a row.
const TAU = 2 * Math.PI,
  // the four voices: pitch in Hz and the size of the head
  VOICES = [
    [305, 1.16],
    [172, 1],
    [196, 0.97],
    [272, 1.12]
  ],
  // words as a way through vowels: [time 0..1, three formants, loudness, pitch]
  WORDS = {
    jee: {
      len: 0.95,
      air: 0.16,
      way: [
        [0, 290, 2250, 2950, 0, 1.05],
        [0.05, 300, 2250, 2950, 0.7, 1.2],
        [0.16, 560, 1900, 2600, 1, 1.42],
        [0.55, 600, 1820, 2550, 0.85, 1.3],
        [1, 560, 1750, 2500, 0, 0.95]
      ]
    },
    ooh: {
      len: 0.85,
      air: 0.2,
      way: [
        [0, 520, 900, 2450, 0, 1.12],
        [0.1, 500, 880, 2450, 0.9, 1.18],
        [0.5, 450, 800, 2400, 0.7, 0.96],
        [1, 380, 720, 2350, 0, 0.78]
      ]
    },
    oi: {
      len: 0.42,
      air: 0.18,
      way: [
        [0, 560, 950, 2500, 0, 1.2],
        [0.12, 560, 950, 2500, 1, 1.5],
        [0.5, 380, 1800, 2600, 0.8, 1.6],
        [1, 300, 2200, 2800, 0, 1.3]
      ]
    },
    huh: {
      len: 0.3,
      air: 0.75,
      way: [
        [0, 620, 1150, 2400, 0, 0.8],
        [0.08, 640, 1180, 2400, 1, 0.92],
        [0.4, 560, 1080, 2350, 0.55, 0.72],
        [1, 480, 1000, 2300, 0, 0.55]
      ]
    }
  }

export class Knocks {
  constructor(sound, fx) {
    this.fx = fx
    this.s = sound
    this.bank = null
    this.last = {}
  }
  /** fills a buffer: f(t, i) gives a sample, the loudest point becomes 1 */
  take(len, f) {
    const x = this.s.x,
      n = Math.round(x.sampleRate * len),
      b = x.createBuffer(1, n, x.sampleRate),
      d = b.getChannelData(0)
    let top = 1e-6
    for (let i = 0; i < n; i++) {
      d[i] = f(i / x.sampleRate, i) * Math.min(1, i / 10) * Math.min(1, (n - i) / 200)
      top = Math.max(top, Math.abs(d[i]))
    }
    for (let i = 0; i < n; i++) d[i] /= top
    return b
  }
  tones(list) {
    return (t) => {
      let v = 0
      for (const [f, a, k] of list) v += a * Math.sin(TAU * f * t) * Math.exp(-t * k)
      return v
    }
  }
  make() {
    const some = (n, f) => Array.from({ length: n }, (_, i) => f(i)),
      wide = (k) => 1 + (Math.random() - 0.5) * k
    this.bank = {
      // the first thousandths of a second: splintering, nothing but edge
      crack: some(4, () => {
        const tone = this.tones([
          [2650 * wide(0.2), 0.5, 210],
          [4300 * wide(0.2), 0.35, 320]
        ])
        let old = 0
        return this.take(0.07, (t) => {
          const w = Math.random() * 2 - 1,
            h = w - old * 0.7
          old = w
          return h * (Math.exp(-t * 420) + 0.1 * Math.exp(-t * 90)) + tone(t)
        })
      }),
      pin: some(5, () => {
        const k = wide(0.22),
          tone = this.tones([
            [880 * k, 0.6, 42],
            [1510 * k * wide(0.05), 0.42, 60],
            [2460 * k, 0.24, 95],
            [3900 * k, 0.1, 150]
          ])
        return this.take(0.2, (t) => tone(t) + (Math.random() * 2 - 1) * 0.5 * Math.exp(-t * 800))
      }),
      bat: some(3, () => {
        const k = wide(0.14),
          tone = this.tones([
            [292 * k, 0.8, 21],
            [640 * k * wide(0.05), 0.55, 30],
            [1190 * k, 0.3, 48],
            [2080 * k, 0.14, 80]
          ])
        return this.take(0.34, (t) => tone(t) + (Math.random() * 2 - 1) * 0.4 * Math.exp(-t * 500))
      }),
      // the weight: felt more than heard
      boom: some(2, () => {
        const k = wide(0.1)
        return this.take(0.42, (t) => Math.sin(TAU * k * (62 * t + (1 - Math.exp(-t * 30)) * 2.1)) * Math.exp(-t * 11))
      }),
      // turf: dull and torn
      turf: some(3, () => {
        let l = 0,
          k = 0.05 + Math.random() * 0.05
        return this.take(0.24, (t) => {
          l += k * (Math.random() * 2 - 1 - l)
          return l * Math.exp(-t * 20) + 0.16 * Math.sin(TAU * 74 * t) * Math.exp(-t * 24)
        })
      }),
      clap: some(4, () => {
        const f = 900 + Math.random() * 700
        let a = 0,
          b = 0
        return this.take(0.08, (t) => {
          const w = Math.random() * 2 - 1
          a += 0.35 * (w - a)
          b += 0.08 * (w - b)
          return (a - b) * Math.exp(-t * 75) + 0.12 * Math.sin(TAU * f * t) * Math.exp(-t * 120)
        })
      }),
      crate: some(3, () => {
        const k = wide(0.12)
        return this.take(
          0.26,
          this.tones([
            [148 * k, 0.9, 22],
            [236 * k, 0.5, 30],
            [410 * k, 0.25, 50]
          ])
        )
      }),
      tick: [this.take(0.05, this.tones([[2350, 0.6, 110], [3520, 0.3, 150]]))] // prettier-ignore
    }
    for (const w in WORDS)
      this.bank[w] = (w === 'huh' ? [[118, 1]] : VOICES).flatMap(([f, k]) =>
        (w === 'huh' ? [1, 1.08, 0.94] : [1]).map((m) => this.voice(w, f * m, k))
      )
  }
  /** one word of one person: pulses of the voice and some breath through three moving resonances */
  voice(word, f0, head) {
    const { len, air, way } = WORDS[word],
      rate = this.s.x.sampleRate,
      r = [0, 1, 2].map(() => ({ a: 0, b: 0, c: 0, y1: 0, y2: 0 })),
      long = len * (0.92 + Math.random() * 0.16)
    let ph = 0,
      amp = 0,
      pitch = 1,
      shake = 0,
      k = 0,
      soft = 0
    return this.take(long, (t, i) => {
      if (i % 48 === 0) {
        const u = t / long
        while (k < way.length - 2 && u > way[k + 1][0]) k++
        const p = way[k],
          q = way[k + 1],
          m = Math.max(0, Math.min(1, (u - p[0]) / (q[0] - p[0]))),
          at = (j) => p[j] + (q[j] - p[j]) * m
        for (let j = 0; j < 3; j++) {
          const f = at(1 + j) * head,
            R = Math.exp((-Math.PI * (70 + j * 55)) / rate)
          r[j].b = 2 * R * Math.cos((TAU * f) / rate)
          r[j].c = -R * R
          r[j].a = (1 - R) * [1, 0.62, 0.34][j] * (j ? 2 : 1)
        }
        amp = at(4)
        pitch = at(5)
        shake += (Math.random() - 0.5) * 0.02 - shake * 0.1
      }
      ph += (f0 * pitch * (1 + shake + 0.012 * Math.sin(TAU * 5.6 * t))) / rate
      ph -= ph | 0
      // a shout has a sharp closing of the vocal folds
      const glot = ph < 0.55 ? 3 * ph * ph * 3.3 - 1.1 * ph : -1.6 * Math.exp(-(ph - 0.55) * 16),
        x = amp * (glot * (1 - air * 0.6) + (Math.random() * 2 - 1) * air * (0.5 + 0.5 * ph))
      let v = 0
      for (const o of r) {
        const y = o.a * x + o.b * o.y1 + o.c * o.y2
        o.y2 = o.y1
        o.y1 = y
        v += y
      }
      soft += 0.6 * (v - soft)
      return soft
    })
  }
  ok() {
    const s = this.s
    if (!s.x || !s.awake || s.off) return false
    if (!this.bank) this.make()
    return true
  }
  /** o: at (seconds from now), cut (lowpass), pan -1..1, n (this very take) */
  play(list, v, rate = 1, { at = 0, cut = 0, pan = 0, n: no } = {}) {
    if (!this.ok()) return
    const s = this.s,
      x = s.x,
      b = this.bank[list]
    let k = no ?? (Math.random() * b.length) | 0
    if (no === undefined && k === this.last[list]) k = (k + 1) % b.length
    this.last[list] = k
    const n = x.createBufferSource(),
      g = x.createGain()
    n.buffer = b[k]
    n.playbackRate.value = rate
    g.gain.value = v
    let end = n
    if (cut) {
      const f = x.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = cut
      end = end.connect(f)
    }
    if (pan && x.createStereoPanner) {
      const p = x.createStereoPanner()
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan))
      end = end.connect(p)
    }
    end.connect(g).connect(s.out)
    n.start(x.currentTime + at)
    n.onended = () => g.disconnect()
  }
  /** what the solver heard; far: 0 beside the ear, 1 from far away; slow: everything lower while time is slow */
  hits(list, far = 0, slow = 1) {
    list.sort((a, b) => b.v - a.v)
    const low = 0.5 + 0.5 * Math.min(1, slow),
      cut = far > 0.5 ? 2600 : 0
    let n = 0
    for (const h of list) {
      const hard = Math.min(1, h.v / 14),
        v = ((0.16 + 0.5 * hard ** 0.8) * (1 - far * 0.8)) / (1 + 0.16 * n), // many at once are not many times as loud
        o = { cut, pan: (h.x || 0) * 0.16, at: n * 0.004 }
      if (h.v < 0.45 || n++ > 6) continue
      const rate = (0.88 + 0.22 * hard + Math.random() * 0.14) * low
      if (!h.wood) {
        this.play('turf', v * (h.bat ? 0.9 : 0.3), rate * (h.bat ? 1 : 1.5), o)
        if (h.bat && hard > 0.15) this.play('boom', v * 0.4, 1.2, o)
      } else if (h.bat) {
        // crack, then the hollow body a breath later, and the weight under both
        if (!this.fx?.play(this.s.out, 'wood', v * 1.1, { ...o, rate })) this.play('crack', v * 0.5, rate, o)
        this.play('bat', v * 0.62, rate, { ...o, at: o.at + 0.002 })
        this.play('pin', v * 0.42, rate * 1.05, { ...o, at: o.at + 0.006 })
        if (hard > 0.35) this.play('boom', v * 0.6, 0.9 + 0.2 * low, o)
      } else this.play('pin', v * 0.55, rate * 1.1, o)
    }
  }
  claps(v = 0.25, len = 1.6) {
    for (let k = 0; k < 4; k++)
      for (let t = Math.random() * 0.25; t < len; t += 0.18 + k * 0.017 + Math.random() * 0.03)
        this.play('clap', 2.4 * v * (0.45 + Math.random() * 0.55) * Math.min(1, (len - t) * 2), 0.85 + k * 0.1, {
          at: t,
          pan: k * 0.3 - 0.45
        })
  }
  /** some of the students shout a word: who, 0..3; none starts exactly with another */
  shout(word, v = 0.3, who = [0, 1, 2, 3], far = 0) {
    who.forEach((n, i) =>
      this.play(word, (1.6 * v * (0.75 + Math.random() * 0.25)) / Math.sqrt(who.length), 0.95 + Math.random() * 0.1, {
        n,
        at: i * 0.035 + Math.random() * 0.07,
        pan: [-0.4, 0.3, 0.45, -0.15][n],
        cut: far ? 1800 : 0
      })
    )
  }
  /** the turning bat in the air: one rush for every half turn */
  whoosh(v = 0.3, turns = 3) {
    if (v < 0.002) return // too far away to be heard
    if (!this.ok()) return
    const s = this.s,
      x = s.x,
      n = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime,
      len = 0.62
    n.buffer = s.b
    f.type = 'bandpass'
    f.Q.value = 1.1
    f.frequency.setValueAtTime(260, t)
    f.frequency.exponentialRampToValueAtTime(1250, t + 0.14)
    f.frequency.exponentialRampToValueAtTime(420, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v * 2.2, t + 0.1)
    for (let i = 1; i <= turns * 2; i++)
      g.gain.linearRampToValueAtTime(
        v * 2.2 * (i % 2 ? 0.28 : 1) * (1 - (0.8 * i) / (turns * 2)),
        t + 0.1 + (0.45 * i) / (turns * 2)
      )
    g.gain.exponentialRampToValueAtTime(0.0005, t + len)
    n.connect(f).connect(g).connect(s.out)
    n.start(t, Math.random() * 2, len + 0.02)
    n.onended = () => g.disconnect()
  }
}
