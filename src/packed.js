// The large files of the world are packed in the finished build (vite.config.js), because many web hosts send .bin and .glb files as
// they are. While developing the originals are used. The ending .pack keeps hosts from unpacking them on their own.
// PACKED: gzip. TABLES: first put into columns (squeeze.js, tools/squeeze.js), which halves what gzip leaves.
export const PACKED = [
  'data/intro.bin',
  'data/bushes.bin',
  'photo/yards.json',
  'photo/streets/marks.bin',
  'photo/trams/net.json',
  'photo/g4/lines.json'
]
// models: their numbers are coded already (meshopt), in a way that is made for gzip on top. The small copies for `q=low` too.
export const isModel = (f) => /(^|\/)photo\/.*\.glb$/.test(f)
export const TABLES = [
  'data/world.bin',
  'data/walls.bin',
  'data/water_v.bin',
  'data/water_i.bin',
  'data/terrain.bin',
  'data/trees.bin',
  'data/far.bin',
  'data/meta.json',
  'photo/models/people/anim.bin'
]
// in several files, because free web hosts take none above 25 MB; one in the build
export const PARTS = { 'data/world.bin': ['data/world.0.bin', 'data/world.1.bin'] }
// how much of the world has come: the first part of the way on the loading screen (main.js). The models that follow do not count.
export const coming = { bytes: 0, on: null }
const count = (r) =>
  r.body.pipeThrough(
    new TransformStream({
      transform(chunk, out) {
        coming.bytes += chunk.byteLength
        coming.on?.(Math.min(1, coming.bytes / (import.meta.env.PROD ? 10e6 : 75e6)))
        out.enqueue(chunk)
      }
    })
  )
const answer = (body, url) =>
  new Response(body, {
    headers: { 'content-type': /json$/.test(url) ? 'application/json' : 'application/octet-stream' }
  })
// a worker of its own for each table; it ends with its answer, so its memory is free again. Without workers: here.
const table = (blob) =>
  new Promise((res, rej) => {
    const w = new Worker(new URL('./squeeze.work.js', import.meta.url), { type: 'module' })
    w.onmessage = (e) => {
      w.terminate()
      e.data.err ? rej(new Error(e.data.err)) : res(e.data.r)
    }
    w.onerror = (e) => {
      w.terminate()
      rej(new Error('worker: ' + e.message))
    }
    w.postMessage(blob)
  }).catch(async () => (await import('./squeeze.js')).open(blob))
/** fetch() for the files above; any other file comes as it is. What comes back can be asked for arrayBuffer() or json(). */
export async function fetchPacked(url) {
  const prod = import.meta.env.PROD,
    f = TABLES.find((f) => url.endsWith(f))
  if (f && prod) {
    const r = await fetch(url + '.pack')
    if (!r.ok) return r
    const t = await table(await new Response(count(r)).blob())
    return { ok: true, status: 200, headers: r.headers, arrayBuffer: async () => t, json: async () => t }
  }
  if (PARTS[f]) {
    const q = await Promise.all(PARTS[f].map((p) => fetch(url.slice(0, -f.length) + p)))
    return q.find((r) => !r.ok) || answer(new Blob(await Promise.all(q.map((r) => new Response(count(r)).blob()))), url)
  }
  const model = isModel(url)
  if (!f && !model && !PACKED.some((f) => url.endsWith(f))) return fetch(url)
  const r = await fetch(url + (prod ? '.pack' : ''))
  if (!r.ok) return r
  const b = model ? r.body : count(r)
  return answer(prod ? b.pipeThrough(new DecompressionStream('gzip')) : b, url)
}
/** Makes a GLTFLoader read its files through fetchPacked. Everything a model needs lies in its one file. */
export function packedModels(L) {
  L.load = (url, done, _, fail) =>
    fetchPacked(url)
      .then((r) => {
        if (!r.ok) throw new Error(url + ' ' + r.status)
        return r.arrayBuffer()
      })
      .then((b) => L.parse(b, url.slice(0, url.lastIndexOf('/') + 1), done, fail))
      .catch(fail)
  return L
}
