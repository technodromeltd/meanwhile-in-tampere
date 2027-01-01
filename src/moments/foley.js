// One small bank per card. Route each take through the game's own mix, so
// cabin attenuation, arena acoustics and underwater filtering still apply.
export class Foley {
  constructor(sound, id) {
    this.sound = sound
    this.key = 'moment_' + id
    this.last = {}
    this.voices = new Set()
  }
  load() {
    this.sound.ready?.then(() => this.sound.buf(this.key))
  }
  play(out, name, volume, { rate = 1, pan = 0, at = 0, cut = 0, seconds = Infinity, fade = 0.035, loop = false } = {}) {
    const s = this.sound,
      x = s.x,
      takes = s.idx?.[this.key]?.takes?.[name]
    if (!out || !x || !s.awake || s.off || !takes?.length) return false
    const buffer = s.buf(this.key)
    if (!buffer) return false
    if (loop && this.bed?.name === name) {
      s.set(this.bed.g.gain, volume, 0.17)
      return true
    }
    if (loop) this.stopBed()
    let i = Math.floor(Math.random() * takes.length)
    if (i === this.last[name]) i = (i + 1) % takes.length
    this.last[name] = i
    const [offset, length] = takes[i],
      t = x.currentTime + at
    const source = x.createBufferSource(),
      g = x.createGain(),
      voice = { source, g, name }
    source.buffer = buffer
    source.playbackRate.value = rate
    let node = source
    if (cut) {
      const f = x.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = cut
      node = node.connect(f)
    }
    if (pan && x.createStereoPanner) {
      const p = x.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan))
      node = node.connect(p)
    }
    node.connect(g).connect(out)
    this.voices.add(voice)
    source.onended = () => {
      g.disconnect()
      this.voices.delete(voice)
      if (this.bed === voice) this.bed = null
    }
    if (loop) {
      this.bed = voice
      source.loop = true
      source.loopStart = offset
      source.loopEnd = offset + length
      g.gain.value = 0
      s.set(g.gain, volume, 0.17)
      source.start(t, offset + Math.random() * length)
    } else {
      const duration = Math.min(length / rate, seconds)
      g.gain.setValueAtTime(volume, t)
      g.gain.setValueAtTime(volume, t + Math.max(0, duration - fade))
      g.gain.linearRampToValueAtTime(0, t + duration)
      source.start(t, offset, duration * rate)
    }
    return true
  }
  fade({ source, g }, time) {
    const now = this.sound.x.currentTime
    if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now)
    else g.gain.cancelScheduledValues(now)
    g.gain.setTargetAtTime(0, now, time)
    source.stop(now + time * 5)
  }
  stopBed() {
    if (this.bed) this.fade(this.bed, 0.16)
    this.bed = null
  }
  stop() {
    for (const v of this.voices) this.fade(v, 0.02)
    this.bed = null
  }
}
