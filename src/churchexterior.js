import { windows } from './churchwindows.js'
import { portal } from './churchportal.js'
import { tower } from './churchtower.js'
export { removeFrame } from './churchwindows.js'

// The local model uses metres and runs east along its X axis. The threshold
// is higher than the GLB sill: the paving slopes up through the door at 97.57.
function steps(h) {
  const corner = (s, d) => [368.3582 + s * 0.14977 - d * 0.98872, -442.79464 + s * 0.98872 + d * 0.14977]
  for (let i = 0; i < 4; i++) {
    const d = 1.84 + i * 0.43,
      t = i === 0 ? 0.025 : d - 0.44,
      y = 97.63 - i * 0.125
    const width = i === 0 ? 1.54 : 1.817
    // Separate blocks leave a narrow joint. Face the steps towards the gate.
    const n = h.lod ? 1 : 3
    for (let j = 0; j < n; j++) {
      const a = width * ((2 * j) / n - 1) + 0.003,
        b = width * ((2 * (j + 1)) / n - 1) - 0.003
      h.box([corner(a, d), corner(b, d), corner(b, t), corner(a, t)], y - 0.23, y, 'stone_steps')
    }
  }
}

// The GLB has the tile and soffit normals reversed on this little roof.
// Finish the two outward slopes above the boarding and close the open ridge.
function porchRoof(h) {
  const [x, y, z] = h.o,
    c = Math.cos(0.15033),
    s = Math.sin(0.15033)
  const point = ([a, b, d]) => [x + a * c + d * s, y + b, z - a * s + d * c]
  const strip = (a, b, u, v, t0, t1, m, ao) => {
    const points = [
      [a, ...u],
      [b, ...u],
      [b, ...v],
      [a, ...v]
    ]
    const dh = v[0] - u[0],
      dw = v[1] - u[1],
      l = Math.hypot(dh, dw)
    const normal = [(s * dh) / l, -dw / l, (c * dh) / l]
    h.quad(
      points.map(point),
      normal,
      [
        [0, t0],
        [b - a, t0],
        [b - a, t1],
        [0, t1]
      ],
      m,
      ao
    )
  }
  for (const sign of [-1, 1]) {
    const low = [5.143, -1.2 + sign * 3.46],
      high = [9.225, -1.2]
    strip(
      -23.99,
      -18.48,
      sign > 0 ? low : high,
      sign > 0 ? high : low,
      sign > 0 ? 0 : 5.35,
      sign > 0 ? 5.35 : 0,
      'tile_red',
      0.93
    )
  }
  if (h.lod) return
  for (let i = 0; i < 15; i++) {
    const a = -24.008 + 0.365 * i
    const cap = (u) => [9.165 + 0.139 * Math.sin(u), -1.2 + 0.143 * Math.cos(u)]
    for (let j = 0; j < 6; j++)
      strip(a, a + 0.362, cap((Math.PI * j) / 6), cap((Math.PI * (j + 1)) / 6), 0, 0.08, 'ridge', 0.76 + 0.24 * h.rnd())
  }
}

export function exterior(h) {
  steps(h)
  porchRoof(h)
  portal(h)
  windows(h)
  tower(h)
}

// Keep all meshes in the same landmark draw. The last material byte distinguishes
// the cathedral's natural stone, tile and oak from the generic scans.
export const finishes = {
  granite: { c: [1, 1, 1], t: 'stone', m: 1.6, tag: 201 },
  granite_trim: { c: [0.53, 0.5, 0.445], t: 'stone', m: 1.4, tag: 202 },
  stone_steps: { c: [0.39, 0.375, 0.35], t: 'stone', m: 1.3, tag: 202 },
  stone_plinth: { c: [0.5, 0.47, 0.41], t: 'stone', m: 1.8, tag: 202 },
  ridge: { c: [0.206, 0.047, 0.021], r: 0.82 },
  tile_red: { c: [0.61, 0.68, 0.85], t: 'tile_red', m: 2.55, tag: 203 },
  door_wood: { c: [0.095, 0.043, 0.018], r: 0.59, tag: 204 },
  oak: { c: [0.255, 0.108, 0.038], r: 0.56, tag: 204 },
  wood_dark: { c: [0.075, 0.044, 0.023], r: 0.66, tag: 204 },
  frame_brown: { c: [0.064, 0.032, 0.016], r: 0.52, tag: 204 },
  glass: { c: [0.037, 0.063, 0.071], k: 5, r: 0.115, tag: 205 },
  copper: { c: [0.145, 0.32, 0.282], t: 'seam', m: 3.6, r: 0.8 },
  metal_dark: { c: [0.034, 0.038, 0.042], r: 0.55, met: 0.3 },
  gold: { c: [0.58, 0.33, 0.05], r: 0.41, met: 0.45 }
}
