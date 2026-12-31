// Centimetre grid and terrain diagonal used by the local geometry audits.
import { readFileSync } from 'node:fs'
export function centreGround() {
  const meta = JSON.parse(readFileSync('public/data/meta.json')),
    { x0, z0, nx, cell } = meta,
    heights = readFileSync('public/data/terrain.bin'),
    H = new Uint16Array(heights.buffer, heights.byteOffset, heights.length / 2)
  function height(x, z) {
    const u = (x - x0) / cell,
      v = (z - z0) / cell,
      a = u - Math.floor(u),
      b = v - Math.floor(v),
      i = Math.floor(u) + Math.floor(v) * nx
    return (
      (a + b <= 1
        ? H[i] * (1 - a - b) + H[i + 1] * a + H[i + nx] * b
        : H[i + nx + 1] * (a + b - 1) + H[i + 1] * (1 - b) + H[i + nx] * (1 - a)) / 100
    )
  }
  return { meta, height }
}
