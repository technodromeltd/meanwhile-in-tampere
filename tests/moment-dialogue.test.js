import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { recordings } from '../tools/moment-voices.js'
import { Dialogue } from '../src/moments/dialogue.js'
import { clip } from '../src/moments/phrases.js'
import { GREETINGS, STORY, CAST } from '../src/moments/sauna/lines.js'
import { pick, SAYS } from '../src/moments/bus/cast.js'
import { L, line } from '../src/moments/kyykka/lines.js'

test('Finnish and English captions select the same voice files, with F5 reserved for announcements', () => {
  const read = (lang) =>
    JSON.parse(
      execFileSync(process.execPath, [
        '--input-type=module',
        '-e',
        `globalThis.localStorage={getItem:()=>'${lang}'};const {recordings}=await import('./tools/moment-voices.js');console.log(JSON.stringify(recordings))`
      ])
    )
  assert.deepEqual(read('en'), read('fi'))
  assert.ok(GREETINGS.length >= 5 && STORY.length >= 6)
  assert.equal(new Set(Object.values(CAST)).size, 7)
  const base = new URL('../public/photo/dialogue/', import.meta.url)
  const credits = new Set(JSON.parse(readFileSync(new URL('credits.json', base))).map((e) => e.file))
  for (const { name, fi } of recordings) {
    assert.ok(fi)
    assert.match(name, /^[MF][1-5]_(bus|sauna|trout|penalty|kyykka)\d+$/)
    if (name.startsWith('F5')) assert.match(name, /^F5_(bus|penalty)/)
    for (const ext of ['ogg', 'mp3']) {
      const file = 'sound/' + name + '.' + ext
      assert.ok(credits.has(file), file)
      const data = readFileSync(new URL(file, base))
      assert.ok(data.length > 2500, file)
      assert.ok(data.toString('ascii', 0, 4).startsWith(ext === 'ogg' ? 'OggS' : 'ID3'), file)
    }
  }
})

test('interleaving greetings and farewells still rotates through every option', () => {
  for (const [bank, get] of [
    [SAYS, pick],
    [L, line]
  ]) {
    for (const [key, lines] of Object.entries(bank)) {
      const seen = new Set()
      for (let i = 0; i < lines.length; i++) {
        seen.add(get(key))
        for (const other in bank) if (other !== key) get(other)
      }
      assert.equal(seen.size, lines.length, key)
    }
  }
})

test('speakers overlap, queue their own lines and discard late decodes on exit', async (t) => {
  const starts = [],
    stops = [],
    requests = [],
    outputs = []
  const node = {
    connect(target) {
      outputs.push(target)
      return target
    },
    disconnect() {}
  }
  const x = {
    currentTime: 2,
    createGain: () => ({ ...node, gain: { setTargetAtTime() {} } }),
    createBufferSource: () => ({
      ...node,
      playbackRate: {},
      start() {
        starts.push(this.buffer)
      },
      stop() {
        stops.push(this.buffer)
      }
    }),
    decodeAudioData: async (data) => data
  }
  const sound = { x, awake: true, limiter: {}, out: {} }
  const speech = new Dialogue(sound, 'sauna')
  const [[who, text]] = GREETINGS[0],
    voice = CAST[who]
  const { name } = clip('sauna', voice, text)
  let resolve
  const pending = new Promise((done) => {
    resolve = done
  })
  globalThis.Audio = class {
    canPlayType() {
      return 'probably'
    }
  }
  globalThis.fetch = async (url) => {
    requests.push(url)
    if (requests.length === 1) return { ok: true, arrayBuffer: () => pending }
    if (url.endsWith('.ogg')) return { ok: false }
    return { ok: true, arrayBuffer: async () => ({ duration: 3 }) }
  }
  t.after(() => {
    delete globalThis.Audio
    delete globalThis.fetch
  })
  speech.open()
  sound.off = true
  await speech.say(voice, text)
  assert.equal(requests.length, 0)
  speech.close()
  speech.open()
  sound.off = false
  const stale = speech.say(voice, text, { speaker: 'late' })
  await Promise.resolve()
  const room = {}
  await speech.say(voice, text, { output: room })
  assert.ok(outputs.includes(room))
  assert.equal(speech.remaining, 3)
  assert.ok(requests.at(-1).endsWith(name + '.mp3'))
  speech.close()
  resolve({ duration: 5 })
  await stale
  await speech.say(voice, text)
  assert.deepEqual(starts, [{ duration: 3 }])
  assert.deepEqual(starts, stops)
  assert.equal(speech.remaining, 0)
  speech.open()
  await speech.say(voice, text)
  assert.ok(outputs.includes(sound.limiter))
  assert.ok(!outputs.includes(sound.out))
  const first = speech.speakers.get(voice).source
  await speech.say(voice, text, { speaker: 'other' })
  assert.equal(speech.speakers.size, 2)
  assert.ok(speech.isSpeaking(voice))
  assert.ok(speech.isSpeaking('other'))
  assert.equal(stops.length, 1)
  await speech.say(voice, text)
  assert.equal(starts.length, 3)
  first.onended()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(starts.length, 4)
  assert.equal(speech.speakers.size, 2)
  speech.close()
  assert.equal(stops.length, 3)
  assert.ok(!speech.isSpeaking(voice))
  assert.ok(!speech.isSpeaking('other'))
})
