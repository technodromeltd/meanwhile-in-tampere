// Draws the close sheets of the map away from the game: file, unpacking, outlines and picture. Drawn by the processor, so that the graphics card stays with the city.
import '../steady.js'
import { CELL, PX, cells, ink } from './chartink.js'
let cell = null,
  shade = null
self.onmessage = async ({ data: q }) => {
  try {
    if (!cell) {
      cell = cells(q.base)
      shade = fetch(q.base + 'shade.webp')
        .then((r) => r.blob())
        .then((b) => createImageBitmap(b))
        .catch(() => null)
    }
    const w = q.m * PX,
      c = await cell(Math.floor((q.i * w) / CELL), Math.floor((q.j * w) / CELL)),
      sh = await shade,
      t = performance.now(),
      cv = new OffscreenCanvas(PX, PX)
    ink(cv.getContext('2d', { alpha: false, willReadFrequently: true }), c, sh, q.i * w, q.j * w, q.m)
    const img = cv.transferToImageBitmap()
    self.postMessage({ id: q.id, img, ms: performance.now() - t }, [img])
  } catch (e) {
    self.postMessage({ id: q.id, err: String(e?.message || e) })
  }
}
