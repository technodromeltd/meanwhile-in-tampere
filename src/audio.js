import { StreetSound, freewheel, reflections } from './streetsound.js'
import { CitySound, stepSurface } from './citysound.js'
import { QUAL } from './quality.js'
import { outsideTram, tramGain } from './tramaudio.js'
// Field recordings and generated driving loops, fetched when they are first needed after the Start tap. Until a recording has arrived, or if the
// files are missing, the sound made from noise is used instead, so the game is never silent because of a failed download.
//
// These two recordings may contain people talking that a listener could understand, and nobody has checked them by ear.
// They stay off until someone has listened to them.
const SPEECH_CHECKED = false
const BASE = import.meta.env.BASE_URL + 'photo/reference/',
  DATA =
    import.meta.env.BASE_URL +
    ((import.meta.env.DEV && new URLSearchParams(location.search).get('data')) || 'data') +
    '/'
const LOW = QUAL.low,
  RATE = LOW ? 24000 : 44100,
  IDLE = LOW ? 45 : 150 // seconds an unused recording stays in memory
const WEIRS = [
  [-2, 84, -199, 1],
  [86, 79, 256, 0.7],
  [125, 79, 249, 0.6],
  [-205, 92, -538, 0.8],
  [-185, 91, -484, 0.6],
  [-240, 94, -565, 0.6]
] // x, y, z, strength
const STEREO = new Set(
  LOW
    ? []
    : [
        'car_road',
        'car_snow',
        'car_wet',
        'city_quiet_winter',
        'city_hum',
        'crowd_square',
        'road_traffic',
        'wind_trees',
        'rain_yard',
        'rain_drops_ledge',
        'river_calm'
      ]
)
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }

export class Sound {
  constructor() {
    try {
      this.off = localStorage.getItem('tre-mute') === '1'
    } catch {}
  }
  // key X: no sound at all, also at the next visit
  mute(off = !this.off) {
    this.off = off
    if (this.x) this.set(this.level, off ? 0 : 0.645, 0.04)
    try {
      localStorage.setItem('tre-mute', off ? '1' : '0')
    } catch {}
    return off
  }
  start() {
    if (this.x) return
    const X = window.AudioContext || window.webkitAudioContext,
      x = (this.x = new X()),
      b = x.createBuffer(1, x.sampleRate * 4, x.sampleRate),
      d = b.getChannelData(0)
    let l = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      l = (l + 0.04 * w) / 1.04
      d[i] = l * 3 + w * 0.12
    }
    this.b = b
    this.out = x.createGain()
    this.out.gain.value = 0.7
    const lim = (this.limiter = x.createDynamicsCompressor())
    lim.threshold.value = -9
    lim.ratio.value = 12
    lim.knee.value = 6
    lim.attack.value = 0.004
    lim.release.value = 0.2
    const lv = x.createGain()
    lv.gain.value = this.off ? 0 : 0.645
    this.level = lv.gain
    this.out.connect(lim).connect(lv).connect(x.destination) // the limiter lifts quiet sound by 1/0.645
    this.rec = x.createGain()
    this.rec.gain.value = 1.7
    this.rec.connect(this.out)
    this.reflections = reflections(x, this.rec)
    this.streetSound = new StreetSound()
    // fallback and the car: filtered noise and oscillators
    const n = (f, q, t) => {
      const s = x.createBufferSource()
      s.buffer = b
      s.loop = true
      const g = x.createGain(),
        k = x.createBiquadFilter()
      k.type = t
      k.frequency.value = f
      k.Q.value = q
      g.gain.value = 0
      s.connect(k).connect(g).connect(this.out)
      s.start(0, Math.random() * 3)
      return { g: g.gain, f: k.frequency }
    }
    this.wind = n(380, 0.4, 'lowpass')
    this.water = n(900, 0.3, 'lowpass')
    this.city = n(140, 0.5, 'lowpass')
    this.rain = n(3200, 0.4, 'highpass')
    this.road = n(700, 0.5, 'lowpass')
    this.eng = this.motor()
    this.eng2 = null
    this.files = {}
    this.lp = {}
    this.queue = []
    this.busy = 0
    this.shots = []
    this.errors = []
    this.trams = new Map()
    this.t4 = 0
    this.clock = 0
    this.nextTrain = 60 + Math.random() * 90
    // browsers pause sound after a phone call or in a hidden tab; wake it with the next touch
    const wake = () => {
      if (x.state !== 'running' && !document.hidden && !this.asleep) x.resume().catch(() => {})
    }
    for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true })
    document.addEventListener('visibilitychange', () =>
      (document.hidden || this.asleep ? x.suspend() : x.resume()).catch(() => {})
    )
    this.ready = fetch(BASE + 'index.json')
      .then((r) => {
        if (!r.ok) throw new Error('index ' + r.status)
        return r.json()
      })
      .then((j) => {
        if (!j.audio) throw new Error('no audio list')
        this.idx = j.audio
        this.idx.bite = { ogg: '../../bite.ogg', mp3: '../../bite.mp3', channels: 1 }
        this.buf('footsteps')
        this.buf('citylife')
      })
      .catch((e) => this.errors.push(e.message))
  }
  // the photo mode stops all sound; no key, click or change of the window wakes it before the mode is left
  sleep(on) {
    this.asleep = on
    if (on) this.x?.suspend().catch(() => {})
    else if (!document.hidden) this.x?.resume().catch(() => {})
  }
  // A context that stands still keeps what is started in it and plays all of it at once when it wakes: nothing is started then.
  get awake() {
    return this.x?.state === 'running'
  }
  set(p, v, t = 0.12) {
    if (!Number.isFinite(v)) return // the browser would throw, once in every picture
    p.setTargetAtTime(v, this.x.currentTime, t)
  }

  // ---------------------------------------------------------------- engines
  // Four cylinders: one turn of the wave is two turns of the crank, so the fourth harmonic is the beat of the ignition. Load opens the filter and drives it harder.
  motor(to = this.out) {
    const x = this.x,
      H = [
        0, 0.05, 0.16, 0.06, 1, 0.07, 0.24, 0.06, 0.62, 0.05, 0.16, 0.04, 0.36, 0.03, 0.1, 0.03, 0.22, 0, 0.06, 0, 0.12
      ],
      re = new Float32Array(H.length),
      im = Float32Array.from(H, (h, i) => h * (i % 3 === 1 ? -1 : 1)),
      w = x.createPeriodicWave(re, im),
      o = x.createOscillator(),
      o2 = x.createOscillator(),
      pre = x.createGain(),
      sh = x.createWaveShaper(),
      lp = x.createBiquadFilter(),
      body = x.createBiquadFilter(),
      g = x.createGain(),
      n = x.createBufferSource(),
      nf = x.createBiquadFilter(),
      ng = x.createGain(),
      g2 = x.createGain()
    o.setPeriodicWave(w)
    o2.setPeriodicWave(w)
    o2.detune.value = 9
    g2.gain.value = 0.45
    const c = new Float32Array(257)
    for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 2.2 + 0.15) - 0.13
    sh.curve = c
    lp.type = 'lowpass'
    lp.frequency.value = 300
    lp.Q.value = 0.8
    body.type = 'peaking'
    body.frequency.value = 145
    body.Q.value = 0.9
    body.gain.value = 6
    g.gain.value = 0
    pre.gain.value = 0.4
    n.buffer = this.b
    n.loop = true
    nf.type = 'bandpass'
    nf.Q.value = 0.7
    ng.gain.value = 0
    o.connect(pre)
    o2.connect(g2).connect(pre)
    n.connect(nf).connect(ng).connect(pre)
    pre.connect(sh).connect(lp).connect(body).connect(g).connect(to)
    o.start()
    o2.start()
    n.start(0, Math.random() * 3)
    return { f: [o.frequency, o2.frequency], pre: pre.gain, lp: lp.frequency, g: g.gain, nf: nf.frequency, ng: ng.gain }
  }
  run(m, rpm, load, vol, cut, t = 0.035) {
    const f = rpm / 120
    this.set(m.f[0], f, t)
    this.set(m.f[1], f, t)
    this.set(m.pre, 0.28 + load * 0.75, 0.05)
    this.set(m.lp, (230 + rpm * 0.1 + load * (420 + rpm * 0.16)) * cut, 0.06)
    this.set(m.nf, 300 + rpm * 0.22, 0.05)
    this.set(m.ng, 0.05 + load * 0.35, 0.05)
    this.set(m.g, vol, 0.06)
  }
  drive(now, S) {
    const s = S.rest ? { ...now, drive: false } : now, // the car waits while the map or a page is open
      rpm = S.rpm || 820,
      load = S.load || 0,
      k = rpm / 6000,
      in_ = S.cam === 0
    // Five driving loops (tools/drive_audio.py) follow the revs of driving.js: idle was made at about 1020 turns a minute, the engine under load at about 3480. Inside the car they are duller.
    const layer = (n, v, rate, cut) => this.loop(n, n, s.drive ? v : 0, { rate, cut, fade: 0.1 }),
      blend = ss(1410, 2280, rpm),
      q = in_ ? 0.8 : 1,
      sp = s.drive ? Math.abs(s.v) : 0
    if (s.drive) {
      this.buf('car_idle')
      this.buf('car_drive')
      this.buf('car_road')
    }
    const idle = layer('car_idle', 0.34 * Math.sqrt(1 - blend) * q, cl(rpm / 1020, 0.6, 2.2), in_ ? 1400 : 9000),
      motor = layer(
        'car_drive',
        (0.32 + load * 0.36) * Math.sqrt(blend) * q,
        cl(rpm / 3480, 0.35, 2.1),
        (1050 + 5000 * load) * (in_ ? 0.5 : 1)
      )
    const roll = Math.sqrt(cl(sp / 29)) * q,
      rr = 0.7 + 0.65 * cl(sp / 34),
      snow = S.snow > 0.5,
      wet = snow ? 0 : cl(s.rain || 0),
      cr = in_ ? 1600 : 12000,
      road = layer('car_road', roll * (snow ? 0.16 : 0.48 - wet * 0.13), rr, cr)
    layer('car_wet', roll * wet * 0.29, rr, cr)
    layer('car_snow', snow ? roll * 0.41 : 0, rr, cr)
    if (road && s.drive) this.set(this.road.g, Math.min(0.3, (S.rough || 0) * 0.16), 0.08) // what is left of the noise: the rumble of rough ground
    // Use the existing synthesized engine for the bike. Keep the car
    // recordings silent and let its clutch and gearbox set the pitch.
    const bike = !S.rest && S.mount?.fit?.peg && S.mount
    if (bike)
      this.run(this.eng, bike.rpm || 1350, bike.power, 0.038 + 0.076 * bike.power + Math.abs(bike.v) * 0.0014, 1.35)
    else
      this.run(
        this.eng,
        rpm,
        load,
        s.drive
          ? ((idle ? 0 : 1 - blend) + (motor ? 0 : blend)) *
              (0.045 + 0.05 * k + 0.075 * load * (0.5 + k)) *
              (in_ ? 0.85 : 1)
          : 0,
        in_ ? 0.62 : 1
      )
    if (s.drive) {
      if (S.shifted !== this.was) {
        if (this.was !== undefined && S.shifted) this.thump(0.05, 420, 0.05)
        this.was = S.shifted
      }
      if (S.knock > 0) {
        this.thump(Math.min(0.5, S.knock * 0.4), 170, 0.09)
        S.knock = 0
      }
    } else S.knock = 0
    // the nearest bus or lorry of the traffic has a diesel of its own
    let b = null,
      bd = 48
    const P = s.pos,
      T = s.traffic
    if (P && T && s.dt)
      for (const c of T.cars)
        if (c.e && c.kt && (c.bus || c.kt.name === 'truck')) {
          const d = Math.hypot((c.mx ?? c.x) - P.x, (c.mz ?? c.z) - P.z, c.y - P.y)
          if (d < bd) {
            bd = d
            b = c
          }
        }
    if (b && !this.eng2) {
      this.p2 = this.pan([b.x, b.y, b.z], 6, 1.1)
      this.p2.connect(this.out)
      this.eng2 = this.motor(this.p2)
    }
    if (this.eng2) {
      const e = (this.e2 ||= { r: 620, v: 0, l: 0 }),
        dt = s.dt || 0.016
      if (b) {
        const a = (b.v - e.v) / dt
        e.v = b.v
        e.l += ((a > 0.3 ? 0.85 : 0.08) - e.l) * Math.min(1, dt * 4)
        const g = b.v < 6 ? 260 : b.v < 10 ? 160 : 115
        e.r += (Math.max(620, Math.min(2100, 620 + ((b.v * g) % 1300) * (b.v > 0.3))) - e.r) * Math.min(1, dt * 5)
        this.move(this.p2, [b.mx ?? b.x, b.y + 0.8, b.mz ?? b.z])
      }
      this.run(this.eng2, e.r, e.l, b ? 0.3 * (1 - bd / 48) * (s.drive ? 0.5 : 1) : 0, 0.8, 0.09)
    }
  }
  thump(v, f, t) {
    if (!this.awake) return
    const x = this.x,
      s = x.createBufferSource(),
      l = x.createBiquadFilter(),
      g = x.createGain(),
      n = x.currentTime
    s.buffer = this.b
    l.type = 'lowpass'
    l.frequency.value = f
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.0008, n + t)
    s.connect(l).connect(g).connect(this.out)
    s.start(n, Math.random() * 3, t + 0.02)
    s.onended = () => g.disconnect()
  }

  // ---------------------------------------------------------------- recordings
  // Returns the decoded sound, or null while it is on its way (or if it cannot be had).
  buf(name) {
    if (!this.idx?.[name] || (!SPEECH_CHECKED && (name === 'city_hum' || name === 'crowd_square'))) return null
    const f = (this.files[name] ||= { state: 'idle', buf: null, used: 0 })
    f.used = this.clock
    if (f.state === 'failed' && this.clock > f.again) f.state = 'idle'
    if (f.state === 'idle') {
      f.state = 'waiting'
      this.queue.push(name)
      this.pump()
    }
    return f.buf
  }
  pump() {
    while (this.busy < 2 && this.queue.length) {
      this.busy++
      this.load(this.queue.shift()).finally(() => {
        this.busy--
        this.pump()
      })
    }
  }
  async load(name) {
    const f = this.files[name],
      i = this.idx[name],
      ogg = new Audio().canPlayType('audio/ogg; codecs="vorbis"')
    f.state = 'loading'
    for (const k of ogg ? ['ogg', 'mp3'] : ['mp3', 'ogg'])
      try {
        const r = await fetch(BASE + i[k])
        if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(r.status)
        const raw = await r.arrayBuffer()
        let b
        const O = window.OfflineAudioContext || window.webkitOfflineAudioContext
        try {
          b = await new Promise((ok, no) => {
            const p = new O(i.channels || 1, 1, RATE).decodeAudioData(raw.slice(0), ok, no)
            p?.catch?.(no)
          })
        } catch {
          b = await new Promise((ok, no) => {
            const p = this.x.decodeAudioData(raw, ok, no)
            p?.catch?.(no)
          })
        }
        if (b.numberOfChannels > 1 && !STEREO.has(name)) {
          const m = this.x.createBuffer(1, b.length, b.sampleRate),
            o = m.getChannelData(0),
            L = b.getChannelData(0),
            R = b.getChannelData(1)
          for (let q = 0; q < o.length; q++) o[q] = (L[q] + R[q]) * 0.5
          b = m
        }
        f.buf = b
        f.kind = k
        f.state = 'ready'
        return
      } catch (e) {
        this.errors.push(`${name}.${k}: ${e?.message || e}`)
      }
    f.state = 'failed'
    f.again = this.clock + 30
  }
  // A looping sound with a smooth volume. It is only a running source while it can be heard.
  loop(id, name, v, { pos, ref = 10, roll = 1, rate = 1, cut = 0, fade = 0.5 } = {}) {
    if (this.winter && name === 'river_calm') return false
    // The roller coasters and drop tower also use this recording for their rails.
    // Apply the same range to every exterior source. Cabin loops have no position.
    if (name === 'tram_roll' && pos) {
      v *= tramGain(this.listener, pos, 55)
      if (v < 0.002) fade = 0.035
    }
    let o = this.lp[id]
    const x = this.x
    if (o) o.told = this.clock
    if (v < 0.002) {
      if (o) {
        this.set(o.g.gain, 0, fade)
        if (this.clock - o.heard > 4) this.drop(id)
      }
      return !!this.files[name]?.buf
    }
    if (o && o.name !== name) {
      this.drop(id)
      o = null
    }
    if (!o) {
      const b = this.buf(name)
      if (!b) return false
      const i = this.idx[name],
        s = x.createBufferSource(),
        g = x.createGain()
      s.buffer = b
      s.loop = true
      s.loopStart = i.loopStart || 0
      s.loopEnd = Math.min(i.loopEnd || b.duration, b.duration)
      g.gain.value = 0
      o = this.lp[id] = { name, s, g, told: this.clock }
      let n = s
      if (cut) {
        o.f = x.createBiquadFilter()
        o.f.type = 'lowpass'
        o.f.Q.value = 0.3
        o.f.frequency.value = cut
        n = n.connect(o.f)
      }
      n = n.connect(g)
      if (pos) {
        o.p = this.pan(pos, ref, roll)
        n.connect(o.p).connect(this.rec)
      } else n.connect(this.rec)
      s.start(0, s.loopStart + Math.random() * (s.loopEnd - s.loopStart))
    }
    this.buf(name)
    o.heard = this.clock
    this.set(o.g.gain, v, fade)
    this.set(o.s.playbackRate, rate, 0.15)
    if (o.f && cut) this.set(o.f.frequency, cut, 0.3)
    if (o.p && pos) this.move(o.p, pos)
    return true
  }
  drop(id) {
    const o = this.lp[id]
    if (!o) return
    delete this.lp[id]
    try {
      this.set(o.g.gain, 0, 0.05)
      o.s.stop(this.x.currentTime + 0.4)
      o.s.onended = () => {
        o.g.disconnect()
        o.p?.disconnect()
      }
    } catch {}
  }
  pan(p, ref, roll) {
    const n = this.x.createPanner()
    n.panningModel = 'equalpower'
    n.distanceModel = 'inverse'
    n.refDistance = ref
    n.rolloffFactor = roll
    n.maxDistance = 5000
    this.move(n, p)
    return n
  }
  move(n, p) {
    if (!Number.isFinite(p[0] + p[1] + p[2])) return
    if (n.positionX) {
      n.positionX.value = p[0]
      n.positionY.value = p[1]
      n.positionZ.value = p[2]
    } else n.setPosition(p[0], p[1], p[2])
  }
  // One recording played once. follow() gives its position while it sounds.
  shot(name, v, { pos, speaker, follow, level, ref = 10, roll = 0.6, rate = 1, at = 0, off, dur, cut = 0 } = {}) {
    if (level && follow) pos = follow()
    const gain = level ? level(pos) : 1
    if (!gain) return null
    const b = this.buf(name)
    if (!b || !this.awake || this.shots.length > (LOW ? 6 : 12)) return null
    const x = this.x,
      s = x.createBufferSource(),
      g = x.createGain()
    s.buffer = b
    s.playbackRate.value = rate
    g.gain.value = v
    let n = s
    if (cut) {
      const f = x.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = cut
      n = n.connect(f)
    }
    n = n.connect(g)
    const o = { name, s, g, follow, pos, level }
    // A separate gain leaves the recording's own fade-in intact.
    if (level) {
      o.local = x.createGain()
      o.local.gain.value = gain
      n = n.connect(o.local)
    }
    if (pos) {
      o.p = this.pan(pos, ref, roll)
      if (speaker) {
        o.speaker = speaker
        o.volume = v
        o.p.panningModel = 'HRTF'
        o.p.coneInnerAngle = 110
        o.p.coneOuterAngle = 290
        o.p.coneOuterGain = 0.56
        o.filter = x.createBiquadFilter()
        o.filter.frequency.value = 15000
        n = n.connect(o.filter)
      }
      n = n.connect(o.p)
    }
    n.connect(this.rec)
    if (name === 'footsteps' || name === 'citylife' || name === 'cups' || name === 'car_pass')
      n.connect(this.reflections)
    if (at > 0) {
      g.gain.setValueAtTime(0.0001, x.currentTime)
      g.gain.linearRampToValueAtTime(v, x.currentTime + 0.6)
    }
    dur ? s.start(0, off ?? at, dur) : s.start(0, at)
    s.onended = () => {
      this.shots = this.shots.filter((q) => q !== o)
      o.local?.disconnect()
      g.disconnect()
      o.p?.disconnect()
    }
    this.shots.push(o)
    return o
  }

  // ---------------------------------------------------------------- every frame
  // Two counter-rotating motor pairs, heard from the airframe. Use a
  // filtered copy of our air noise for blade wash. Stop the sources on exit.
  quad(d) {
    const x = this.x
    if (!d) {
      if (!this.rotors) return
      this.set(this.rotors.volume, 0, 0.045)
      for (const source of this.rotors.sources) source.stop(x.currentTime + 0.35)
      this.rotors = null
      return
    }
    if (!this.rotors) {
      const out = x.createGain(),
        air = x.createBufferSource(),
        filter = x.createBiquadFilter()
      out.gain.value = 0
      out.connect(this.out)
      filter.type = 'bandpass'
      filter.Q.value = 0.65
      air.buffer = this.b
      air.loop = true
      air.connect(filter).connect(out)
      air.start()
      const motors = [0, 1].map(() => {
        const osc = x.createOscillator(),
          gain = x.createGain()
        osc.type = 'triangle'
        gain.gain.value = 0.085
        osc.connect(gain).connect(out)
        osc.start()
        return osc
      })
      this.rotors = { volume: out.gain, cutoff: filter.frequency, sources: [...motors, air] }
    }
    const { sources, volume, cutoff } = this.rotors
    const wind = Math.min(0.055, d.speed * 0.002)
    if (d.acro) {
      // Follow both ends of the motor speed range through a hard turn.
      const m = d.acro.motors,
        low = Math.min(...m),
        high = Math.max(...m)
      this.set(sources[0].frequency, 72 + 492 * low, 0.025)
      this.set(sources[1].frequency, 76 + 492 * high, 0.025)
      this.set(volume, 0.045 + high * 0.092 + wind, 0.04)
    } else {
      const bladeHz = 222 + d.load * 90,
        split = 2.5 + d.roll * 8 + Math.sin(x.currentTime * 2.2)
      this.set(sources[0].frequency, bladeHz + split, 0.09)
      this.set(sources[1].frequency, bladeHz - split, 0.09)
      this.set(volume, 0.065 + d.load * 0.032 + wind, 0.12)
    }
    this.set(cutoff, 760 + d.speed * 38 + d.load * 300, 0.08)
  }
  update(s) {
    if (!this.x) return
    this.winter = !!s.snow
    this.listener = s.pos
    const x = this.x,
      P = s.pos,
      dt = s.dt || 0.016
    this.clock += dt
    if (P)
      for (const o of this.shots) {
        if (!o.speaker) continue
        const [X, Y, Z] = o.follow(),
          a = o.speaker.hello ? Math.atan2(X - P.x, Z - P.z) : o.speaker.a || 0
        this.move(o.p, [X, Y, Z])
        o.p.setOrientation(-Math.sin(a), 0, -Math.cos(a))
        if (this.clock < o.nextWall) continue
        o.nextWall = this.clock + 0.12
        const dx = X - P.x,
          dy = Y - P.y,
          dz = Z - P.z,
          d = Math.hypot(dx, dy, dz)
        let blocked = false
        for (let i = 1, n = Math.min(24, Math.ceil(d)); i < n; i++) {
          if (s.W?.inside(P.x + (dx * i) / n, P.z + (dz * i) / n, P.y + (dy * i) / n)) {
            blocked = true
            break
          }
        }
        this.set(o.filter.frequency, blocked ? 1150 : Math.max(4200, 16000 - 650 * d), 0.06)
        this.set(o.g.gain, o.volume * (blocked ? 0.32 : 1), 0.06)
      }
    // Who plays a loop says so in every picture. One that nobody speaks for any more (the map holds its ship, a door has closed behind the player) falls silent and ends.
    for (const id in this.lp) {
      const quiet = this.clock - this.lp[id].told
      if (quiet > 5 || (this.winter && this.lp[id].name === 'river_calm')) this.drop(id)
      else if (quiet > 0.6) this.set(this.lp[id].g.gain, 0, 0.25)
    }
    if (P) {
      const L = x.listener,
        cp = Math.cos(s.pitch || 0),
        f = [-Math.sin(s.yaw) * cp, Math.sin(s.pitch || 0), -Math.cos(s.yaw) * cp]
      if (L.positionX) {
        L.positionX.value = P.x
        L.positionY.value = P.y
        L.positionZ.value = P.z
        L.forwardX.value = f[0]
        L.forwardY.value = f[1]
        L.forwardZ.value = f[2]
        L.upX.value = 0
        L.upY.value = 1
        L.upZ.value = 0
      } else {
        L.setPosition(P.x, P.y, P.z)
        L.setOrientation(f[0], f[1], f[2], 0, 1, 0)
      }
    }
    if (s.drone || this.rotors) this.quad(s.drone)
    const real = this.idx && P ? this.world(s, dt) : {}
    const skating = s.mode === 'skate'
    this.set(this.wind.g, skating || real.wind ? 0 : 0.05 + s.high * 0.35 + s.wind * 0.05, 0.5)
    this.set(this.water.g, s.snow || real.water ? 0 : s.water * 0.6, s.snow ? 0.03 : 0.5)
    this.set(this.city.g, skating ? 0 : real.city ? 0.05 : 0.22, 0.5)
    this.set(this.rain.g, real.rain ? 0 : s.rain * 0.1, 0.5)
    {
      const S = s.S || {},
        v = Math.abs(s.v),
        r = S.rough || 0
      const cycle = !S.rest && S.mount?.land && S.mount
      const speed = cycle ? Math.abs(cycle.v) : v
      const roll = cycle ? Math.min(0.24, speed * (cycle.soft ? 0.024 : cycle.paved ? 0.017 : 0.009)) : 0
      this.set(this.road.g, s.drive && !S.rest ? Math.min(0.4, v * 0.0085 + v * v * 0.00022 + r * 0.16) : roll, 0.08)
      this.set(this.road.f, 260 + speed * 34 + (cycle ? (cycle.soft ? 340 : 0) : r * 500), 0.1)
      freewheel(this, s)
      this.drive(s, S)
    }
  }
  world(s, dt) {
    const P = s.pos,
      W = s.W,
      T = s.traffic,
      h = s.hour,
      in_ = s.mode === 'skate' ? 0 : s.drive ? 0.45 : (T.ride?.deaf ?? 1),
      near = 1 - s.high * 0.75,
      busy = ss(5, 8, h) * (1 - ss(20, 24, h)) + 0.12,
      out = {},
      q = (this.near4 ||= { river: 99, wall: 0, dens: 0 })
    // four times a second: what is around the listener
    this.t4 -= dt
    if (this.t4 < 0) {
      this.t4 = 0.25
      q.river = 99
      for (const r of [0, 7, 15, 26, 40]) {
        for (let a = 0; a < 8; a++) {
          const X = P.x + Math.cos(a * 0.785) * r,
            Z = P.z + Math.sin(a * 0.785) * r,
            w = X > -330 && X < 190 && Z > -640 && Z < 440 ? W.water(X, Z) : -99
          if (w > 77.25 && w < 95.15 && W.height(X, Z) < w) {
            q.river = Math.hypot(r, Math.max(0, P.y - w - 2))
            break
          }
        }
        if (q.river < 99) break
      }
      q.wall = 0
      for (let a = 0; a < 8; a++)
        if (W.inside(P.x + Math.cos(a * 0.785) * 4, P.z + Math.sin(a * 0.785) * 4, P.y)) q.wall += 0.25
      q.wall = Math.min(1, q.wall)
      this.set(this.reflections.gain, P.y > 0 ? q.wall * in_ * near : 0, 0.18)
      this.streetSound.update(this, s, in_)
      q.dens = 0
      for (const c of T.cars)
        if (c.v > 1)
          q.dens +=
            ((Math.min(1, c.v / 11) * 26) / (26 + Math.hypot(c.x - P.x, c.z - P.z, c.y - P.y))) *
            (Math.hypot(c.x - P.x, c.z - P.z) < 220 ? 1 : 0)
      this.birds(s)
      for (const [k, f] of Object.entries(this.files))
        if (f.buf && this.clock - f.used > IDLE && !Object.values(this.lp).some((o) => o.name === k)) {
          f.buf = null
          f.state = 'idle'
        }
    }
    // town and traffic beds
    out.city = this.loop('town', 'city_quiet_winter', (0.34 + 0.16 * (1 - busy)) * near * in_, { fade: 1 })
    if (SPEECH_CHECKED) {
      this.loop('hum', 'city_hum', 0.4 * busy * near * in_ * (s.snow ? 0.6 : 1), { fade: 1 })
      const sq = Math.min(
        ...[
          [-91, 412],
          [-96, 45]
        ].map(([a, b]) => Math.hypot(a - P.x, b - P.z))
      )
      this.loop('crowd', 'crowd_square', s.snow ? 0 : 0.45 * busy * (1 - ss(20, 90, sq)) * near * in_, { fade: 1 })
    }
    this.loop(
      'traffic',
      'road_traffic',
      (0.07 * busy + 0.3 * cl(q.dens / 5)) * (1 - s.high * 0.4) * in_ * (s.snow ? 0.8 : 1),
      { cut: 700 + 5200 * cl(q.dens / 4) * near, fade: 0.9 }
    )
    // weather
    const gust =
      0.6 + 0.4 * Math.sin(this.clock * 0.31) * Math.sin(this.clock * 0.127 + 1) + 0.18 * Math.sin(this.clock * 0.83)
    out.wind = this.loop(
      'wind',
      'wind_trees',
      cl((0.07 + s.wind * 0.12 + s.high * 0.85 + (s.snow ? 0.08 : 0)) * gust, 0.02, 1) *
        (s.mode === 'skate' ? 0.06 : s.drive ? 0.4 : 1),
      { cut: s.snow ? 2600 : 7000, fade: 0.8 }
    )
    out.rain = this.loop('rain', 'rain_yard', s.rain * 0.75 * (s.drive ? 0.5 : 1), { fade: 0.8 })
    this.loop('drops', 'rain_drops_ledge', s.rain * (s.drive ? 0.7 : 0.5 * q.wall), { fade: 0.8 })
    if (s.rain < 0.003) out.rain = true
    // water: the real weir recording at each dam, close roar beside the foam, a quiet river along the quays
    const w = WEIRS.map((e, i) => [Math.hypot(e[0] - P.x, e[1] - P.y, e[2] - P.z), e, i]).sort((a, b) => a[0] - b[0])
    out.water = true
    WEIRS.forEach((e, i) => {
      const k = w.findIndex((o) => o[2] === i),
        d = w[k][0],
        a = k < (LOW ? 1 : 2) ? 1 - ss(170, 300, d) : 0
      if (
        !this.loop('weir' + i, 'rapids_tammerkoski', 1.5 * e[3] * a * in_, {
          pos: e,
          ref: 16,
          roll: 1.15,
          fade: 0.6
        }) &&
        a > 0
      )
        out.water = false
    })
    this.loop('roar', 'rapids_roar_near', 0.8 * w[0][1][3] * (1 - ss(12, 45, w[0][0])) * in_, {
      pos: w[0][1],
      ref: 14,
      roll: 1
    })
    this.loop('river', 'river_calm', 0.32 * (1 - ss(3, 42, q.river)) * in_, { fade: 0.8 })
    this.citySound ??= new CitySound()
    this.citySound.update(this, s, in_)
    this.vehicles(s, in_)
    return out
  }
  // A blackbird or two in real tree crowns: loudest at dawn and in the evening, silent in winter and rain.
  birds(s) {
    const P = s.pos,
      h = s.hour,
      lv =
        s.snow || s.rain > 0.3
          ? 0
          : 0.3 +
            0.7 * Math.max(ss(2, 3.5, h) * (1 - ss(8, 11, h)), ss(16, 19, h) * (1 - ss(22.5, 24, h))) -
            0.22 * (1 - ss(1.5, 2.5, h))
    this.bd ||= [{ v: 0 }, { v: 0 }]
    this.bd.forEach((b, i) => {
      const d = b.p ? Math.hypot(b.p[0] - P.x, b.p[2] - P.z) : 1e9
      if (d > 120) {
        b.out = 1
        if (!this.lp['bird' + i] || b.v === 0) {
          const t = s.W.trees,
            c = []
          for (let k = 0; k < t.length; k += 4) {
            const e = Math.hypot(t[k] - P.x, t[k + 1] - P.z)
            if (e > 14 && e < 80) c.push(k)
          }
          if (c.length > 3) {
            const k = c[(Math.random() * c.length) | 0]
            b.p = [t[k], s.W.height(t[k], t[k + 1]) + 7, t[k + 1]]
            b.out = 0
          } else b.p = null
        }
      } else b.out = 0
      b.v = b.out || !b.p || (LOW && i) ? 0 : lv * (i ? 0.45 : 0.75) * (s.drive ? 0.3 : 1)
      if (b.p)
        this.loop('bird' + i, 'birds_blackbird', b.v, { pos: b.p, ref: 12, roll: 1, rate: i ? 0.93 : 1, fade: 0.5 })
    })
  }
  vehicles(s, in_) {
    const P = s.pos,
      T = s.traffic
    T.trams.forEach((t, i) => {
      const m = t.m[2]?.position
      if (!m || !t.trail) {
        this.drop('tram' + i)
        this.trams.delete(t)
        return
      }
      const e = this.trams.get(t) || { v: 0, arr: -99, dep: -99 }
      this.trams.set(t, e)
      const pos = [m.x, m.y + 1, m.z],
        rd = t.riding && in_ < 0.9,
        k = rd ? 0.6 : in_
      this.loop('tram' + i, 'tram_roll', 0.75 * cl(t.v / 9) * k, {
        pos,
        ref: 11,
        roll: 1.1,
        rate: 0.7 + 0.5 * cl(t.v / 11),
        fade: 0.14,
        cut: rd ? 420 + 75 * t.v : 14000
      })
      const arriving = t.v < e.v - 0.004 && t.v < 9 && t.v > 1.5 && this.clock - e.arr > 25,
        departing = t.v > e.v && t.v > 0.05 && e.still > 2 && this.clock - e.dep > 20
      if (k && (arriving || departing)) {
        const started = this.shot(arriving ? 'tram_arrive' : 'tram_depart', 0.5 * k, {
          ...outsideTram(P, () => (t.trail ? [m.x, m.y + 1, m.z] : null), 45, 12),
          at: arriving ? 5 : 0,
          cut: rd ? 900 : 0
        })
        if (started) e[arriving ? 'arr' : 'dep'] = this.clock
      }
      e.still = t.v < 0.05 ? (e.still || 0) + (s.dt || 0.016) : t.v > 0.6 ? 0 : e.still
      e.v = t.v
    })
    // a car driving past: the recording peaks 3.2 s after its start, so it starts that long before the car is closest
    let n = this.shots.filter((o) => o.name === 'car_pass').length
    if (this.clock > (this.nextCar || 0) && n < (LOW ? 2 : 4))
      for (const c of T.cars) {
        if (c.v < 4 || this.clock - (c.heard ?? -99) < 14) continue
        const rx = P.x - c.x,
          rz = P.z - c.z
        if (rx * rx + rz * rz > 3600 || Math.abs(P.y - c.y) > 14) continue
        const dx = -Math.sin(c.a),
          dz = -Math.cos(c.a),
          t = (rx * dx + rz * dz) / c.v,
          miss = Math.abs(rx * dz - rz * dx)
        if (t < 1.2 || t > 3.3 || miss > 18) continue
        if (
          this.shot('car_pass', 0.55 * cl(c.v / 11, 0.35) * in_, {
            pos: [c.x, c.y + 0.6, c.z],
            follow: () => [c.x, c.y + 0.6, c.z],
            ref: 10,
            roll: 0.45,
            rate: 0.92 + Math.random() * 0.16,
            at: Math.max(0, 3.2 - t)
          })
        ) {
          c.heard = this.clock
          this.nextCar = this.clock + 0.4
          break
        }
      }
    // now and then a train behind the houses, never when standing by the empty tracks
    if (this.clock > this.nextTrain) {
      const z = cl(P.z, -350, 350),
        d = Math.hypot(600 - P.x, z - P.z)
      this.nextTrain = this.clock + 20
      if (d > 90 && d < 420 && this.shot('train_pass', 0.5 * in_, { pos: [600, 95, z], ref: 45, roll: 1 }))
        this.nextTrain = this.clock + 170 + Math.random() * 200
    }
    // A recording can last through a flight or a jump to another district. Retire
    // it on leaving the source, so returning later cannot bring the tail back.
    for (const o of this.shots) {
      if (o.stopping || o.speaker) continue
      const pos = o.follow ? o.follow() : o.pos
      if (o.level) {
        const gain = o.level(pos)
        this.set(o.local.gain, gain, 0.025)
        if (!gain) {
          o.stopping = true
          o.s.stop(this.x.currentTime + 0.12)
          continue
        }
      }
      if (o.follow && o.p) this.move(o.p, pos)
    }
  }

  // ---------------------------------------------------------------- footsteps
  // What is under the feet, read from the same ground pictures the terrain is drawn with: road, paving, grass, gravel or snow.
  ground(x, z, W, y) {
    if (y > W.height(x, z) + 0.35) return 'hard'
    if (W.under && !W.core(x, z)) return W.under(x, z)
    const M = W.meta,
      i = Math.floor((x - M.x0) / 768),
      j = Math.floor((z - M.z0) / 768),
      k = `s${i}_${j}.webp`,
      pic = (this.pics ||= new Map())
    const get = (f, w, h) => {
      let p = pic.get(f)
      if (!p) {
        p = {}
        pic.set(f, p)
        if (pic.size > 4)
          for (const q of pic.keys())
            if (q !== 'misc.webp' && q !== f) {
              pic.delete(q)
              break
            }
        fetch(DATA + f)
          .then((r) => r.blob())
          .then((b) =>
            createImageBitmap(b, {
              resizeWidth: w,
              resizeHeight: h,
              colorSpaceConversion: 'none',
              premultiplyAlpha: 'none'
            })
          )
          .then((b) => {
            const c = document.createElement('canvas')
            c.width = w
            c.height = h
            const g = c.getContext('2d', { willReadFrequently: true })
            g.drawImage(b, 0, 0)
            b.close()
            p.d = g.getImageData(0, 0, w, h).data
            p.w = w
          })
          .catch(() => {})
      }
      return p.d && p
    }
    const s = get(k, 384, 384),
      m = get('misc.webp', 960, 768),
      at = (p, u, v) => {
        const o = ((v | 0) * p.w + (u | 0)) * 4
        return [p.d[o] / 255, p.d[o + 1] / 255, p.d[o + 2] / 255]
      }
    if (!s || !m) return 'hard'
    const [r, g, b] = at(s, (x - M.x0 - i * 768) / 2, (z - M.z0 - j * 768) / 2)
    const [, stone, loose] = at(m, (x - M.x0) / 4, (z - M.z0) / 4)
    if (r > 0.5) return Math.abs(x + 70) < 62 && Math.abs(z - 105) < 52 ? 'stone' : 'road'
    if (g > 0.5) return stone > 0.3 ? 'stone' : 'hard'
    if (b > 0.5) return 'grass'
    return loose > 0.3 ? 'gravel' : 'hard'
  }
  // With no position this is the wall bump, which keeps its short noise envelope.
  step(snow, where) {
    if (!this.awake) return
    if (where && this.idx) {
      const k = (this.under = this.ground(where.x, where.z, where.W, where.y))
      const hard = k === 'road' || k === 'hard' || k === 'stone'
      const surface = stepSurface(k, snow, where.damp)
      const gait = where.speed > 4 ? 'run' : 'walk'
      const bank = this.idx.footsteps?.takes?.[surface]?.[gait]
      const ready = bank?.length && this.buf('footsteps')
      const name = ready ? 'footsteps' : snow ? 'steps_snow' : hard ? 'steps_hard' : 'steps_gravel'
      const takes = ready ? bank : this.idx[name]?.slices
      if (takes?.length && this.buf(name)) {
        let i = Math.floor(Math.random() * takes.length)
        if (i === this.lastStep && takes.length > 1)
          i = (i + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length
        this.lastStep = i
        const [off, dur] = takes[i]
        const level = (0.32 + 0.23 * cl((where.speed - 2) / 4)) * (surface === 'grass' ? 0.78 : 1)
        this.shot(name, level * (0.93 + Math.random() * 0.14), { off, dur, rate: 0.96 + Math.random() * 0.08 })
        return
      }
    }
    const x = this.x,
      s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain()
    s.buffer = this.b
    f.type = 'bandpass'
    f.frequency.value = snow ? 1900 : 520 + Math.random() * 260
    f.Q.value = snow ? 0.6 : 1.1
    const t = x.currentTime
    g.gain.setValueAtTime(snow ? 0.13 : 0.3, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + (snow ? 0.16 : 0.09))
    s.connect(f).connect(g).connect(this.out)
    s.start(t, Math.random() * 3, 0.2)
  }
  bell(v = 0.12, fs = [1310, 1960]) {
    if (!this.awake) return
    const x = this.x,
      t = x.currentTime
    for (const k of [0, 0.22])
      for (const f of fs) {
        const o = x.createOscillator(),
          g = x.createGain()
        o.frequency.value = f
        g.gain.setValueAtTime(v, t + k)
        g.gain.exponentialRampToValueAtTime(0.0005, t + k + 0.9)
        o.connect(g).connect(this.out)
        o.start(t + k)
        o.stop(t + k + 1)
      }
  }
}
