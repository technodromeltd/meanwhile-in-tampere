// Small sounds of the bus that no recording has: air of the doors, chime, warning tone, the click of the radio.
export function sounds(sound) {
  const ready = () => sound.x && sound.out && !sound.off && sound.x.state === 'running'
  let noise = null
  const air = (at, len, vol, from, to) => {
    const x = sound.x
    if (!noise) {
      noise = x.createBuffer(1, x.sampleRate, x.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain(),
      t = x.currentTime + at
    s.buffer = noise
    f.type = 'bandpass'
    f.Q.value = 0.7
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0005, t + len)
    s.connect(f).connect(g).connect(sound.out)
    s.start(t, Math.random() * 0.2, len + 0.05)
    s.onended = () => g.disconnect()
  }
  const tone = (at, hz, len, vol, type = 'sine') => {
    const x = sound.x,
      o = x.createOscillator(),
      g = x.createGain(),
      t = x.currentTime + at
    o.type = type
    o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0005, t + len)
    o.connect(g).connect(sound.out)
    o.start(t)
    o.stop(t + len + 0.05)
    o.onended = () => g.disconnect()
  }
  const when = (f) => () => ready() && f()
  return {
    open: when(() => {
      air(0, 0.75, 0.16, 2600, 900)
      tone(0.08, 784, 0.5, 0.05)
      tone(0.3, 1047, 0.7, 0.05)
    }),
    close: when(() => {
      air(0.1, 0.55, 0.13, 900, 2400)
      tone(0.02, 1047, 0.35, 0.04)
      sound.thump?.(0.16, 95, 0.12)
    }),
    /** with open doors the bus does not go */
    beep: when(() => tone(0, 620, 0.16, 0.05, 'triangle')),
    radio: when(() => {
      air(0, 0.12, 0.07, 1800, 1500)
      tone(0.13, 1250, 0.09, 0.035)
    }),
    /** a card on the reader */
    card: when(() => tone(0, 1760, 0.12, 0.028)),
    kneel: when(() => air(0, 0.4, 0.07, 700, 400))
  }
}
