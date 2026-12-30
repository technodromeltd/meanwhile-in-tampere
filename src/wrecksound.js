import { QUAL } from './quality.js'
import { U } from './shared.js'
// Sounds of a crash, all recordings (photo/crash, see credits.json there). They use the loader, the loops and the limiter of
// audio.js. A file holds several takes; the same one is never played twice in a row and its pitch changes a little each time.
const DIR = import.meta.env.BASE_URL + 'photo/crash/',
  LOW = QUAL.low,
  VOICES = LOW ? 7 : 12,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  R = Math.random
const EARLY = ['crash_bump', 'crash_mid', 'crash_bin'],
  ALL = [
    'crash_hard',
    'crash_glass',
    'crash_plastic',
    'crash_scrape',
    'crash_sign',
    'crash_bike',
    'crash_chair',
    'crash_kerb',
    'crash_skid_dry',
    'crash_skid_wet',
    'crash_skid_snow',
    'crash_splash',
    'crash_horn'
  ]
export class Crackle {
  constructor(wk) {
    this.wk = wk
    this.n = 0
    this.last = {}
    this.next = {}
    this.sc = 0
    this.sp = [0, 0, 0]
    this.sr = 1
    this.sk = 0
    this.sv = 0
    this.on = false
    this.drove = false
    this.wait = []
    this.t = 0
  }
  zero() {
    this.next = {}
    for (const w of this.wait) w.t = 0
  }
  // the list of files joins the one audio.js reads
  join(s) {
    this.on = true
    fetch(DIR + 'index.json')
      .then((r) => {
        if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(r.status)
        return r.json()
      })
      .then((j) => {
        for (const k in j.audio)
          s.idx[k] = { ...j.audio[k], ogg: '../crash/' + j.audio[k].ogg, mp3: '../crash/' + j.audio[k].mp3 }
        this.ok = true
      })
      .catch((e) => s.errors?.push('crash: ' + e.message))
  }
  update(dt) {
    const s = this.wk.sound
    if (!s?.x || !s.idx) return
    if (!this.on) this.join(s)
    if (!this.ok) return
    this.t -= dt
    if (this.wk.S.mode === 'drive') this.drove = true
    if (this.t < 0) {
      this.t = 5
      for (const k of EARLY) s.buf(k)
      if (this.drove) for (const k of ALL) s.buf(k)
    } // ready before they are needed
    for (let i = this.wait.length - 1; i >= 0; i--) {
      const w = this.wait[i]
      if (this.wk.T >= w.t) {
        this.wait.splice(i, 1)
        const m = w.d.m
        this.play('crash_horn', 0.5, { x: m[12], y: m[13] + 0.8, z: m[14] }, { ref: 14 })
      }
    }
    this.sc *= Math.exp(-dt * 9)
    if (this.sc > 0.004 || s.lp.scrape)
      s.loop('scrape', 'crash_scrape', this.sc > 0.004 ? this.sc : 0, {
        pos: this.sp,
        ref: 7,
        rate: this.sr,
        fade: 0.04
      })
    const u = U.uSnow.value > 0.5 ? 'snow' : U.uWet.value > 0.5 ? 'wet' : 'dry',
      c = this.wk.S.car
    for (const k of ['dry', 'wet', 'snow']) {
      const v = k === u && !this.wk.S.rest ? this.sk : 0
      if (v > 0.004 || s.lp['skid_' + k])
        s.loop('skid_' + k, 'crash_skid_' + k, v, {
          pos: ((this.cp ||= [0, 0, 0]), (this.cp[0] = c.x), (this.cp[1] = c.y + 0.3), (this.cp[2] = c.z), this.cp),
          ref: 8,
          rate: clamp(0.82 + this.sv * 0.012, 0.82, 1.18),
          fade: 0.06
        })
    }
  }
  // one take of a file; o: ref = metres to full loudness, cut = dull it, rate, take
  play(name, v, p, o = {}) {
    const s = this.wk.sound,
      b = this.ok && s.x?.state === 'running' && s.buf(name)
    if (!b) {
      if (this.ok === undefined && s?.x && name !== 'crash_horn') s.step(0)
      return null
    }
    if (this.n >= VOICES && v < 0.5) return null
    const S = s.idx[name].slices,
      x = s.x
    let i = o.take ?? (R() * S.length) | 0
    if (i === this.last[name] && S.length > 1) i = (i + 1 + ((R() * (S.length - 1)) | 0)) % S.length
    this.last[name] = i
    const n = x.createBufferSource(),
      g = x.createGain(),
      q = s.pan([p.x, p.y, p.z], o.ref || 9, 1)
    n.buffer = b
    n.playbackRate.value = (o.rate || 1) * (0.93 + R() * 0.14)
    g.gain.value = clamp(v, 0, 1.6)
    let m = n
    if (o.cut) {
      const f = x.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = o.cut
      m = m.connect(f)
    }
    m.connect(g).connect(q).connect(s.rec)
    this.n++
    n.onended = () => {
      this.n--
      g.disconnect()
      q.disconnect()
    }
    n.start(x.currentTime + (o.at || 0), S[i][0], S[i][1])
    return n
  }
  may(k, gap, v = 0) {
    const T = this.wk.T,
      n = (this.next[k] ||= { t: 0, v: 0 })
    if (T < n.t && v < n.v * 1.6) return false
    n.t = T + gap
    n.v = v
    return true
  }
  crash(e, kmh) {
    if (e.what === 'person') {
      if (this.may('p', 0.3, kmh)) this.play('crash_bump', clamp(0.18 + kmh / 90, 0, 0.7), e, { cut: 900 })
      return
    }
    if (e.what === 'light') return
    if (!this.may('c', 0.16, kmh)) return
    const k = clamp(kmh / 60, 0, 1.4),
      dull = e.mat === 'soft' || e.mat === 'wood' ? 2600 : 0
    if (kmh < 13) this.play('crash_bump', 0.22 + k * 1.4, e, { cut: dull })
    else if (kmh < 36) {
      this.play('crash_mid', 0.3 + k * 0.95, e, { cut: dull && 5000 })
      this.play('crash_bump', 0.3 + k * 0.6, e, { rate: 0.85 })
    } else {
      this.play('crash_hard', 0.45 + k * 0.7, e, { rate: 1.06 - k * 0.1, ref: 13 })
      this.play('crash_bump', 0.8, e, { rate: 0.7, ref: 13 })
      this.play('crash_mid', 0.35, e, { at: 0.07 })
    }
    if (kmh > 15) this.play('crash_plastic', 0.2 + k * 0.45, e, { at: 0.02 + R() * 0.05 })
    if (kmh > 27) this.glass(e, 0.2 + k * 0.6)
    const b = e.b
    if (b && b !== this.wk.S.car && !b.hide && b.e && kmh > 9 && this.wk.T > this.wk.horn) {
      this.wk.horn = this.wk.T + 7
      const d = this.wk.rec(b)
      if (d) this.wait.push({ t: this.wk.T + 0.6 + R() * 1.1, d })
    } // somebody is not pleased
  }
  glass(p, v) {
    if (this.may('g', 0.35, v)) this.play('crash_glass', v, p, { at: 0.04 + R() * 0.08 })
  }
  kerb(e) {
    if (this.may('k', 0.14, e.v))
      this.play('crash_kerb', clamp(0.12 + e.v * 0.16, 0, 1.1), e, { rate: 1.05 - clamp(e.v * 0.03, 0, 0.2) })
  }
  scrape(e) {
    const v =
      clamp(e.slide * 0.055, 0, 0.6) * (e.mat === 'soft' || e.mat === 'wood' ? 0.35 : 1) * (e.what === 'person' ? 0 : 1)
    if (v > this.sc) this.sc = v
    this.sp[0] = e.x
    this.sp[1] = e.y
    this.sp[2] = e.z
    this.sr = clamp(0.78 + e.slide * 0.028, 0.78, 1.35)
  }
  splash(e, k) {
    if (this.may('s', 0.5, k)) this.play('crash_splash', clamp(0.2 + k * 0.75, 0, 1.2), e, { rate: 1.12 - k * 0.2 })
  }
  skid(k, sp) {
    this.sk = k * clamp((sp - 1) / 9, 0, 1) * 0.55
    this.sv = sp
  }
  clatter(kind, v, x, y, z) {
    const n = 'crash_' + kind
    if (this.may(kind, 0.09, v))
      this.play(n, clamp(0.07 + v * 0.085, 0, 0.95), { x, y, z }, { ref: 7, rate: v < 2 ? 1.08 : 1 })
  }
}
