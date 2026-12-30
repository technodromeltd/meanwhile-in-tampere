// The large files of the world lie gzipped in the finished build (vite.config.js packs PACKED), because many web hosts send
// .bin files as they are. While developing the originals are used. The ending .pack keeps hosts from unpacking them on their own.
export const PACKED = [
  'data/world.0.bin',
  'data/world.1.bin',
  'data/walls.bin',
  'data/water_v.bin',
  'data/water_i.bin',
  'data/terrain.bin',
  'data/trees.bin',
  'data/bushes.bin',
  'data/far.bin',
  'data/meta.json',
  'data/walls.json',
  'photo/yards.json',
  'photo/models/people/anim.bin',
  'photo/streets/marks.bin',
  'photo/trams/net.json',
  'photo/g4/lines.json'
]
/** fetch() for the files above; any other file comes as it is. */
export async function fetchPacked(url) {
  if (!import.meta.env.PROD || !PACKED.some((f) => url.endsWith(f))) return fetch(url)
  const r = await fetch(url + '.pack')
  if (!r.ok) return r
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')), {
    headers: { 'content-type': /json$/.test(url) ? 'application/json' : 'application/octet-stream' }
  })
}
