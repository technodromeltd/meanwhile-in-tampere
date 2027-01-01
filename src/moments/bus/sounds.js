// The bus in sound, with sampled doors and a procedural fallback: air of the doors, relay of the indicator, bells, steps of somebody who runs, a guitar, voices from the back.
// kit() draws into any context, so a test can measure it in an OfflineAudioContext.
export function kit(x, out, rnd = Math.random, fx) {
  const sr = x.sampleRate,
    near = (v, k = 0.06) => v * (1 + (rnd() - 0.5) * 2 * k), // never the same sound twice
    strings = new Map()
  let hiss = null
  const noise = () => {
    if (hiss) return hiss
    hiss = x.createBuffer(1, sr * 2, sr)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1
    return hiss
  }
  const shape = (g, t, vol, len, up) => {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + up)
    g.gain.exponentialRampToValueAtTime(0.0003, t + len)
  }
  const air = (at, len, vol, from, to, { q = 0.7, type = 'bandpass', up = 0.03, pan = 0 } = {}) => {
    const s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      p = x.createStereoPanner(),
      t = x.currentTime + at
    s.buffer = noise()
    s.loop = true
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(near(from), t)
    f.frequency.exponentialRampToValueAtTime(near(to), t + len)
    shape(g, t, vol, len, Math.min(up, len * 0.5))
    p.pan.value = pan
    s.connect(f).connect(g).connect(p).connect(out)
    s.start(t, rnd() * 1.5)
    s.stop(t + len + 0.05)
    s.onended = () => p.disconnect()
  }
  const tone = (at, hz, len, vol, { type = 'sine', to = hz, up = 0.008, pan = 0 } = {}) => {
    const o = x.createOscillator(),
      g = x.createGain(),
      p = x.createStereoPanner(),
      t = x.currentTime + at
    o.type = type
    o.frequency.setValueAtTime(hz, t)
    if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, t + len)
    shape(g, t, vol, len, up)
    p.pan.value = pan
    o.connect(g).connect(p).connect(out)
    o.start(t)
    o.stop(t + len + 0.05)
    o.onended = () => p.disconnect()
  }
  const thud = (at, vol, hz = 90, len = 0.16, pan = 0) => {
    tone(at, hz * 1.7, len, vol, { to: hz * 0.6, up: 0.004, pan })
    air(at, len * 0.6, vol * 0.5, hz * 7, hz * 3, { type: 'lowpass', up: 0.003, pan })
  }
  // a bell with its overtones
  const bell = (at, hz, len, vol, pan = 0) => {
    tone(at, hz, len, vol, { pan })
    tone(at, hz * 2.01, len * 0.6, vol * 0.3, { pan })
    tone(at, hz * 3.98, len * 0.25, vol * 0.16, { pan })
  }
  // a plucked string: noise that goes round in a delay as long as one wave and loses its edge
  const string = (hz) => {
    const k = Math.round(hz)
    if (strings.has(k)) return strings.get(k)
    const n = Math.floor(sr * 1.7),
      b = x.createBuffer(1, n, sr),
      d = b.getChannelData(0),
      w = Math.round(sr / hz)
    for (let i = 0, l = 0; i < w; i++) d[i] = l = l * 0.45 + (rnd() * 2 - 1) * 0.55
    for (let i = w; i < n; i++) d[i] = (d[i - w] * 0.5 + (i > w ? d[i - w - 1] : 0) * 0.5) * 0.9965
    for (let i = n - 2000; i < n; i++) d[i] *= (n - i) / 2000
    strings.set(k, b)
    return b
  }
  const pluck = (hz, vol = 0.2, at = 0, bend = 1) => {
    const s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime + at
    s.buffer = string(hz)
    s.playbackRate.setValueAtTime(near(1, 0.002), t)
    if (bend !== 1) s.playbackRate.exponentialRampToValueAtTime(bend, t + 0.5)
    f.type = 'lowpass'
    f.frequency.value = near(2600, 0.15)
    g.gain.value = near(vol, 0.12)
    s.connect(f).connect(g).connect(out)
    s.start(t)
    s.onended = () => g.disconnect()
  }
  // Somebody speaks at the back of the bus: one hears the tune of the voice, the words stand in the picture
  const voice = (n = 6, { hz = 150, vol = 0.07, pan = 0, breath = 0 } = {}) => {
    const o = x.createOscillator(),
      a = x.createBiquadFilter(),
      b = x.createBiquadFilter(),
      lp = x.createBiquadFilter(),
      g = x.createGain(),
      p = x.createStereoPanner(),
      t0 = x.currentTime + 0.02
    o.type = 'sawtooth'
    a.type = b.type = 'bandpass'
    a.Q.value = 5
    b.Q.value = 7
    lp.type = 'lowpass'
    lp.frequency.value = 1700
    g.gain.setValueAtTime(0.0001, t0)
    p.pan.value = pan
    let t = t0
    for (let i = 0; i < n; i++) {
      const len = near(0.15, 0.35),
        fall = 1 - (i / n) * 0.16
      o.frequency.linearRampToValueAtTime(hz * fall * near(1, 0.09), t + len * 0.4)
      a.frequency.setValueAtTime(near(480, 0.42), t)
      b.frequency.setValueAtTime(near(1250, 0.35), t)
      g.gain.linearRampToValueAtTime(vol * near(1, 0.25), t + len * 0.25)
      g.gain.linearRampToValueAtTime(vol * 0.12, t + len * 0.95)
      t += len + (rnd() < 0.18 ? 0.09 : 0.012)
      if (breath) air(t - t0, 0.24, vol * breath, 900, 1500, { up: 0.1, pan })
    }
    g.gain.linearRampToValueAtTime(0.0001, t + 0.05)
    o.connect(a).connect(lp)
    o.connect(b).connect(lp)
    lp.connect(g).connect(p).connect(out)
    o.start(t0)
    o.stop(t + 0.1)
    o.onended = () => p.disconnect()
  }
  return {
    /** doors: a valve, air, two leaves that knock at their stops */
    open() {
      tone(0, 1900, 0.03, 0.05, { type: 'square' })
      if (fx?.play(out, 'open', 0.66, { rate: 1.42, pan: 0.35 })) return
      air(0.02, 0.62, 0.42, 3200, 850, { pan: 0.35 })
      air(0.02, 0.3, 0.1, 6500, 3000, { pan: 0.35 })
      thud(near(0.55, 0.05), 0.2, 120, 0.12, 0.35)
      thud(near(0.68, 0.05), 0.14, 95, 0.12, 0.2)
    },
    close() {
      bell(0, 1180, 0.25, 0.05, 0.3)
      bell(0.19, 1180, 0.25, 0.05, 0.3)
      if (fx?.play(out, 'close', 0.81, { at: 0.3, pan: 0.35 })) return
      air(0.3, 0.6, 0.24, 900, 2600, { pan: 0.35 })
      thud(near(0.88, 0.03), 0.34, 82, 0.2, 0.3)
      air(0.96, 0.16, 0.08, 5200, 2600, { pan: 0.3 })
    },
    /** the bus bows to the kerb, and gets up again */
    kneel() {
      air(0.25, 1.15, 0.16, 1500, 320, { up: 0.12, pan: 0.4 })
      tone(0.25, 74, 1, 0.1, { to: 48, up: 0.2 })
    },
    rise() {
      air(0, 0.95, 0.09, 380, 1100, { up: 0.3, pan: 0.3 })
      tone(0, 52, 0.95, 0.1, { to: 78, up: 0.3 })
    },
    tick(odd) {
      tone(0, odd ? 1350 : 980, 0.022, 0.13, { type: 'triangle', up: 0.002 })
      air(0, 0.014, 0.17, odd ? 4200 : 2900, 2400, { q: 1.6, up: 0.002 })
    },
    /** right at the mark. p 0..1: how exactly; the last note comes only for the very best */
    chime(p) {
      const l = [523.3, 659.3, 784, 1046.5, 1318.5].slice(0, 2 + Math.round(p * 3))
      l.forEach((hz, i) => bell(i * 0.085, hz, 0.7 + p * 0.5, 0.05 + 0.045 * p, 0.1))
    },
    /** somebody wants to get out */
    stop: () => bell(0, near(1568, 0.004), 0.9, 0.1, -0.15),
    card: () => {
      tone(0, near(1760, 0.01), 0.1, 0.14, { type: 'triangle', pan: 0.3 })
      tone(0.07, near(2349, 0.01), 0.12, 0.11, { type: 'triangle', pan: 0.3 })
    },
    nope: () => tone(0, 220, 0.18, 0.17, { type: 'triangle', to: 180 }),
    radio() {
      air(0, 0.14, 0.2, 1900, 1500, { q: 1.5 })
      tone(0.15, 1250, 0.07, 0.08)
    },
    /** bodies, poles and bags when the bus jerks. p 0..1 */
    jolt(p) {
      thud(0, 0.16 + 0.24 * p, near(70, 0.15), 0.22, near(0, 1))
      for (let i = 0, n = 2 + Math.round(p * 4); i < n; i++)
        air(0.03 + rnd() * 0.28, 0.05, 0.08 + 0.08 * p, near(2400, 0.4), near(1500, 0.3), {
          q: 4,
          up: 0.003,
          pan: rnd() * 1.4 - 0.7
        })
      tone(0.05, near(310, 0.2), 0.3, 0.02 + 0.03 * p, { type: 'sawtooth', to: 250, up: 0.08 })
      voice(1 + Math.round(p), { hz: near(190, 0.3), vol: 0.1 + 0.08 * p, pan: rnd() - 0.5 })
    },
    /** one foot of the runner. near 0..1 */
    step(k, pan = 0) {
      thud(0, 0.05 + 0.24 * k * k, near(115, 0.12), 0.08, pan)
      air(0.01, 0.06, 0.04 + 0.12 * k, near(2200, 0.25), 900, { up: 0.004, pan })
    },
    knock() {
      for (let i = 0; i < 3; i++) thud(i * 0.15 + rnd() * 0.02, near(0.32, 0.15), near(210, 0.06), 0.07, 0.45)
    },
    pant(n = 3) {
      for (let i = 0; i < n; i++) {
        air(i * 0.52, 0.2, 0.34, 1100, 1700, { up: 0.09, pan: 0.3, q: 1.1 })
        air(i * 0.52 + 0.24, 0.24, 0.44, 1500, 650, { up: 0.05, pan: 0.3, q: 1.1 })
      }
    },
    /** the whole bus is glad: a warm chord, a few voices, two who clap */
    warm() {
      ;[261.6, 329.6, 392, 523.3, 659.3].forEach((hz, i) =>
        tone(i * 0.05, hz, 2.3 - i * 0.16, 0.055, { up: 0.16, type: 'triangle', pan: i * 0.2 - 0.4 })
      )
      for (const [hz, pan] of [
        [125, -0.5],
        [205, 0.4],
        [165, 0]
      ])
        voice(2, { hz, vol: 0.09, pan })
      for (let i = 0; i < 9; i++)
        for (const s of [-0.45, 0.35])
          air(0.35 + i * 0.235 + rnd() * 0.07, 0.045, near(0.17, 0.25) * (1 - i / 14), 1900, 1100, {
            q: 1.3,
            up: 0.002,
            pan: s
          })
    },
    // ---- things that break, in the saloon
    /** cream on a wall. v 0..1 */
    splat(v = 0.6, pan = 0) {
      air(0, 0.07, 0.34 * v, 620, 260, { type: 'lowpass', up: 0.003, pan })
      air(0.012, 0.16, 0.26 * v, near(1500, 0.3), 420, { q: 2.2, up: 0.006, pan })
      tone(0, near(150, 0.2), 0.09, 0.3 * v, { to: 62, up: 0.003, pan })
      for (let i = 0; i < 4; i++)
        air(0.05 + rnd() * 0.16, 0.03, 0.12 * v, near(2400, 0.4), 1100, {
          q: 5,
          up: 0.003,
          pan: pan + rnd() * 0.4 - 0.2
        })
    },
    /** china and thin glass */
    smash(v = 0.7, pan = 0) {
      air(0, 0.05, 0.5 * v, 5200, 3000, { q: 0.6, up: 0.001, pan })
      for (let i = 0, n = 7 + Math.round(v * 9); i < n; i++) {
        const t = rnd() * rnd() * 0.5,
          hz = 2100 + rnd() * 4300
        tone(t, hz, 0.05 + rnd() * 0.16, 0.085 * v, { type: 'triangle', up: 0.001, pan: pan + rnd() * 0.5 - 0.25 })
        tone(t, hz * 1.51, 0.05, 0.04 * v, { up: 0.001, pan })
      }
    },
    /** a whole window goes */
    glass() {
      air(0, 0.5, 0.6, 6200, 2200, { q: 0.5, up: 0.001 })
      thud(0, 0.5, 74, 0.2)
      for (let i = 0; i < 34; i++) {
        const t = 0.02 + rnd() * rnd() * 1.1
        tone(t, 1700 + rnd() * 5200, 0.04 + rnd() * 0.2, 0.07 * (1 - t * 0.6), {
          type: 'triangle',
          up: 0.001,
          pan: rnd() * 1.6 - 0.8
        })
      }
    },
    crack(v = 0.5, pan = 0) {
      air(0, 0.03, 0.4 * v, 3900, 1900, { q: 1.4, up: 0.001, pan })
      air(0.025, 0.05, 0.2 * v, 2600, 1300, { q: 2.5, up: 0.001, pan })
    },
    clink(v = 0.4, pan = 0) {
      for (const k of [1, 1.47, 2.31])
        tone(rnd() * 0.02, near(2350, 0.14) * k, 0.1 + 0.1 * v, (0.12 * v) / k, { type: 'triangle', up: 0.001, pan })
    },
    clank(v = 0.5, pan = 0) {
      for (const k of [1, 1.83, 2.57, 3.9])
        tone(0, near(410, 0.06) * k, 0.5 / k + 0.1, (0.26 * v) / k, { type: 'triangle', up: 0.001, pan })
      thud(0, 0.25 * v, 130, 0.09, pan)
    },
    clonk(v = 0.5, pan = 0) {
      thud(0, 0.5 * v, 150, 0.1, pan)
      tone(0, near(620, 0.05), 0.09, 0.14 * v, { type: 'triangle', up: 0.001, pan })
    },
    /** somebody or something soft and heavy */
    bump(v = 0.5, pan = 0) {
      thud(0, 0.46 * v, near(82, 0.2), 0.14, pan)
      air(0.01, 0.09, 0.12 * v, 900, 400, { up: 0.004, pan })
    },
    thud: (v = 0.5, pan = 0) => thud(0, 0.4 * v, near(110, 0.2), 0.12, pan),
    pop(v = 1, pan = 0) {
      air(0, 0.045, 0.9 * v, 2400, 700, { type: 'lowpass', up: 0.001, pan })
      tone(0, 320, 0.05, 0.4 * v, { to: 90, up: 0.001, pan })
    },
    flop(v = 0.5, pan = 0) {
      for (const t of [0, 0.09]) air(t, 0.045, 0.3 * v, near(1500, 0.3), 600, { q: 2.5, up: 0.002, pan })
    },
    /** somebody loses the ground under the feet. high: 0 or 1 */
    yelp(high = 0, pan = 0) {
      const hz = near(high ? 420 : 235, 0.18)
      tone(0.02, hz, 0.16, 0.06, { type: 'sawtooth', to: hz * 1.5, up: 0.03, pan })
      voice(2, { hz: hz * 0.9, vol: 0.16, pan, breath: 0.3 })
    },
    /** time slows down */
    whoosh() {
      air(0, 0.55, 0.2, 2600, 190, { up: 0.05, q: 0.9 })
      tone(0, 130, 0.7, 0.16, { to: 46, up: 0.04 })
    },
    sigh() {
      air(0, 0.9, 0.17, 900, 420, { up: 0.25 })
      tone(0, 196, 1.4, 0.085, { to: 174.6, up: 0.2, type: 'triangle' })
      tone(0.02, 233.1, 1.4, 0.065, { to: 207.7, up: 0.2, type: 'triangle' })
    },
    pluck,
    /** a hand that slips on the strings */
    twang() {
      for (const hz of [196, 207.7, 277.2, 369.9]) pluck(hz, 0.16, rnd() * 0.04, 0.9)
      air(0, 0.18, 0.1, 2600, 900, { q: 3 })
    },
    /** something is put on the dashboard */
    gift() {
      thud(0, 0.14, 150, 0.08, 0.15)
      bell(0.12, 1046.5, 1, 0.09, 0.15)
      bell(0.24, 1568, 1.2, 0.07, 0.15)
    }
  }
}
// The guitar at the back: four chords, picked; the order of the notes changes a little every bar
const CHORDS = [
  [110, 164.8, 220, 261.6, 329.6],
  [87.3, 174.6, 220, 261.6, 349.2],
  [130.8, 164.8, 196, 261.6, 329.6],
  [98, 146.8, 196, 246.9, 392]
]
const PICK = [0, 2, 3, 4, 1, 3, 4, 2]
export const note = (i) => {
  const bar = Math.floor(i / 8),
    c = CHORDS[bar % 4],
    k = PICK[(i + (bar % 3 === 2 ? 3 : 0)) % 8]
  return i % 8 === 0 ? c[0] : c[k]
}

export const GAIN = 1.05
/** the kit on the loudspeaker of the game. Its own way past the usual sounds, so that these can be hushed for a moment */
export function sounds(sound, fx) {
  let bus = null,
    k = null
  const ready = () => sound.x && sound.limiter && !sound.off && sound.awake
  const get = () => {
    if (!k) {
      bus = sound.x.createGain()
      bus.gain.value = GAIN
      bus.connect(sound.limiter)
      k = kit(sound.x, bus, Math.random, fx)
    }
    return k
  }
  return {
    play(name, ...a) {
      if (ready()) get()[name](...a)
    },
    /** v: 1 the town as always, 0 silence. The sound of the game itself stays */
    hush(v, t = 0.25) {
      if (sound.x && sound.out) sound.set(sound.out.gain, 0.7 * v, t)
    },
    free() {
      bus?.disconnect()
      bus = k = null
    }
  }
}
