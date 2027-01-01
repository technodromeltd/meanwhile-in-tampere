import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { voiceFor } from '../src/speech.js'
import { english, setEnglish } from '../src/words.js'
import { translated } from '../src/language.js'
import lines from '../src/dialogue.json' with { type: 'json' }
import { STOPS } from '../src/tramnet.js'
import { SIGHTS } from '../src/outer/sightlist.js'
import { MORE } from '../src/sights.js'
import meta from '../public/data/meta.json' with { type: 'json' }

test.beforeEach((t) => {
  const before = english
  setEnglish(false)
  t.after(() => setEnglish(before))
})

test('the Finnish HUD translates full sentences and numeric counters, including all sight descriptions', () => {
  assert.equal(translated('Meanwhile in Tampere'), 'Samaan aikaan Tampereella')
  assert.equal(translated('2 of 101 sights found'), '2 / 101 kohdetta löydetty')
  assert.equal(translated('Hämeenkatu'), 'Hämeenkatu')
  for (const [name, , , description] of [...meta.sights, ...SIGHTS, ...MORE])
    assert.notEqual(translated(description), description, name)
})
test('F5 is reserved for announcements, every stop, route and dialogue has both audio formats', () => {
  const speakers = new Set()
  for (const f of [true, false]) for (let i = 0; i < 20; i++) speakers.add(voiceFor({ av: { f, i } }))
  assert.equal(speakers.size, 9)
  assert.ok(!speakers.has('F5'))
  const names = new Set(['l_1w', 'l_1e', 'l_3w', 'l_3e', 'last', 'station'])
  for (const line of Object.values(STOPS))
    for (const stop of line.stops)
      names.add('n_' + stop.toLowerCase().replaceAll('ä', 'a').replaceAll('ö', 'o').replaceAll(' ', ''))
  for (const voice of speakers) for (const key in lines) names.add(voice + '_' + key)
  for (const name of names)
    for (const ext of ['mp3', 'ogg']) {
      const data = readFileSync(new URL('../public/photo/tramride/sound/' + name + '.' + ext, import.meta.url))
      assert.ok(data.length > 3000, name)
      assert.ok(data.toString('ascii', 0, 4).startsWith(ext === 'ogg' ? 'OggS' : 'ID3'), name)
    }
})

test('companions take turns, react to close passes and stop speaking during a tram ride', async (t) => {
  const { streetSpeech } = await import('../src/speech.js')
  const elements = {}
  const element = () => ({ classList: { add() {}, remove() {} }, append() {}, setAttribute() {} })
  globalThis.document = {
    createElement: element,
    querySelector: () => ({
      append(...nodes) {
        for (const node of nodes) elements[node.id] = node
      }
    })
  }
  globalThis.window = { addEventListener() {} }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  const S = { time: 1, mode: 'walk', play: true, p: { x: 0, y: 0, z: 0 }, speed: 0 }
  const a = { av: { i: 0, f: true }, x: 1, y: 0, z: 0 },
    b = { av: { i: 0, f: false }, x: 2, y: 0, z: 0, lead: a }
  a.pals = [b]
  const emitted = []
  const sound = {
    idx: {},
    x: {},
    shots: [],
    buf() {},
    shot(name, volume, options) {
      assert.equal(options.speaker, name.startsWith('F') ? a : b)
      assert.equal(options.follow()[1], 1.55)
      emitted.push(name)
      const shot = {
        s: {
          stop() {
            sound.shots.length = 0
          },
          buffer: { duration: 2 }
        }
      }
      this.shots.push(shot)
      return shot
    }
  }
  const speech = streetSpeech(S, sound, { on: false }, { live: [a, b] })
  const tick = () => {
    speech.update(false)
    S.time += 0.4
    speech.update(false)
  }
  tick()
  assert.match(emitted[0], /^F1_/)
  S.time += 3
  tick()
  assert.equal(emitted.length, 1)
  sound.shots.length = 0
  tick()
  assert.equal(emitted.length, 2)
  assert.match(emitted[1], /^M1_/)
  S.mode = 'tram'
  tick()
  assert.equal(elements.speech, undefined)
  assert.equal(sound.shots.length, 0)
  for (const [mode, key] of [
    ['drive', 'car'],
    ['walk', 'run'],
    ['fly', 'drone']
  ]) {
    S.time += 20
    S.mode = mode
    S.speed = 5
    S.v = 10
    sound.shots.length = 0
    tick()
    assert.match(emitted.at(-1), new RegExp('^F1_' + key + '[0-9]*$'))
    const size = Object.keys(lines).filter((k) => k.startsWith(key)).length
    const cycle = [emitted.at(-1)]
    for (let i = 0; i < size; i++) {
      S.time += 20
      sound.shots.length = 0
      tick()
      assert.notEqual(emitted.at(-1), cycle.at(-1))
      cycle.push(emitted.at(-1))
    }
    assert.equal(new Set(cycle.slice(0, -1)).size, size)
  }
  S.mode = 'walk'
  S.speed = 0
  sound.shots.length = 0
  speech.vendor(a)
  tick()
  speech.vendor(b)
  tick()
  assert.equal(sound.shots.length, 2)
  S.mode = 'tram'
  tick()
  assert.equal(sound.shots.length, 0)
})

test('woodland credits reach the game and all change descriptions have Finnish text', () => {
  const credits = JSON.parse(readFileSync(new URL('../public/credits.json', import.meta.url)))
  assert.ok(credits.folders.includes('woods'))
  for (const section of credits.sections) {
    for (const item of [section, ...section.groups, ...section.groups.flatMap((group) => group.works)]) {
      for (const label of [item.changed, item.note]) if (label) assert.notEqual(translated(label), label)
    }
  }
})
