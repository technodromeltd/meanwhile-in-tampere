// The small sounds of the rod, made here: reel clicks, the scream of the drag, the humming line, splashes. The river sounds by itself.
export function makeNoise(sound) {
  let out = null,
    drag,
    hum,
    clicks = null
  const on = () => sound.x && sound.out && sound.awake !== false && out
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
        const o = Math.round((k / n) * d.length)
        for (let i = 0; i < 260; i++)
          d[o + i] =
            (Math.sin(i * 0.62) * 0.7 + (Math.random() - 0.5)) * Math.exp(-i / 42) * (0.8 + 0.2 * ((k * 7) % 3))
      }
    }
    const s = x.createBufferSource(),
      g = x.createGain(),
      f = x.createBiquadFilter()
    s.buffer = clicks
    s.loop = true
    f.type = 'bandpass'
    f.frequency.value = 2600
    f.Q.value = 0.8
    g.gain.value = 0
    s.connect(f).connect(g).connect(out)
    s.start()
    drag = { s, g, f }
    const o = x.createOscillator(),
      o2 = x.createOscillator(),
      h = x.createGain()
    o.type = 'triangle'
    o.frequency.value = 340
    o2.frequency.value = 683
    h.gain.value = 0
    o.connect(h)
    o2.connect(h)
    h.connect(out)
    o.start()
    o2.start()
    hum = { o, o2, g: h }
  }
  function stop() {
    if (!out) return
    const gone = out
    for (const s of [drag.s, hum.o, hum.o2]) s.stop(sound.x.currentTime + 0.15)
    gone.gain.setTargetAtTime(0, sound.x.currentTime, 0.03)
    setTimeout(() => gone.disconnect(), 400)
    out = drag = hum = null
  }
  // noise through a filter that moves from f0 to f1
  function puff(v, f0, f1, t, q = 0.8, attack = 0.008) {
    if (!on() || !sound.b) return
    const x = sound.x,
      n = x.currentTime,
      s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain()
    s.buffer = sound.b
    f.type = 'bandpass'
    f.Q.value = q
    f.frequency.setValueAtTime(f0, n)
    f.frequency.exponentialRampToValueAtTime(f1, n + t)
    g.gain.setValueAtTime(0.0008, n)
    g.gain.exponentialRampToValueAtTime(v, n + attack)
    g.gain.exponentialRampToValueAtTime(0.0008, n + t)
    s.connect(f).connect(g).connect(out)
    s.start(n, Math.random() * 3, t + 0.05)
    s.onended = () => g.disconnect()
  }
  function tone(v, f0, f1, t, type = 'sine') {
    if (!on()) return
    const x = sound.x,
      n = x.currentTime,
      o = x.createOscillator(),
      g = x.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, n)
    o.frequency.exponentialRampToValueAtTime(f1, n + t)
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.0006, n + t)
    o.connect(g).connect(out)
    o.start(n)
    o.stop(n + t + 0.02)
    o.onended = () => g.disconnect()
  }
  return {
    start,
    stop,
    /** reel 0..1: clicks while winding; run 0..1: line goes out; tight 0..1: the line begins to sing */
    set(reel, run, tight) {
      if (!out) return start()
      sound.set(drag.g.gain, run > 0 ? 0.1 + 0.16 * run : reel * 0.11, 0.03)
      sound.set(drag.s.playbackRate, run > 0 ? 2.1 + 1.9 * run : 0.85 + 0.25 * reel, 0.05)
      sound.set(drag.f.frequency, run > 0 ? 3000 : 2100, 0.05)
      sound.set(hum.g.gain, 0.04 * tight * tight, 0.08)
      sound.set(hum.o.frequency, 300 + 320 * tight, 0.08)
      sound.set(hum.o2.frequency, 604 + 655 * tight, 0.08)
    },
    whip: () => puff(0.5, 500, 2600, 0.32, 1.2, 0.12),
    plop(k = 1) {
      puff(0.5 * k, 900, 420, 0.28)
      tone(0.12 * k, 420, 150, 0.16)
    },
    splash(k = 1) {
      puff(0.9 * k, 1500, 500, 0.55, 0.5)
      puff(0.5 * k, 3200, 1400, 0.8, 0.5, 0.05)
    },
    nibble: () => tone(0.16, 620, 300, 0.09),
    strike() {
      tone(0.22, 300, 120, 0.18, 'triangle')
      puff(0.5, 700, 300, 0.3)
    },
    snap() {
      tone(0.22, 1900, 300, 0.07, 'square')
      puff(0.6, 3000, 700, 0.16)
    },
    thump: () => sound.thump?.(0.4, 300, 0.2)
  }
}
