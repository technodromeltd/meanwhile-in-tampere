import { outsideTram, tramGain } from './tramaudio.js'

// South-west belfry, from the landmark origin and churchtower.js shutter frame.
// A game-time cue, not a reconstruction of the cathedral's ringing schedule.
const TOWER = [375.09, 127.6, -430.72]
const clamp = (x) => Math.min(1, Math.max(0, x))

export function freewheel(sound, s) {
  const bike = s.S?.mount
  const speed = s.mode === 'cycle' && !s.S.rest && bike?.kind === 'bike' ? bike.v : 0
  if (speed > 0) sound.buf('freehub')
  const level = speed > 0 ? 0.13 * clamp((speed - 0.7) / 4) * clamp(1 - bike.power * 10) : 0
  sound.loop('hub', 'freehub', level, { rate: 0.46 + 1.15 * clamp(speed / 10), cut: 5900, fade: 0.054 })
}

// Shared, non-recursive early reflections. Only short outdoor effects feed
// these taps, after distance and direction. Keep music and speech dry.
export function reflections(x, destination) {
  const input = x.createGain(),
    tone = x.createBiquadFilter()
  input.gain.value = 0
  tone.type = 'lowpass'
  tone.frequency.value = 3100
  input.connect(tone)
  for (const [seconds, level] of [
    [0.024, 0.17],
    [0.051, 0.085]
  ]) {
    const delay = x.createDelay(0.1),
      gain = x.createGain()
    delay.delayTime.value = seconds
    gain.gain.value = level
    tone.connect(delay).connect(gain).connect(destination)
  }
  return input
}

export class StreetSound {
  // Called with the existing four-per-second street survey.
  update(sound, s, gain) {
    const t = sound.clock,
      p = s.pos,
      folk = s.traffic.folk
    const outdoors = sound.awake && gain && s.high < 0.6 && p.y > 0
    const previous = this.hour
    this.hour = s.hour
    if (outdoors && s.hour >= 8.95 && s.hour < 20.01 && tramGain(p, TOWER, 410) > 0) {
      const hour = Math.floor(s.hour)
      if (s.hour - hour > 0.95) sound.buf('toll')
      if (previous < hour && s.hour - previous < 0.002 && hour >= 9 && t >= (this.nextBell ?? 0)) {
        sound.shot('toll', 0.66 * gain, { ...outsideTram(p, TOWER, 410, 58), cut: s.drive ? 1350 : 7000 })
        this.nextBell = t + 90
      }
    }

    // Centre the voices on actual nearby groups. Require several people and
    // fade continuously as they disperse, rather than switching on at a plaza.
    let weight = 0,
      x = 0,
      y = 0,
      z = 0,
      guest,
      nearest = 14
    if (outdoors && folk?.on) {
      for (const group of [folk.live, folk.act]) {
        for (const c of group || []) {
          if (c.ride || c.cr || c.hide) continue
          const d = Math.hypot(c.x - p.x, c.y + 1 - p.y, c.z - p.z)
          if (d >= 25) continue
          if (c.terr) {
            if (s.snow || s.rain > 0.35 || s.S?.weather === 2 || s.hour < 10 || s.hour > 22.5) continue
            if (d < nearest) {
              nearest = d
              guest = c
            }
          }
          const w = clamp((25 - d) / 15)
          weight += w
          x += w * c.x
          y += w * (c.y + 1)
          z += w * c.z
        }
      }
    }
    const density = clamp((weight - 2) / 7)
    if (density) {
      const target = [x / weight, y / weight, z / weight]
      if (!this.anchor || Math.hypot(...target.map((v, i) => v - this.anchor[i])) > 24) this.anchor = target
      else for (let i = 0; i < 3; i++) this.anchor[i] += (target[i] - this.anchor[i]) * 0.28
    }
    sound.loop('people', 'murmur', density * gain * 0.32 * (1 - 0.4 * s.rain), {
      pos: this.anchor,
      ref: 8,
      cut: s.drive ? 1050 : 2900,
      fade: density ? 0.65 : 0.22
    })

    if (!guest) {
      this.clink = 0
      return
    }
    const takes = sound.idx.cups?.slices
    if (!takes?.length) return
    sound.buf('cups')
    if (!this.clink) this.clink = t + 2 + Math.random() * 5
    if (t < this.clink) return
    this.clink = t + 6 + Math.random() * 13
    this.cup = ((this.cup ?? 0) + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length
    const [off, dur] = takes[this.cup]
    sound.shot('cups', 0.21 * gain, {
      ...outsideTram(p, [guest.x, guest.y + 0.45, guest.z], 14, 3),
      off,
      dur,
      rate: 0.93 + Math.random() * 0.13
    })
  }
}
