import { clip } from './phrases.js'
import { localized } from '../words.js'
import { subtitle } from '../subtitles.js'

// Each person gets a turn queue. Different people may speak over one another,
// including two passengers who happen to use the same voice preset.
export class Dialogue {
  constructor(sound, game) {
    this.sound = sound
    this.game = game
    this.active = false
    this.speakers = new Map()
  }
  open() {
    this.close()
    this.active = true
  }
  close() {
    this.active = false
    for (const turn of this.speakers.values()) {
      turn.request.abort()
      clearTimeout(turn.timer)
      turn.hide?.()
      if (turn.source) {
        const now = this.sound.x.currentTime
        turn.gain.gain.setTargetAtTime(0, now, 0.012)
        turn.source.stop(now + 0.05)
      }
    }
    this.speakers.clear()
  }
  isSpeaking(speaker) {
    const turn = this.speakers.get(speaker)
    return !!(turn?.source || turn?.timer)
  }
  get remaining() {
    let left = 0
    for (const { end } of this.speakers.values()) if (end) left = Math.max(left, end - this.sound.x.currentTime)
    return left
  }
  follow() {
    for (const p of this.speakers.values()) if (p.position) this.sound.move(p.panner, p.position())
  }
  async say(voice, text, options = {}) {
    if (!this.active) return
    const {
      speaker = voice,
      label,
      pan = 0,
      rate = 1,
      duration,
      level = 0.76,
      radio = false,
      output,
      position
    } = options
    const previous = this.speakers.get(speaker)
    if (previous) {
      previous.next.push([voice, text, options])
      return
    }
    const s = this.sound,
      x = s.x,
      row = clip(this.game, voice, text)
    const request = new AbortController(),
      turn = { request, next: [] }
    this.speakers.set(speaker, turn)
    const finish = () => {
      turn.hide?.()
      if (request.signal.aborted) return
      this.speakers.delete(speaker)
      for (const args of turn.next) this.say(...args)
    }
    const show = () => {
      turn.hide = subtitle(() => localized(text) ?? text, label ? () => localized(label) ?? label : null)
    }
    let buffer
    if (row && x && !s.off && s.awake) {
      const base = (import.meta.env?.BASE_URL || './') + 'photo/dialogue/sound/' + row.name
      const ogg = new Audio().canPlayType('audio/ogg; codecs="vorbis"')
      for (const ext of ogg ? ['ogg', 'mp3'] : ['mp3']) {
        try {
          const response = await fetch(base + '.' + ext, { signal: request.signal })
          if (!response.ok) continue
          buffer = await x.decodeAudioData(await response.arrayBuffer())
          break
        } catch {
          if (request.signal.aborted) return
        }
      }
    }
    if (request.signal.aborted) return
    show()
    if (!buffer || s.off || !s.awake) {
      turn.timer = setTimeout(finish, Math.max(1800, 1200 + text.length * 52))
      return
    }
    const source = x.createBufferSource(),
      gain = x.createGain(),
      panner = output ? null : position ? s.pan(position(), 3, 0.26) : x.createStereoPanner?.()
    source.buffer = buffer
    source.playbackRate.value = rate
    gain.gain.value = level
    let node = source
    if (radio) {
      const filter = x.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 1550
      filter.Q.value = 0.56
      node = node.connect(filter)
    }
    if (panner) {
      if (!position) panner.pan.value = pan
      node = node.connect(panner)
    }
    node.connect(gain).connect(output || s.limiter || s.out)
    Object.assign(turn, { source, gain, panner, position, end: x.currentTime + buffer.duration / rate })
    source.onended = () => {
      source.disconnect()
      panner?.disconnect()
      gain.disconnect()
      finish()
    }
    source.start()
    duration?.(buffer.duration / rate)
  }
}
