import { clamp } from './motion.js'

// Reproducible at a *place*, even if a different wheel gets there minutes later.
// Wavelengths below the contact patch are filtered out. No per-frame randomness.
function hash(x, z) {
  let n = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) | 0) / 2147483648
}
const smooth = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i),
    v = smooth(z - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

// mu, rolling resistance coefficient, relief in metres. Game tuning, not measured pavement.
const surfaces = {
  road: [0.99, 0.018, 0.0035],
  stone: [0.88, 0.027, 0.009],
  gravel: [0.69, 0.054, 0.018],
  grass: [0.59, 0.089, 0.031],
  ice: [0.17, 0.011, 0.002]
}

// A small copy of the ground shader's blue channel. The GPU packs bottom row first.
// Bilinear sampling must wrap on all four edges, including negative world coordinates.
export function readHollows(bitmap) {
  const n = 256,
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, n, n)
  const rgba = ctx.getImageData(0, 0, n, n).data,
    data = new Uint8Array(n * n)
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 2]
  return data
}
export function rankAt(data, x, z) {
  const u = x * (256 * 0.02703) - 0.5,
    v = -z * (256 * 0.02703) - 0.5
  const i = Math.floor(u),
    j = Math.floor(v),
    a = i & 255,
    b = (i + 1) & 255
  const c = (j & 255) * 256,
    d = ((j + 1) & 255) * 256
  return mix(mix(data[c + a], data[c + b], u - i), mix(data[d + a], data[d + b], u - i), v - j) / 255
}

// Called with current wheel coordinates, even on a stationary car (changing seasons).
export function profile(w, surface, wet, snow, frost, rail, speed, hollows, retention = 0) {
  const { x, z } = w,
    tune = surfaces[surface]
  const long = noise(x * 0.42, z * 0.42),
    short = noise(x * 2.4 + 7, z * 2.4)
  const soft = surface === 'grass' || surface === 'gravel'
  const rank = wet && hollows ? rankAt(hollows, x, z) : 0.5 + 0.5 * long
  const film = snow ? 0 : clamp(wet * 1.65 - rank * 0.65, 0, 1)
  const pool = soft ? 0 : smooth(clamp((film * (0.31 + retention) - rank + 0.035) / 0.1, 0, 1)) * film
  const pack = snow && surface !== 'ice'
  let mu = pack ? (soft ? 0.35 : 0.41) + 0.046 * long : tune[0] * (1 - 0.21 * film - 0.14 * frost)
  // Smooth steel and standing water matter most in a fast, wet crossing.
  mu *= (1 - rail * (0.18 + film * 0.34)) * (1 - pool * clamp((speed - 6) * 0.012, 0, 0.34))
  w.surface = surface
  w.wet = 0.58 * film + 0.42 * pool
  w.mu = mu
  w.rr = tune[1] + (pack ? 0.015 : 0) + pool * Math.min(0.032, speed * 0.001)
  w.rail = rail
  w.relief = (long * 0.74 + short * 0.38) * (tune[2] + (pack ? 0.011 : 0)) + 0.009 * rail
}

const cell = (i, j) => i * 65536 + j
// Track points are one metre apart. Include neighbours across grid boundaries
// and reject other levels (a car going under a tram bridge).
export class Rails {
  constructor(ways) {
    this.grid = new Map()
    for (const w of Object.values(ways || {})) {
      for (let k = 1; k < w.n - 1; k++) {
        const x = w.X[k],
          z = w.Z[k]
        for (let i = Math.floor((x - 1.25) / 8); i <= Math.floor((x + 1.25) / 8); i++) {
          for (let j = Math.floor((z - 1.25) / 8); j <= Math.floor((z + 1.25) / 8); j++) {
            const id = cell(i, j)
            if (!this.grid.has(id)) this.grid.set(id, [])
            this.grid.get(id).push(w, k)
          }
        }
      }
    }
  }
  contact(x, z, y) {
    const list = this.grid.get(cell(Math.floor(x / 8), Math.floor(z / 8)))
    if (!list) return 0
    let dist = 1
    for (let j = 0; j < list.length; j += 2) {
      const w = list[j],
        i = list[j + 1],
        dx = x - w.X[i],
        dz = z - w.Z[i]
      if (dx * dx + dz * dz > 1.5 || Math.abs(w.Y[i] - y) > 0.75) continue
      if (Math.abs(dx * w.DX[i] + dz * w.DZ[i]) > 0.65) continue
      dist = Math.min(dist, Math.abs(Math.abs(dz * w.DX[i] - dx * w.DZ[i]) - 0.7175))
    }
    return smooth(clamp(1 - dist / 0.18, 0, 1))
  }
}

export class Road {
  constructor({ W, S, sound, over, crash, materials, frost }) {
    Object.assign(this, { W, S, sound, over, crash, materials, frost })
  }
  weather(wet) {
    this.wet = wet
    if (wet && !this.requested && this.materials?.on) {
      this.requested = true
      this.materials
        .hollows()
        .then((bitmap) => {
          try {
            this.hollows = readHollows(bitmap)
          } finally {
            bitmap.close()
          }
        })
        .catch(() => {}) // the procedural field works without the scanned surfaces
    }
  }
  sample(w, ref, s, c, dt) {
    const { x, z } = w,
      { W, S } = this
    const g = this.over(x, z, ref, s, c)
    const water = S.snow ? W.water(x, z) : -100
    const ice = water > -90 && Math.abs(g - water - 0.03) < 0.01 && !W.river(x, z) && W.ground(x, z, ref) < water
    // Share the pavement lift generated by Kerbs, including lowered crossings.
    w.kerb = !ice && g < W.height(x, z) + 0.35 ? W.lift(x, z) : 0
    w.y = g + w.kerb
    // Ground masks are on a two-metre grid. Poll again at rest as tiles stream in.
    const tile = cell(Math.floor(x / 2), Math.floor(z / 2))
    w.timer -= dt
    if (w.tile !== tile || w.timer <= 0 || !dt) {
      const i = Math.floor((x - W.meta.x0) / 2),
        j = Math.floor((z - W.meta.z0) / 2)
      const granite = i >= 0 && j >= 0 && i < 1920 && j < 1536 && W.lampD?.[(j * 1920 + i) * 4] > 128
      const mat = granite ? 'stone' : this.sound.ground(x, z, W, g)
      w.mat =
        mat === 'stone' ? mat : (mat === 'grass' || mat === 'gravel') && this.crash.road(x, z) < 0.2 ? mat : 'road'
      w.timer = 0.16
      w.tile = tile
    }
    this.rails ||= new Rails(W.tramway?.ways)
    const rail = ice ? 0 : this.rails.contact(x, z, g)
    profile(
      w,
      ice ? 'ice' : w.mat,
      this.wet,
      S.snow,
      S.frost ? this.frost() : 0,
      rail,
      Math.abs(S.v),
      this.hollows,
      this.wet && !S.snow ? W.drainage?.at(x, z, w.y) : 0
    )
  }
}
