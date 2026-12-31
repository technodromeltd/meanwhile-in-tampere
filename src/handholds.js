// Facade geometry in metres. The new trim instances and the character use the
// same top outside edges. A painted window on its own is never a handhold.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const cell = (x) => Math.floor(x / 16)
const key = (i, j) => i * 65536 + j
const empty = []
const f32 = Math.fround
// Approximate the shader's single precision h1, used only for window width
// and the horizontal phase of repeating photographic modules.
const hash = (n) => {
  const h = f32(f32(Math.sin(f32(f32(n) * f32(12.9898)))) * f32(43758.5453))
  return h - Math.floor(h)
}

// Layout from facades3d.js house_ and front_. s is distance along the entire
// wall run, including any pieces before this quad. y is relative to the run.
function openings(f, tp, modules, fronts, add) {
  const L = f[0],
    gh = f[3],
    fh = f[5],
    sd = f[27],
    gb = f[44],
    flags = Math.round(f[52])
  if (!L || f[28] > 0.5 || flags & 524288) return
  const same = Math.abs(tp - f[2]) < 0.5
  const floors = same ? f[4] : fh > 0 ? Math.floor((tp - gh - 0.15) / fh + 0.04) : 0
  const window = (s, width, bottom, top, arch = false) => {
    if (width < 0.4 || top - bottom < 0.3 || top > tp - 0.16) return
    if (bottom > gb + 0.25) add('sill', s, width + 0.12, bottom, 0.17, 0.065)
    if (!arch) add('lintel', s, width + 0.16, top + 0.105, 0.13, 0.105)
  }
  // Rectified fronts have surveyed window boxes in thousandths, top down.
  if (f[32] >= 0) {
    const boxes = fronts?.[f[32]]?.p?.box
    if (!boxes || !f[33]) return
    for (const [u, v, r, b] of boxes) {
      const bottom = f[36] + (1 - b / 1000) * f[37],
        top = f[36] + (1 - v / 1000) * f[37]
      if (bottom < f[38] || top > f[39]) continue
      window(((u + r) / 2000 - f[34]) / f[33], Math.abs((r - u) / (1000 * f[33])), bottom, top)
    }
    return
  }
  // Each storefront has its own head, stopping short of the piers.
  const H = gh - gb,
    shop = f[45] > 0.5 && f[8] >= 0 && tp > gh - 0.4
  if (shop && H > 2.6 && !(f[47] & 1)) {
    const bays = f[45],
      pitch = L / bays,
      thick = !!(f[47] & 2)
    const top = gb + clamp(H - 1, 2.4, thick ? 5.6 : H > 5 ? 4.5 : 3.3)
    // Match the straight piers of front_. The jamb lies on the masonry
    // side so that the door, including the low threshold, stays clear.
    const seed = f[47] % 1,
      hs = hash(f32(seed * f32(17.3)) + f32(0.2)),
      pier = thick ? pitch * (0.17 + 0.05 * hs) : 0.13 + 0.23 * hs + (Math.floor(f[47] / 4) === 2 ? 0.22 : 0),
      offset = pitch / 2 - pier + 0.036
    for (let i = 0; i < bays; i++) {
      const centre = (i + 0.5) * pitch
      add('lintel', centre, pitch * (thick ? 0.65 : 0.82), top + 0.09, 0.18, 0.09)
      if (offset > 0.5)
        for (const side of [-1, 1]) add('jamb', centre + side * offset, 0.08, top, 0.085, top - gb - 0.03)
    }
  }
  if (!shop && f[30] > 0) {
    // The entrance shader draws a 1.20 m opening with 11 cm trim.
    const top = gb + (flags ? f[45] : 0) + 2.3
    for (const side of [-1, 1]) add('jamb', f[30] + side * 0.65, 0.1, top, 0.075, 2.26)
    add('casing', f[30], 1.4, top + 0.1, 0.085, 0.1)
  }
  // Storey photographs with masked reveals. A module can contain two
  // storeys, and the last storey may use a different picture.
  if (!flags) {
    const ground = !shop && f[8] >= 0 && H > 1 && tp > gh - 0.4
    for (let k = ground ? -1 : 0; k < floors; k++) {
      const r = k < 0 ? 8 : same && floors > 2.5 && k > floors - 1.5 ? 16 : 12
      const m = modules?.[f[r]],
        span = f[r + 2],
        steps = k < 0 ? 0 : f[r + 3]
      // Smooth curtain walls use a dedicated shader in place of the photo.
      if (!m?.q?.length || m.n === 'glass00_floor' || span <= 0) continue
      const u = f[r + 1] + (steps > 0.5 ? Math.floor(hash(f32(sd * f32(71)) + f32(k * f32(3.7))) * steps) / steps : 0)
      const y = k < 0 ? gh : gh + (k - (k % m.f) + m.f) * fh,
        height = k < 0 ? H : fh * m.f
      for (const [left, a, right, b, arch] of m.q) {
        const bottom = y - b * height,
          top = y - a * height
        if (k >= 0 && (bottom < gh + k * fh - 0.01 || top > gh + (k + 1) * fh + 0.01)) continue
        for (let i = Math.floor(u); i < u + span; i++) {
          const s = ((i + (left + right) * 0.5 - u) * L) / span,
            w = ((right - left) * L) / span
          if (f[30] > 0 && bottom < gb + 2.75 && Math.abs(s - f[30]) < w / 2 + 0.75) continue
          window(s, w, bottom, top, arch > 0)
        }
      }
    }
    return
  }
  if (!(fh > 0 && f[53] > 0 && f[56] > 0 && f[57] > 0)) return
  const bays = f[53],
    pitch = L / bays,
    ribbon = f[59] % 8 > 5.5
  const custom = f[36] > 0.5,
    pattern = custom && f[12] > 0.5
  if (flags & 256) add('cornice', L / 2, L, gh + 0.17, 0.17, 0.13)
  for (let i = 0; i < bays; i++) {
    const centre = (i + 0.5) * pitch,
      stair = flags & 2 && bays > 3 && (i + Math.floor(sd * 5)) % 5 === 0
    const narrow =
      !(flags & 1024) &&
      !ribbon &&
      !stair &&
      !pattern &&
      f[56] > 1.2 &&
      hash(f32(i * f32(5.31)) + f32(sd * f32(47.3))) < 0.13
    const width = f[56] * (narrow ? 0.62 : 1)
    for (let k = -1; k < floors; k++) {
      let s = centre,
        w = width,
        bottom = gh + k * fh + f[58],
        top = bottom + f[57]
      if (k < 0) {
        if (shop || stair || H <= 2.15) continue
        const mid = gb + clamp(H * 0.56, 1.4, 2.2),
          half = Math.min(0.65, H * 0.22)
        bottom = mid - half
        top = mid + half
        if (ribbon) w = pitch * 0.8
      } else if (stair) {
        if (k >= floors - 1) continue
        w = Math.min(width, 1.1)
        const mid = gh + (k + 1) * fh,
          half = Math.min(f[57] * 0.575, 1)
        bottom = mid - half
        top = mid + half
      } else {
        if (flags & 512 && !ribbon && !pattern && bays > 1 && (i + Math.floor(sd * 7)) % 2) continue
        if (flags & 16384 && (f[23] >> (i % Math.max(1, f[22]))) & 1) continue
        if (ribbon) w = pitch - 0.16
        if (pattern) {
          const j = (i + (f[19] & 1 ? k % 2 : 0)) % 24
          let type = (f[13 + (j >> 3)] >> ((j % 8) * 3)) & 7
          if (type === 6 && k) type = 2
          if (type === 4 || type >= 5 || (ribbon && type > 1)) continue
          if (type === 1 && !ribbon) w = Math.min(w * 1.42, pitch - 0.4)
          if (type === 2) w = Math.max(0.6, w * 0.6)
          if (type === 3) {
            w = Math.max(0.56, w * 0.4)
            bottom = Math.max(bottom, top - 0.64)
          }
        }
        if (flags & 4096 && ((f[23] & 1 && i === 0) || (f[23] & 2 && i === bays - 1))) {
          w = f[22]
          s = i === 0 ? w / 2 : L - w / 2
        }
      }
      if (f[30] > 0 && k <= 0 && Math.abs(centre - f[30]) < w / 2 + 0.95 && bottom <= gb + f[45] + 2.55) continue
      if (custom && f[18] > 0.01 && floors > 1 && Math.abs(centre - f[17]) < w / 2 + f[18] + 0.12) continue
      if (
        f[40] > 0 &&
        Math.abs(centre - (f[42] > 9.5 ? centre : f[40])) < f[41] / 2 + w / 2 + 0.1 &&
        bottom < gb + (f[42] % 10) + 0.3
      )
        continue
      if (bottom < gb + 0.15) continue
      window(s, w, bottom, top)
      // Only generated houses with a window surround (house_ flag 8).
      // Do not frame glass ribbons, bays meeting on a corner or a photograph.
      if (flags & 8 && !(flags & 4096) && k >= 0 && !ribbon && !stair && w < pitch - 0.2 && top <= tp - 0.16)
        for (const side of [-1, 1]) add('jamb', s + side * (w / 2 + 0.033), 0.066, top, 0.055, top - bottom)
    }
  }
}

function trim({ source, offset, id }) {
  const { V, F, stride, row, ox, oz, modules, fronts } = source
  const a = offset,
    r = (V[a + 6] - row) * stride,
    f = F.subarray(r, r + stride)
  const ax = V[a] + ox,
    az = V[a + 2] + oz,
    dx = V[a + 7] - V[a],
    dz = V[a + 9] - V[a + 2]
  const L = Math.hypot(dx, dz),
    tx = dx / L,
    tz = dz / L,
    s0 = V[a + 4],
    s1 = V[a + 11]
  const out = [],
    tp = Math.min(V[a + 5], V[a + 12]) % 1000
  if (s1 <= s0 || L < 0.3) return out
  const cutouts = source.shops?.get(V[a + 6])
  function piece(kind, u, v, h, depth, thickness) {
    if (v - u < (kind === 'jamb' ? 0.04 : 0.35)) return
    const start = (u - s0) / (s1 - s0),
      end = (v - s0) / (s1 - s0),
      mid = (start + end) / 2
    const y = f[1] + h,
      base = V[a + 1],
      top = V[a + 22]
    // Clip to the actual extents at both ends, including split gable faces.
    const dy = V[a + 8] - base,
      roof = V[a + 15] - top
    if (y - thickness < base + Math.max(start * dy, end * dy) || y > top + Math.min(start * roof, end * roof) - 0.08)
      return
    out.push({
      id: id + '/' + out.length,
      kind,
      x: ax + dx * mid,
      z: az + dz * mid,
      tx,
      tz,
      width: (end - start) * L,
      depth,
      thickness,
      y,
      material: f[29],
      seed: f[27],
      frame: f[55],
      decorative: kind === 'jamb' || kind === 'casing'
    })
  }
  openings(f, tp, modules, fronts, (kind, s, w, h, depth, thickness) => {
    const u = Math.max(s0, s - w / 2),
      v = Math.min(s1, s + w / 2)
    if (!cutouts) return piece(kind, u, v, h, depth, thickness)
    let spans = [[u, v]]
    for (const { left, right, top } of cutouts) {
      if (f[1] + h - thickness > top) continue
      spans = spans.flatMap(([l, r]) =>
        [
          [l, Math.min(r, left)],
          [Math.max(l, right), r]
        ].filter(([a, b]) => b > a)
      )
    }
    for (const [l, r] of spans) piece(kind, l, r, h, depth, thickness)
  })
  return out
}

export class Handholds {
  constructor(active = () => true) {
    this.active = active
    this.cells = new Map()
    this.cache = new Map()
    this.serial = 0
    this.version = 0
  }

  insert(entry, x0, z0, x1, z1, owner) {
    entry.id = ++this.serial
    for (let i = cell(Math.min(x0, x1)); i <= cell(Math.max(x0, x1)); i++) {
      for (let j = cell(Math.min(z0, z1)); j <= cell(Math.max(z0, z1)); j++) {
        const k = key(i, j)
        if (!this.cells.has(k)) this.cells.set(k, [])
        this.cells.get(k).push(entry)
        if (owner) {
          entry.owner = owner
          owner.add(k)
        }
      }
    }
    this.version++
  }

  // Keep the live index buffer: landmark cutouts then invalidate the
  // corresponding intervals immediately, even after a quad was cached.
  mesh(V, I, F, nt, { ox = 0, oz = 0, row = 0, modules, fronts, owner, skip, shops } = {}) {
    const stride = nt * 4,
      source = { V, I, F, stride, ox, oz, row, modules, fronts, shops }
    for (let a = 0; a < V.length; a += 28) {
      const x = ox + V[a],
        z = oz + V[a + 2],
        bx = ox + V[a + 7],
        bz = oz + V[a + 9]
      const r = (V[a + 6] - row) * stride
      if (F[r + 28] > 0.5 || V[a + 11] - V[a + 4] < 0.35 || skip?.((x + bx) / 2, (z + bz) / 2)) continue
      this.insert({ source, offset: a }, x, z, bx, bz, owner)
    }
  }

  remove(owner) {
    for (const k of owner) {
      const keep = this.cells.get(k).filter((e) => e.owner !== owner)
      if (keep.length) this.cells.set(k, keep)
      else this.cells.delete(k)
    }
    owner.clear()
    for (const entry of this.cache.keys()) if (entry.owner === owner) this.cache.delete(entry)
    this.version++
  }

  edge(kind, x, y, z, tx, tz, width, depth, owner) {
    const dx = (tx * width) / 2,
      dz = (tz * width) / 2
    this.insert({ kind, x, y, z, tx, tz, width, depth }, x - dx, z - dz, x + dx, z + dz, owner)
  }

  // Match the near meshes in balcGeo and houseParts, including the actual
  // top of each rung and the outermost nosing of each sloping canopy.
  balconies(list, kind, owner) {
    for (const v of list) {
      const [x, y, z, yaw, w] = v,
        tx = Math.cos(yaw),
        tz = -Math.sin(yaw),
        k = kind(v)
      this.edge('balcony', x, y + 0.025, z, tx, tz, w, 1.4, owner)
      this.edge('rail', x, y + [1.0475, 1.04, 1.0525, 1.0475][k], z, tx, tz, w, [1.395, 1.395, 1.4, 1.39][k], owner)
      if (k === 3) this.edge('balcony', x, y + 2.74, z, tx, tz, w * 1.02, 1.42, owner)
    }
  }

  parts(doors, ladders) {
    const caps = [
      [2.36, 2.835, 1.29],
      [2.06, 2.6175, 1.095],
      [2.7, 2.745, 1.2]
    ]
    for (let k = 0; k < doors.length; k++)
      for (const [x, y, z, yaw] of doors[k]) {
        const [w, h, d] = caps[k]
        this.edge('canopy', x, y + h, z, Math.cos(yaw), -Math.sin(yaw), w, d)
      }
    for (const [x, y, z, yaw] of ladders)
      for (let i = 0; i < 10; i++) {
        this.edge('ladder', x, y + 0.163 + i * 0.3, z, Math.cos(yaw), -Math.sin(yaw), 0.46, 0.233)
      }
  }

  visit(x, z, radius, each, trimOnly = false) {
    const seen = new Set()
    for (let i = cell(x - radius); i <= cell(x + radius); i++)
      for (let j = cell(z - radius); j <= cell(z + radius); j++) {
        for (const e of this.cells.get(key(i, j)) || empty) {
          if (seen.has(e)) continue
          seen.add(e)
          if (!e.source) {
            if (!trimOnly) each(e)
            continue
          }
          const I = e.source.I,
            a = (e.offset / 28) * 6
          if (I[a] === I[a + 1]) continue
          let pieces = this.cache.get(e)
          if (!pieces) {
            if (this.cache.size >= 512) this.cache.delete(this.cache.keys().next().value)
            this.cache.set(e, (pieces = trim(e)))
          }
          // Uprights and door surrounds have no horizontal climbing grip.
          for (const p of pieces) if (trimOnly || !p.decorative) each(p)
        }
      }
  }

  // Project the visible outer edge onto a ParkourMap segment. The collision
  // polygon is rounded independently, so measure depth at the grip itself.
  near(wall, minY, maxY, sideways = 1.5) {
    if (!this.active()) return []
    const out = [],
      blocks = []
    const { x, z, nx, nz, tx, tz, length } = wall
    this.visit(x, z, sideways + 2.5, (p) => {
      const { id, kind, y, width } = p,
        dot = tx * p.tx + tz * p.tz
      if (dot < 0.99 || y < minY - 2.8 || y > maxY + 0.5) return
      const dx = p.x - p.tz * p.depth - x,
        dz = p.z + p.tx * p.depth - z
      const centre = wall.t + dx * tx + dz * tz,
        half = width * 0.5 * dot
      const lo = Math.max(0, centre - half),
        hi = Math.min(length, centre + half)
      const block = kind === 'balcony' || kind === 'canopy'
      const outside = lo > wall.t + sideways || hi < wall.t - sideways
      if (hi - lo < 0.19 || (!block && outside)) return
      const t = clamp(wall.t, lo, hi),
        u = (t - centre) / dot
      const gx = dx + p.tx * u,
        gz = dz + p.tz * u,
        depth = gx * nx + gz * nz
      if (depth < 0.055 || Math.abs(depth - p.depth) > 0.25) return
      if (block) blocks.push({ lo, hi, y, kind })
      if (!outside && y >= minY && y <= maxY) out.push({ id, kind, lo, hi, y, t, depth, x: x + gx, z: z + gz })
    })
    // Clip the whole shimmy interval, including sections protruding into a
    // balcony beside the contact. No lateral travel through its side panel.
    return out
      .filter((p) => {
        if (p.depth > 0.6 || p.kind === 'eave') return true
        for (const b of blocks) {
          if (p.y < b.y - 0.5 || p.y >= b.y + (b.kind === 'balcony' ? 2.8 : 0.3)) continue
          if (p.t < b.lo) p.hi = Math.min(p.hi, b.lo)
          else if (p.t > b.hi) p.lo = Math.max(p.lo, b.hi)
          else return false
        }
        return p.hi - p.lo >= 0.19
      })
      .sort((a, b) => a.y - b.y || Math.abs(a.t - wall.t) - Math.abs(b.t - wall.t))
  }
}
