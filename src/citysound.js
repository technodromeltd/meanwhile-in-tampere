import { outsideTram } from './tramaudio.js'

export function stepSurface(k, snow, damp) {
  if (snow) return 'snow'
  if (k === 'grass' || k === 'gravel') return k
  if (damp > 0.35) return 'wet'
  return k === 'stone' ? k : 'asphalt'
}

const distance = (p, b) => Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z)

// Watch the simulation without changing its actors or its random sequence.
// A newly streamed actor establishes a baseline, never an arrival or a footfall.
export class CitySound {
  seen = new WeakMap()
  last = {}
  next = 0
  call = 0
  flap = 0
  brake = 0
  foot = 0

  play(sound, kind, volume, source, range, ref) {
    const takes = sound.idx.citylife?.takes[kind]
    if (!takes?.length) return false
    const i =
      this.last[kind] === undefined ? Math.floor(Math.random() * takes.length) : (this.last[kind] + 1) % takes.length
    const [off, dur] = takes[i]
    if (
      !sound.shot('citylife', volume, {
        ...outsideTram(sound.listener, source, range, ref),
        off,
        dur,
        rate: 0.92 + Math.random() * 0.16
      })
    )
      return false
    this.last[kind] = i
    return true
  }

  update(sound, s, gain) {
    const t = sound.clock
    if (t < this.next) return
    this.next = t + 0.075
    if (!sound.awake || !gain || s.high > 0.65) return
    const p = s.pos
    let caller,
      best = Infinity
    const daylight = s.hour >= 5 && s.hour < 22 && !s.snow && s.rain < 0.45
    for (const b of s.birds?.near || []) {
      const d = distance(p, b)
      if (d > 48) continue
      const prior = this.seen.get(b)
      this.seen.set(b, { time: t, state: b.st })
      if (d < 21 && !b.water && b.st === 1 && prior?.state === 0 && t - prior.time < 0.35 && t >= this.flap) {
        if (this.play(sound, 'wings', gain * 0.39, () => [b.x, b.y, b.z], 21, 4)) this.flap = t + 2.5
      }
      if (!daylight || (b.k !== 'gull' && !(b.k === 'duck' && b.water))) continue
      const score = d / (b.k === 'duck' ? 23 : 48)
      if (score < 1 && score < best) {
        caller = b
        best = score
      }
    }
    // One caller across the whole flock. Leave irregular stretches of quiet.
    if (caller && t >= this.call) {
      if (this.call && t - this.call < 0.35 && t >= this.flap) {
        const duck = caller.k === 'duck'
        this.play(
          sound,
          caller.k,
          gain * (duck ? 0.24 : 0.19),
          () => [caller.x, caller.y, caller.z],
          duck ? 23 : 48,
          duck ? 5 : 10
        )
      }
      this.call = t + (this.call ? 9 : 2) + Math.random() * (this.call ? 17 : 5)
    }

    for (const c of s.traffic.cars) {
      if (!c.bus || !c.e || c.hide || distance(p, c) > 38) continue
      const prior = this.seen.get(c),
        stopped = c.dwell > 0
      this.seen.set(c, { time: t, state: stopped })
      if (stopped && prior?.state === false && t - prior.time < 0.35 && t >= this.brake) {
        if (this.play(sound, 'brake', gain * 0.36, [c.mx ?? c.x, c.y + 0.65, c.mz ?? c.z], 38, 7)) this.brake = t + 1.6
      }
    }

    // Only the closest walker crossing a half-stride in this tick gets a voice.
    let walker,
      nearest = 8
    for (const c of s.traffic.folk?.live || []) {
      if (c.ride || c.bench || c.cr || c.halt || !c.mv || distance(p, c) >= 8) continue
      const prior = this.seen.get(c),
        side = c.ph < 0.5
      this.seen.set(c, { time: t, state: side })
      if (!prior || prior.state === side || t - prior.time >= 0.35) continue
      const d = distance(p, c)
      if (d < nearest) {
        nearest = d
        walker = c
      }
    }
    if (!walker || t < this.foot || sound.shots.length >= 4) return
    const { x, y, z } = walker
    const surface = stepSurface(sound.ground(x, z, s.W, y), s.snow, s.damp)
    const takes = sound.idx.footsteps?.takes?.[surface]?.[walker.run ? 'run' : 'walk']
    if (!takes?.length) return
    const [off, dur] = takes[Math.floor(Math.random() * takes.length)]
    sound.shot('footsteps', gain * (surface === 'grass' ? 0.085 : 0.14), {
      ...outsideTram(p, [x, y + 0.1, z], 8, 1.9),
      off,
      dur,
      cut: 3600,
      rate: 0.87 + Math.random() * 0.21
    })
    this.foot = t + 0.14
  }
}
