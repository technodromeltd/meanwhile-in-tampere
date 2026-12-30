import catalogue from './radio.json' with { type: 'json' }

// Both volumes play in order on KJR. The genre stations lead with the newest
// additions and share no full-length tracks with one another.
const songs = catalogue.tracks
const rotation = (id) => songs.filter((track) => track.station === id).reverse()
export const stations = [
  { id: 'kjr', fm: '88.4', label: 'KJR', name: catalogue.name, color: '#ffcd80', tracks: songs },
  { id: 'manse', fm: '94.2', label: 'Manse', name: 'Manse FM', color: '#89e6d3', tracks: rotation('manse') },
  { id: 'syke', fm: '98.6', label: 'Syke', name: 'Syke FM', color: '#ffa7db', tracks: rotation('syke') },
  { id: 'lava', fm: '101.6', label: 'Lava', name: 'Radio Lava', color: '#ff9885', tracks: rotation('lava') },
  { id: 'aamu', fm: '104.4', label: 'Aamu', name: 'Radio Aamu', color: '#a3d8ff', tracks: rotation('aamu') },
  { id: 'kaiku', fm: '106.8', label: 'Kaiku', name: 'Kaiku', color: '#c4b8ff', tracks: [catalogue.loop] }
]

const base = (import.meta.env?.BASE_URL || './') + 'radio/'
export const hasRadio = (S) => S.mode === 'drive' || S.mode === 'helm'
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)))

// Each station advances in real time, even while the driver is elsewhere.
// No media or timers are needed to keep the other stations in sync.
export function programmeAt(station, seconds, first = 0) {
  const { tracks } = station
  const length = tracks.reduce((total, t) => total + t.duration_seconds, 0)
  let offset = seconds % length
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[(first + i) % tracks.length]
    if (offset < track.duration_seconds) return { track, offset }
    offset -= track.duration_seconds
  }
  return { track: tracks[first], offset: 0 }
}

export class Radio {
  constructor(sound, changed, makeAudio = () => new Audio(), now = () => performance.now() / 1000) {
    this.sound = sound
    this.changed = changed
    this.makeAudio = makeAudio
    this.now = now
    this.cues = []
    this.active = this.on = false
    this.state = 'off'
    this.index = 0
    this.volume = 45
    try {
      const saved = JSON.parse(localStorage.getItem('tre-radio'))
      this.index = Math.max(
        0,
        stations.findIndex((s) => s.id === saved?.station)
      )
      if (Number.isFinite(saved?.volume)) this.volume = clamp(saved.volume)
    } catch {}
  }
  get station() {
    return stations[this.index]
  }
  get playing() {
    return this.state === 'playing'
  }
  get failed() {
    return this.state === 'blocked' || this.state === 'unavailable'
  }
  programme(index) {
    const cue = this.cues[index]
    return programmeAt(stations[index], cue ? this.now() - cue.start : 0, cue?.first)
  }
  save() {
    try {
      localStorage.setItem('tre-radio', JSON.stringify({ station: this.station.id, volume: this.volume }))
    } catch {}
  }
  status(state) {
    this.state = state
    this.changed()
  }
  setActive(active) {
    if (this.active === active) return
    this.active = active
    if (!active) {
      this.release()
      this.status(this.on ? 'paused' : 'off')
    } else if (this.on) this.connect()
  }
  tune(index) {
    if (!this.active || !stations[index]) return
    if (this.on && this.index === index && !this.failed) return this.changed()
    if (!this.cues.length) this.cues = stations.map(() => ({ start: this.now(), first: 0 }))
    this.index = index
    this.on = true
    this.save()
    if (this.volume && this.sound.x?.state === 'running') this.sound.thump((0.09 * this.volume) / 100, 4400, 0.095)
    this.connect()
  }
  next(direction) {
    const count = stations.length
    this.tune(this.on ? (this.index + direction + count) % count : direction > 0 ? 0 : count - 1)
  }
  nextSong() {
    if (!this.audio) return
    // Anchor to the actual media ending, including any buffering delay.
    const { tracks } = this.station
    const first = (tracks.indexOf(this.track) + 1) % tracks.length
    this.cues[this.index] = { start: this.now(), first }
    this.connect()
  }
  off() {
    this.on = false
    this.release()
    this.status('off')
  }
  adjust(delta) {
    this.volume = clamp(this.volume + delta)
    this.save()
    this.applyVolume()
    this.changed()
  }
  applyVolume() {
    if (this.gain) this.sound.set(this.gain.gain, this.volume / 100, 0.04)
    else if (this.audio) {
      this.audio.muted = this.volume === 0
      this.audio.volume = this.volume / 100
    }
  }
  release() {
    clearTimeout(this.timer)
    const audio = this.audio
    if (!audio) return
    this.audio = null
    this.request?.abort()
    this.request = null
    this.source?.disconnect()
    this.gain?.disconnect()
    this.source = this.gain = null
    audio.onplaying = audio.onwaiting = audio.onerror = audio.onended = audio.onpause = audio.onloadedmetadata = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    if (this.objectURL) URL.revokeObjectURL(this.objectURL)
    this.objectURL = null
  }
  async connect(fallback = false) {
    this.release()
    const { track, offset } = this.programme(this.index)
    this.track = track
    const audio = (this.audio = this.makeAudio())
    const ogg = !fallback && audio.canPlayType('audio/ogg; codecs="vorbis"')
    const fail = (err) => {
      // A late play() rejection from a previous station cannot stop a new one.
      if (this.audio !== audio) return
      if (ogg && (audio.error || err?.name === 'NotSupportedError')) return this.connect(true)
      this.release()
      this.status(err?.name === 'NotAllowedError' ? 'blocked' : 'unavailable')
    }
    const waiting = (state) => {
      clearTimeout(this.timer)
      this.timer = setTimeout(fail, 15000)
      this.status(state)
    }
    audio.onplaying = () => {
      if (this.gain && this.sound.x.state === 'suspended') return fail({ name: 'NotAllowedError' })
      clearTimeout(this.timer)
      if (this.gain) this.applyVolume()
      this.status('playing')
    }
    audio.onwaiting = () => {
      if (this.playing) waiting('buffering')
    }
    audio.onerror = fail
    audio.onpause = () => {
      if (!audio.ended) fail()
    }
    audio.onended = () => this.nextSong()
    audio.loop = this.station.tracks.length === 1
    waiting('tuning')
    try {
      const { x, out } = this.sound
      if (x?.createMediaElementSource && out) {
        this.gain = x.createGain()
        this.gain.gain.value = 0
        this.source = x.createMediaElementSource(audio)
        this.source.connect(this.gain).connect(out)
        if (x.state === 'suspended') x.resume().catch(fail)
      } else this.applyVolume()
      const url = base + track.id + (ogg ? '.ogg' : '.mp3')
      if (offset > 0.05) {
        // A first response from Pages can be unseekable. When joining mid-song,
        // give the player a seekable blob and account for time spent loading it.
        const request = (this.request = new AbortController())
        const response = await fetch(url, { signal: request.signal })
        if (!response.ok) return fail({ name: 'NotSupportedError' })
        const file = await response.blob()
        if (this.audio !== audio) return
        const current = this.programme(this.index)
        if (current.track !== track) return this.connect()
        audio.onloadedmetadata = () => {
          audio.currentTime = current.offset
        }
        this.objectURL = URL.createObjectURL(file)
        audio.src = this.objectURL
      } else audio.src = url
      audio.play().catch(fail)
    } catch (error) {
      fail(error)
    }
  }
}
