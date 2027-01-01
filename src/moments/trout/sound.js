// The sounds of the rod and of the water close by, made here. Two things can be told with closed eyes: how tight the line is (it sings,
// higher and rougher the nearer it is to breaking) and what the fish does (the reel, and the side it pulls to).
const { random, min, max, sin, exp } = Math,
  REC = 1.7 // the usual level of all recordings of the city, audio.js
export function makeNoise(sound, fx) {
  let out = null,
    drag,
    hum,
    clicks = null,
    hushed = 1,
    flutter = 0,
    creak = 0
  const on = () => sound.x && sound.out && sound.awake !== false && out,
    vary = (v, k = 0.12) => v * (1 + k * (random() * 2 - 1)) // no two are the same
  function start() {
    const x = sound.x
    if (!x || !sound.out || out) return
    out = x.createGain()
    out.gain.value = 0.9
    out.connect(sound.out)
    if (!clicks) {
      // a round of ticks; played faster it becomes the scream of a reel
      clicks = x.createBuffer(1, x.sampleRate * 0.5, x.sampleRate)
      const d = clicks.getChannelData(0),
        n = 10
      for (let k = 0; k < n; k++) {
        const o = Math.round(((k + 0.08 * random()) / n) * d.length * 0.99)
        for (let i = 0; i < 260 && o + i < d.length; i++)
          d[o + i] = (sin(i * 0.62) * 0.7 + (random() - 0.5)) * exp(-i / 42) * (0.75 + 0.25 * ((k * 7) % 3))
      }
    }
    const pan = x.createStereoPanner ? x.createStereoPanner() : x.createGain()
    pan.connect(out)
    const s = x.createBufferSource(),
      g = x.createGain(),
      f = x.createBiquadFilter()
    s.buffer = clicks
    s.loop = true
    f.type = 'bandpass'
    f.frequency.value = 2600
    f.Q.value = 0.8
    g.gain.value = 0
    s.connect(f).connect(g).connect(pan)
    s.start()
    drag = { s, g, f, pan }
    // the line in the wind: two strings that are not quite in tune, and noise at the same height. A third voice shivers in danger
    const o = x.createOscillator(),
      o2 = x.createOscillator(),
      wob = x.createOscillator(),
      wobG = x.createGain(),
      h = x.createGain(),
      air = x.createBufferSource(),
      af = x.createBiquadFilter(),
      ag = x.createGain(),
      shiver = x.createGain()
    o.type = 'triangle'
    o.frequency.value = 220
    o2.frequency.value = 443
    wob.frequency.value = 7
    wobG.gain.value = 0
    h.gain.value = ag.gain.value = 0
    air.buffer = sound.b
    air.loop = true
    af.type = 'bandpass'
    af.Q.value = 14
    wob.connect(wobG).connect(shiver.gain)
    o.connect(h)
    o2.connect(h)
    h.connect(shiver).connect(pan)
    if (sound.b) air.connect(af).connect(ag).connect(shiver)
    for (const q of [o, o2, wob]) q.start()
    if (sound.b) air.start(0, random() * 3)
    hum = { o, o2, wob, wobG, g: h, af, ag, air }
  }
  function stop() {
    hush(1, 0.3)
    if (!out) return
    const gone = out,
      n = sound.x.currentTime
    for (const s of [drag.s, hum.o, hum.o2, hum.wob, ...(sound.b ? [hum.air] : [])]) s.stop(n + 0.15)
    gone.gain.setTargetAtTime(0, n, 0.03)
    setTimeout(() => gone.disconnect(), 400)
    out = drag = hum = null
  }
  /** the city and the river step back, 0..1 */
  function hush(v, t = 0.5) {
    if (v === hushed || !sound.rec) return
    hushed = v
    sound.set(sound.rec.gain, REC * v, t)
  }
  // noise through a filter that moves from f0 to f1, after `wait` seconds
  function puff(v, f0, f1, t, q = 0.8, attack = 0.008, wait = 0, type = 'bandpass') {
    if (!on() || !sound.b) return
    const x = sound.x,
      n = x.currentTime + wait,
      s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      k = vary(1)
    s.buffer = sound.b
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0 * k, n)
    f.frequency.exponentialRampToValueAtTime(f1 * k, n + t)
    g.gain.setValueAtTime(0.0008, n)
    g.gain.exponentialRampToValueAtTime(max(0.001, v), n + attack)
    g.gain.exponentialRampToValueAtTime(0.0008, n + t)
    s.connect(f).connect(g).connect(out)
    s.start(n, random() * 3, t + 0.05)
    s.onended = () => g.disconnect()
  }
  function tone(v, f0, f1, t, type = 'sine', wait = 0) {
    if (!on()) return
    const x = sound.x,
      n = x.currentTime + wait,
      o = x.createOscillator(),
      g = x.createGain(),
      k = vary(1, 0.07)
    o.type = type
    o.frequency.setValueAtTime(f0 * k, n)
    o.frequency.exponentialRampToValueAtTime(f1 * k, n + t)
    g.gain.setValueAtTime(0.0006, n)
    g.gain.exponentialRampToValueAtTime(max(0.001, v), n + min(0.004, t / 4))
    g.gain.exponentialRampToValueAtTime(0.0006, n + t)
    o.connect(g).connect(out)
    o.start(n)
    o.stop(n + t + 0.02)
    o.onended = () => g.disconnect()
  }
  /** single drops that fall back: each a short note that bends upwards */
  const drip = (n = 1, v = 0.1, over = 0.8) => {
    for (let i = 0; i < n; i++) {
      const f = 700 + 1100 * random()
      tone(
        2.2 * v * (0.4 + 0.6 * random()),
        f,
        f * (1.35 + 0.4 * random()),
        0.045 + 0.04 * random(),
        'sine',
        over * random()
      )
    }
  }
  return {
    start,
    stop,
    hush,
    drip,
    /** reel 0..1: clicks while winding; run 0..1: line goes out; T 0..1: tension, or nothing; side -1..1: where the fish is */
    set(reel, run, T = 0, side = 0, dt = 0.016) {
      if (!out) return start()
      const tight = min(1, max(0, (T - 0.3) / 0.6)),
        hot = min(1, max(0, (T - 0.74) / 0.16)),
        f = 210 * 2 ** (2.1 * tight)
      sound.set(drag.g.gain, run > 0 ? 0.95 + 1.1 * run : reel * 0.7, 0.025)
      sound.set(drag.s.playbackRate, run > 0 ? 1.9 + 2.1 * run + 0.5 * tight : 0.85 + 0.25 * reel, 0.05)
      sound.set(drag.f.frequency, run > 0 ? 2900 + 700 * tight : 2100, 0.05)
      if (drag.pan.pan) sound.set(drag.pan.pan, side * 0.7, 0.08)
      sound.set(hum.g.gain, T ? 0.04 * tight + 0.05 * tight * tight + 0.045 * hot : 0, 0.06)
      sound.set(hum.o.frequency, f, 0.05)
      sound.set(hum.o2.frequency, f * (2.01 + 0.03 * hot), 0.05)
      sound.set(hum.af.frequency, f * 3, 0.05)
      sound.set(hum.ag.gain, T ? 0.5 * tight + 0.6 * hot : 0, 0.06)
      sound.set(hum.wob.frequency, 6 + 9 * hot, 0.05)
      sound.set(hum.wobG.gain, 0.15 * tight + 0.55 * hot, 0.05)
      // a slack line slaps the water, a bent rod creaks
      if (T && T < 0.27 && (flutter -= dt) < 0) {
        flutter = 0.34 + 0.2 * random()
        puff(0.22, 420, 260, 0.13, 1.4)
      }
      if (T > 0.58 && (creak -= dt) < 0) {
        creak = 0.25 + 0.7 * random()
        for (let i = 0; i < 3; i++)
          tone(0.05, 260 + 90 * random(), 190, 0.03, 'sawtooth', i * (0.028 + 0.015 * random()))
      }
    },
    /** drawn back 0..1: how hard it flies */
    whip(k = 0.6) {
      puff(0.5 + 0.35 * k, 420, 1900 + 1500 * k, 0.3, 1.3, 0.13)
      puff(0.16, 3600, 2400, 0.9, 2, 0.2, 0.12) // the line leaves the reel
    },
    plop(k = 1) {
      puff(0.5 * k, 900, 420, 0.24)
      tone(0.24 * k, 300, 620, 0.09, 'sine', 0.03)
      drip(3, 0.07 * k, 0.4)
    },
    /** a heavy body into water: the blow, the hole that closes, the spray, the drops that come after */
    splash(k = 1) {
      tone(0.34 * k, 150, 58, 0.24)
      if (fx?.play(out, 'fish', 0.94 * k, { rate: vary(1.2 - 0.18 * k) })) return
      puff(0.95 * k, 1300, 420, 0.5, 0.5)
      puff(0.42 * k, 3600, 1500, 0.9, 0.5, 0.06, 0.03)
      puff(0.34 * k, 420, 900, 0.3, 1, 0.1, 0.16)
      drip(Math.round(3 + 5 * k), 0.07 * k, 1.1)
    },
    /** wet muscle against hands or water */
    slap(k = 1) {
      for (let i = 0; i < 2 + (k > 0.7); i++) {
        puff(0.75 * k * (1 - 0.2 * i), 1900, 620, 0.07, 0.7, 0.003, i * vary(0.085, 0.3))
        tone(0.3 * k, 190, 85, 0.07, 'sine', i * 0.085)
      }
    },
    /** a small knock in the rod tip, felt in the cork */
    nibble() {
      for (const w of random() < 0.6 ? [0, 0.11] : [0]) {
        tone(0.3, 880, 520, 0.045, 'triangle', w)
        tone(0.34, 210, 150, 0.07, 'sine', w)
      }
    },
    strike() {
      tone(0.5, 170, 62, 0.28)
      tone(0.24, 420, 150, 0.16, 'triangle')
      puff(0.7, 900, 300, 0.32)
    },
    jerk: () => tone(0.3, 160, 90, 0.1),
    snap() {
      tone(0.34, 2100, 300, 0.06, 'square')
      puff(0.9, 3400, 700, 0.15, 0.8, 0.002)
      puff(0.3, 1200, 3800, 0.3, 2, 0.05, 0.03)
    },
    /** out of the water: it runs off in a sheet, then in strings, then in drops */
    lift() {
      puff(0.5, 1700, 800, 0.9, 0.5, 0.12)
      puff(0.26, 4200, 2400, 1.3, 0.6, 0.2, 0.1)
      drip(14, 0.085, 2.6)
    },
    /** one beat of the tail in the stream, 0..1 */
    swish: (k = 0.5) => puff(0.34 + 0.4 * k, 300 + 260 * k, 620 + 500 * k, 0.24 - 0.08 * k, 0.9, 0.07),
    /** the flick, the hole in the water, then nothing */
    gone() {
      puff(0.85, 700, 2100, 0.16, 0.7, 0.03)
      tone(0.4, 130, 52, 0.3, 'sine', 0.06)
      puff(0.6, 1500, 420, 0.55, 0.5, 0.01, 0.07)
      tone(0.16, 240, 560, 0.14, 'sine', 0.3)
      drip(7, 0.08, 1.6)
    },
    tick: (k) => tone(0.2, 620 + 520 * k, 600 + 520 * k, 0.04, 'triangle'),
    thump: () => sound.thump?.(0.4, 300, 0.2)
  }
}
