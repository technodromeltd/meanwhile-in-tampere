import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { kaiku, localDialogue } from '../tools/kaiku.js'

test('private Kaiku auditions only serve selected local dialogue, never F5 or the recording', async (t) => {
  assert.equal(kaiku.apply, 'serve')
  const dir = await mkdtemp(path.join(os.tmpdir(), 'kaiku-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const handler = localDialogue(dir)
  const get = async (file, remoteAddress = '127.0.0.1', headers = {}) => {
    const req = {
      method: 'GET',
      socket: { remoteAddress },
      headers: { host: 'localhost:5199', ...headers },
      url: '/photo/tramride/sound/' + file
    }
    let result
    await handler(
      req,
      {
        writeHead(status, h) {
          assert.equal(status, 200)
          assert.equal(h['Cache-Control'], 'private, no-store')
        },
        end(data) {
          result = data.toString()
        }
      },
      () => (result = 'original')
    )
    return result
  }
  assert.equal(await get('F1_hi.ogg'), 'original')
  const id = 'a'.repeat(24)
  const manifest = path.join(dir, 'active.json')
  await mkdir(path.join(dir, 'takes', id), { recursive: true })
  await writeFile(manifest, JSON.stringify({ F1_hi: id, M5_run2: id, station: id, F5_hi: id, F2_hi: '../' }))
  for (const ext of ['ogg', 'mp3']) {
    await writeFile(path.join(dir, 'takes', id, 'take.' + ext), 'private ' + ext)
    assert.equal(await get('F1_hi.' + ext), 'private ' + ext)
    assert.equal(await get('M5_run2.' + ext + '?v=1', '::1'), 'private ' + ext)
  }
  for (const file of ['F5_hi.mp3', 'station.ogg', 'F1_hi.wav', 'F2_hi.ogg', 'F1_bye.mp3', 'F1_hi.ogg/../source.wav'])
    assert.equal(await get(file), 'original')
  assert.equal(await get('F1_hi.ogg', '192.168.1.1'), 'original')
  assert.equal(await get('F1_hi.ogg', '::1', { origin: 'https://other.invalid' }), 'original')
  assert.equal(await get('F1_hi.ogg', '::1', { host: 'other.invalid' }), 'original')
  await writeFile(manifest, '{')
  assert.equal(await get('F1_hi.ogg'), 'original')
})

test('published Kaiku lines have matching codec pairs and leave F5 announcements intact', async () => {
  const variants = JSON.parse(await readFile(new URL('../src/dialogue-variants.json', import.meta.url)))
  for (const folder of ['tramride', 'dialogue']) {
    const base = new URL('../public/photo/' + folder + '/', import.meta.url)
    const entries = JSON.parse(await readFile(new URL('credits.json', base)))
    const files = new Set(entries.filter((e) => e.changes?.includes('Kaiku')).map((e) => e.file))
    assert.ok(files.size)
    for (const file of files) {
      assert.match(file, /^sound\/(F[1-4]|M[1-5])_[a-z]+\d*\.(ogg|mp3)$/)
      const other = file.endsWith('.ogg') ? '.mp3' : '.ogg'
      assert.ok(files.has(file.slice(0, -4) + other), file)
    }
    if (folder === 'tramride')
      for (const name of Object.keys(variants)) assert.ok(files.has('sound/' + name + '.ogg'), name)
  }
})
