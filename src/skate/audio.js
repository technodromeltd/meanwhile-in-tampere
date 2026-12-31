import birch from './birch.mp3?url'
import edges from './edges.mp3?url'
import polkka from './Pyykkipojan-polkka.ogg?url'
import fallback from './Pyykkipojan-polkka.mp3?url'
import { clamp, ease } from './glide.js'

import { sing } from './sing.js'

export function audioEngine(sound, player, voices, hearth) {
  let x,
    bus,
    filter,
    monitor,
    data,
    blade,
    logs,
    fire,
    crackle,
    live = false,
    custom,
    held = false
  const sends = []
  const levels = [0, 0, 0, 0]
  player.loop = true
  // Stream the full song only near the café. Keep the original Ogg on
  // browsers with Vorbis and supply an MP3 for older WebKit.
  const source = player.canPlayType('audio/ogg; codecs="vorbis"') ? polkka : fallback
  function init() {
    if (x || !sound.x) return
    x = sound.x
    bus = x.createGain()
    bus.gain.value = 0
    bus.connect(sound.out)
    monitor = x.createAnalyser()
    monitor.fftSize = 1024
    // The full mix is one recording. Follow the same solo and chorus cues
    // as the mouths, projecting it from the four singers in world space.
    filter = x.createBiquadFilter()
    filter.Q.value = -3
    monitor.connect(filter)
    for (const pos of voices) {
      const gain = x.createGain()
      gain.gain.value = 0
      const speaker = sound.pan(pos, 4.5, 0.47)
      speaker.panningModel = 'HRTF'
      filter.connect(gain).connect(speaker).connect(bus)
      sends.push(gain.gain)
    }
    // A little reflected sound arriving from the timber walls.
    for (const [ms, side] of [
      [22, -0.75],
      [39, 0.7],
      [64, 0.25]
    ]) {
      const delay = x.createDelay(),
        pan = x.createStereoPanner(),
        gain = x.createGain()
      delay.delayTime.value = ms / 1000
      pan.pan.value = side
      gain.gain.value = 2.8 / ms
      bus.connect(delay).connect(pan).connect(gain).connect(sound.out)
    }
    data = new Float32Array(monitor.fftSize)
    x.createMediaElementSource(player).connect(monitor)
    fetch(edges)
      .then((r) => r.arrayBuffer())
      .then((b) => x.decodeAudioData(b))
      .then((b) => (blade = b))
      .catch(() => {})
  }
  // The hearth stays in the room when you pause the choir. Its sound
  // passes from one ear to the other when you move to the opposite bench.
  function fireSound(inside) {
    if (inside && !logs) {
      logs = fetch(birch)
        .then((r) => r.arrayBuffer())
        .then((b) => x.decodeAudioData(b))
        .then((buffer) => {
          crackle = buffer
        })
        .catch(() => {})
    }
    if (!crackle) return
    if (inside && !fire) {
      const src = x.createBufferSource(),
        gain = x.createGain()
      const panner = sound.pan(hearth, 2.4, 0.78)
      panner.panningModel = 'HRTF'
      gain.gain.value = 0
      src.buffer = crackle
      src.loop = true
      src.connect(gain).connect(panner).connect(sound.out)
      src.onended = () => {
        panner.disconnect()
      }
      src.start(0, Math.random() * crackle.duration)
      fire = { src, level: gain.gain }
    }
    if (!fire) return
    fire.level.setTargetAtTime(0.84 * inside, x.currentTime, 0.075)
    if (!inside) {
      fire.src.stop(x.currentTime + 0.36)
      fire = null
    }
  }
  function scrape(side, power, stop = false) {
    if (!blade) return
    const src = x.createBufferSource(),
      gain = x.createGain(),
      pan = x.createStereoPanner()
    src.buffer = blade
    const begins = [0.262, 0.68, 1.19, 2.64, 3.14, 3.73, 4.27]
    const len = stop ? 0.8 : 0.56
    src.playbackRate.value = stop ? 0.86 : 0.62 + Math.random() * 0.07
    pan.pan.value = side * 0.4
    gain.gain.setValueAtTime(0, x.currentTime)
    gain.gain.linearRampToValueAtTime(stop ? 0.58 : 0.19 + power * 0.34, x.currentTime + (stop ? 0.035 : 0.105))
    gain.gain.linearRampToValueAtTime(0, x.currentTime + len)
    src.connect(gain).connect(pan).connect(sound.out)
    src.start(0, stop ? 4.8 : begins[Math.floor(Math.random() * begins.length)], len * src.playbackRate.value)
  }
  function play() {
    if (!live || held) return
    if (!player.src) player.src = source
    // A browser may require a fresh tap. The stage also has a play button.
    player.play().catch(() => {})
  }
  function update(distance, paused = false, inside = 0) {
    if (!x) return levels
    fireSound(inside)
    const near = distance < 130
    if (!near && !live) return levels
    if (near !== live) {
      live = near
      if (near) play()
      else {
        player.pause()
        if (!paused) player.currentTime = 0
      }
    }
    const proximity = clamp(1 - distance / 130)
    const level = (0.53 + 0.58 * inside) * ease(0, 0.65, proximity)
    bus.gain.setTargetAtTime(level, x.currentTime, 0.12)
    filter.frequency.setTargetAtTime(660 + 1500 * proximity ** 4 + 14900 * inside, x.currentTime, 0.09)
    if (!near || player.paused) return levels.fill(0)
    monitor.getFloatTimeDomainData(data)
    let power = 0
    for (const v of data) power += v * v
    sing(levels, player.currentTime, ease(0.008, 0.188, Math.sqrt(power / data.length)) ** 0.45, !!custom)
    const total = levels.reduce((a, b) => a + b, 0)
    if (total > 0.001)
      for (let i = 0; i < sends.length; i++) sends[i].setTargetAtTime(levels[i] / total, x.currentTime, 0.06)
    return levels
  }
  function reset() {
    if (custom) URL.revokeObjectURL(custom)
    custom = null
    player.src = source
    held = false
    play()
  }
  async function select(file) {
    if (!x) throw Error('Audio unavailable')
    custom = URL.createObjectURL(file)
    player.src = custom
    held = false
    try {
      await player.play()
    } catch (e) {
      reset()
      throw e
    }
  }
  function toggle() {
    held = !player.paused
    if (held) player.pause()
    else play()
  }
  function replay() {
    held = false
    player.currentTime = 0
    play()
  }
  return { init, update, scrape, select, reset, play, toggle, replay }
}
