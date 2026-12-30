import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { hasRadio, Radio, stations, programmeAt } from '../src/radio.js'

function setup(t, sound = {}, vorbis = true) {
  let now = 0
  const sources = []
  const radio = new Radio(
    sound,
    () => {},
    () => {
      const source = {
        canPlayType() {
          return vorbis ? 'probably' : ''
        },
        play() {
          return new Promise((resolve, reject) => {
            this.reject = reject
          })
        },
        pause() {
          this.paused = true
        },
        removeAttribute(name) {
          delete this[name]
        },
        load() {
          this.released = this.paused && !this.src
        }
      }
      sources.push(source)
      return source
    },
    () => now
  )
  t.after(() => radio.off())
  return {
    radio,
    sources,
    advance(seconds) {
      now += seconds
    }
  }
}

test('radio belongs to road drivers and helms, including ferries, but stays off for passengers', () => {
  for (const mode of ['drive', 'helm']) assert.ok(hasRadio({ mode }))
  for (const mode of ['walk', 'cycle', 'fly', 'train', 'tram', 'boat', 'park']) {
    assert.equal(hasRadio({ mode, cab: true }), false)
  }
})

test('fictional stations have local audio in both formats and distinct opening songs', () => {
  const opening = new Set()
  for (const { fm, tracks } of stations) {
    assert.ok(tracks.length && Number(fm) > 0)
    opening.add(tracks[0].id)
    for (const { id, title, duration_seconds } of tracks) {
      assert.match(id, /^[a-z0-9-]+$/)
      assert.ok(title && duration_seconds > 0)
      for (const codec of ['mp3', 'ogg']) {
        const file = new URL('../public/radio/' + id + '.' + codec, import.meta.url)
        assert.ok(statSync(file).size > 0)
      }
    }
  }
  assert.equal(opening.size, stations.length)
})

test('the main station follows both volumes in order, then loops', () => {
  const kjr = stations[0]
  assert.equal(kjr.name, 'Kahden järven radio')
  assert.deepEqual(
    kjr.tracks.slice(0, 5).map((t) => t.title),
    ['Yks pysäkki vielä', 'Puolitiehen', 'Markalla mustaa', 'Pyynikin kaiku', 'Hervannan valot']
  )
  assert.deepEqual(
    kjr.tracks.slice(5, 20).map((t) => t.id),
    [
      'saunavuoro',
      'kengat-kadessa',
      'punainen-lanka',
      'oikoreitti',
      'viimeinen-kierros',
      'poyta-kahdelle',
      'tyontamalla-kayntiin',
      'kolikko-kerrallaan',
      'levyn-kaantopuoli',
      'sorsapuiston-sunnuntai',
      'rantatunneli',
      'maa-ja-saa',
      'kerro-se-koiralle',
      'vaara-mokki',
      'ensimmainen-aura'
    ]
  )
  assert.equal(programmeAt(kjr, 926.65).track.title, 'Saunavuoro')
  assert.equal(programmeAt(kjr, 212.12).track, kjr.tracks[1])
  const duration = kjr.tracks.reduce((d, t) => d + t.duration_seconds, 0)
  assert.equal(programmeAt(kjr, duration - 0.1).track, kjr.tracks.at(-1))
  assert.equal(programmeAt(kjr, duration).track, kjr.tracks[0])
  assert.ok(Math.abs(programmeAt(kjr, duration * 8 + 5).offset - 5) < 0.001)
})

test('each full song has one genre station and valid preview cues', () => {
  const [mix, ...others] = stations
  const groups = others.filter((s) => s.id !== 'kaiku')
  assert.equal(groups.length, 4)
  for (const station of groups) {
    assert.ok(station.tracks.length >= 5)
    for (const t of station.tracks) assert.equal(t.station, station.id)
  }
  const ids = groups.flatMap((s) => s.tracks.map((t) => t.id))
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(ids.sort(), mix.tracks.map((t) => t.id).sort())
  for (const t of mix.tracks.slice(5, 20))
    assert.ok(t.preview_start_seconds >= 0 && t.preview_start_seconds < t.duration_seconds)
})

test('no requests before opt-in, disconnect while away, resume only if powered on', (t) => {
  const { radio, sources } = setup(t)
  radio.tune(0)
  radio.setActive(true)
  assert.equal(sources.length, 0)
  radio.next(1)
  assert.equal(sources[0].src, './radio/yks-pysakki-viela.ogg')
  assert.equal(radio.state, 'tuning')
  sources[0].onplaying()
  radio.setActive(true)
  assert.equal(sources.length, 1)
  assert.equal(radio.state, 'playing')
  radio.setActive(false)
  assert.ok(sources[0].released)
  assert.equal(radio.state, 'paused')
  radio.setActive(true)
  assert.equal(sources[1].src, './radio/yks-pysakki-viela.ogg')
  radio.off()
  assert.ok(sources[1].released)
  radio.setActive(false)
  radio.setActive(true)
  assert.equal(sources.length, 2)
  assert.equal(radio.state, 'off')
})

test('a silent station keeps time across tuning, walking, and power changes', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, blob: async () => new Blob(['track']) }))
  const { radio, sources, advance } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  advance(17)
  radio.next(1)
  assert.ok(sources[0].released)
  await new Promise(setImmediate)
  assert.match(sources[1].src, /^blob:/)
  sources[1].duration = radio.track.duration_seconds
  sources[1].onloadedmetadata()
  assert.equal(sources[1].currentTime, 17)
  advance(200)
  radio.setActive(false)
  advance(5)
  radio.setActive(true)
  radio.tune(0)
  await new Promise(setImmediate)
  assert.equal(radio.track.title, 'Puolitiehen')
  radio.audio.duration = 178.44
  radio.audio.onloadedmetadata()
  assert.ok(Math.abs(radio.audio.currentTime - 9.88) < 0.001)
  radio.off()
  advance(300)
  radio.tune(0)
  assert.equal(radio.track.title, 'Markalla mustaa')
  await new Promise(setImmediate)
})

test('late downloads cannot play over a new station and the clock includes download time', async (t) => {
  const pending = []
  t.mock.method(
    globalThis,
    'fetch',
    (url, { signal }) =>
      new Promise((resolve) => {
        pending.push({ signal, finish: () => resolve({ ok: true, blob: async () => new Blob([url]) }) })
      })
  )
  const { radio, sources, advance } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  advance(10)
  radio.tune(1)
  radio.tune(2)
  assert.ok(pending[0].signal.aborted)
  advance(3)
  pending[1].finish()
  pending[0].finish()
  await new Promise(setImmediate)
  assert.equal(sources[1].src, undefined)
  assert.equal(radio.audio, sources[2])
  sources[2].onloadedmetadata()
  assert.equal(sources[2].currentTime, 13)
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  const url = sources[2].src
  radio.off()
  assert.equal(revoke.mock.calls[0].arguments[0], url)
})

test('automatic transitions and manual next song affect only the playing station', (t) => {
  const { radio, sources, advance } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  sources[0].onplaying()
  advance(5)
  radio.nextSong()
  assert.ok(sources[0].released)
  assert.equal(radio.track.title, 'Puolitiehen')
  assert.equal(radio.programme(1).offset, 5)
  sources[1].ended = true
  sources[1].onpause()
  sources[1].onended()
  assert.ok(sources[1].released)
  assert.equal(radio.track.title, 'Markalla mustaa')
  assert.equal(radio.programme(0).offset, 0)
  for (let i = 2; i < stations[0].tracks.length; i++) radio.nextSong()
  assert.equal(radio.track, stations[0].tracks[0])
  radio.off()
  radio.nextSong()
  assert.equal(radio.audio, null)
})

test('Kaiku loops the dedicated instrumental edit and falls back to native volume', (t) => {
  const { radio, sources } = setup(t, {}, false)
  radio.setActive(true)
  radio.next(-1)
  assert.equal(sources[0].src, './radio/pyynikin-kaiku-loop.mp3')
  assert.equal(sources[0].loop, true)
  assert.equal(radio.track.end_sample_exclusive, 2552728)
  radio.adjust(-45)
  assert.ok(sources[0].muted)
  radio.adjust(50)
  assert.equal(sources[0].muted, false)
  assert.equal(sources[0].volume, 0.5)
  radio.next(1)
  assert.equal(sources[1].loop, false)
  assert.equal(sources[1].volume, 0.5)
})

test('a failed Vorbis decode tries the same song in MP3 once', (t) => {
  const { radio, sources } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  sources[0].error = { code: 3 }
  sources[0].onerror()
  assert.ok(sources[0].released)
  assert.equal(sources[1].src, './radio/yks-pysakki-viela.mp3')
  sources[1].error = { code: 3 }
  sources[1].onerror()
  assert.equal(radio.state, 'unavailable')
  assert.equal(sources.length, 2)
})

test('rapid tuning wraps and an old play rejection cannot interrupt the current station', async (t) => {
  const { radio, sources } = setup(t)
  radio.setActive(true)
  radio.next(1)
  radio.next(-1)
  radio.next(1)
  assert.ok(sources[0].released && sources[1].released)
  assert.equal(sources[2].src, './radio/yks-pysakki-viela.ogg')
  sources[2].onplaying()
  sources[0].reject(new Error('Aborted'))
  sources[1].reject(new Error('Aborted'))
  await Promise.resolve()
  assert.equal(radio.state, 'playing')
  assert.equal(radio.audio, sources[2])
  radio.tune(0)
  assert.equal(sources.length, 3)
})

test('a reload recalls the preset and volume without opening a connection', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const saved = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) }
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  const { radio } = setup(t)
  radio.setActive(true)
  radio.tune(1)
  radio.adjust(10)
  const fresh = setup(t)
  fresh.radio.setActive(true)
  assert.equal(fresh.radio.station, stations[1])
  assert.equal(fresh.radio.volume, 55)
  assert.equal(fresh.sources.length, 0)
  saved.set('tre-radio', '{broken')
  assert.equal(setup(t).radio.state, 'off')
})

test('autoplay rejection and unexpected pauses release the connection and allow a fresh retry', async (t) => {
  const { radio, sources } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  sources[0].reject({ name: 'NotAllowedError' })
  await Promise.resolve()
  assert.equal(radio.state, 'blocked')
  assert.ok(sources[0].released)
  radio.tune(0)
  sources[1].onplaying()
  sources[1].onwaiting()
  assert.equal(radio.state, 'buffering')
  sources[1].onplaying()
  assert.equal(radio.state, 'playing')
  sources[1].onpause()
  assert.equal(radio.state, 'unavailable')
  assert.ok(sources[1].released)
  radio.tune(0)
  sources[2].onerror()
  assert.equal(radio.state, 'unavailable')
  assert.ok(sources[2].released)
})

test('tuning drops a stalled connection and cancels the timer on playback', (t) => {
  const timers = new Set()
  t.mock.method(globalThis, 'setTimeout', (fn) => {
    timers.add(fn)
    return fn
  })
  t.mock.method(globalThis, 'clearTimeout', (fn) => timers.delete(fn))
  const { radio, sources } = setup(t)
  radio.setActive(true)
  radio.tune(0)
  sources[0].onplaying()
  assert.equal(timers.size, 0)
  sources[0].onwaiting()
  assert.equal(timers.size, 1)
  const [expire] = timers
  expire()
  assert.equal(radio.state, 'unavailable')
  assert.ok(sources[0].released)
  assert.equal(timers.size, 0)
})

test('radio volume is bounded, follows retuning and never changes the engine mix', (t) => {
  const out = { gain: { value: 0.7 } }
  const node = () => ({
    gain: {},
    connect(target) {
      this.target = target
      return target
    },
    disconnect() {
      this.target = null
    }
  })
  const { radio, sources } = setup(t, {
    out,
    x: { createGain: node, createMediaElementSource: node },
    set(param, value) {
      param.value = value
    }
  })
  radio.setActive(true)
  radio.tune(0)
  const { source, gain } = radio
  assert.equal(source.target, gain)
  assert.equal(gain.target, out)
  sources[0].onplaying()
  radio.adjust(120)
  assert.equal(gain.gain.value, 1)
  radio.adjust(-120)
  assert.equal(gain.gain.value, 0)
  radio.adjust(35)
  radio.next(1)
  assert.equal(source.target, null)
  assert.equal(gain.target, null)
  sources[1].onplaying()
  assert.equal(radio.gain.gain.value, 0.35)
  assert.equal(out.gain.value, 0.7)
})
