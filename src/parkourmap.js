// Facades follow the same live collision segments as the street controller.
// The footprint stores a building's highest point, so eaves and support under
// the feet come from the roof triangles, not that single elevation.
const materials = ['metal', 'flat', 'tile'] // tools/build_world.py R_MET, R_FLAT, R_TILE
const key = (i, j) => i * 65536 + j
const cell = (x) => Math.floor(x / 8)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const empty = []
const probes = [0.04, 0.16, 0.31]
const level = (y) => ({ y, type: 'footprint', slope: 0, nx: 0, ny: 1, nz: 0 })

function insert(grid, k, value) {
  const bucket = grid.get(k)
  if (bucket) bucket.push(value)
  else grid.set(k, [value])
}

// For callers using just the map data without world.js. The game already
// provides both indices, including additions and removals from streamed tiles.
function footprints(rings) {
  const polygons = new Map(),
    walls = new Map()
  for (const p of rings) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity
    for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2) {
      const x = p[j],
        z = p[j + 1],
        u = p[i],
        v = p[i + 1],
        edge = [x, z, u, v, p[0]]
      x0 = Math.min(x, x0)
      z0 = Math.min(z, z0)
      x1 = Math.max(x, x1)
      z1 = Math.max(z, z1)
      for (let a = cell(Math.min(x, u) - 2); a <= cell(Math.max(x, u) + 2); a++)
        for (let b = cell(Math.min(z, v) - 2); b <= cell(Math.max(z, v) + 2); b++) insert(walls, key(a, b), edge)
    }
    for (let a = cell(x0); a <= cell(x1); a++) for (let b = cell(z0); b <= cell(z1); b++) insert(polygons, key(a, b), p)
  }
  return {
    segs: (x, z) => walls.get(key(cell(x), cell(z))) || empty,
    house(x, z, y = -Infinity) {
      for (const p of polygons.get(key(cell(x), cell(z))) || empty) {
        if (p[0] <= y) continue
        let inside = false
        for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2) {
          if (p[i + 1] > z !== p[j + 1] > z && x < p[i] + ((z - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1]))
            inside = !inside
        }
        if (inside) return p
      }
      return null
    }
  }
}

class RoofIndex {
  constructor(chunks) {
    this.pending = chunks.map((m) => m.geometry)
    this.tiles = new Set()
    this.faces = new Map()
  }

  // Only process a mesh when entered. Triangles keep their original index
  // offsets so a deleted face (landmark replacement) stops giving support.
  prepare(x, z) {
    const tx = Math.floor(x / 128),
      tz = Math.floor(z / 128),
      tile = key(tx, tz)
    if (!this.pending.length || this.tiles.has(tile)) return
    this.tiles.add(tile)
    for (let k = this.pending.length - 1; k >= 0; k--) {
      const g = this.pending[k],
        b = g.boundingSphere
      if (
        b &&
        (Math.abs(b.center.x - tx * 128 - 64) > b.radius + 64 || Math.abs(b.center.z - tz * 128 - 64) > b.radius + 64)
      )
        continue
      this.pending.splice(k, 1)
      const I = g.index?.array,
        P = g.attributes.position.array,
        D = g.attributes.aD?.array
      if (!I || !D) continue
      for (let i = 0; i < I.length; i += 3) {
        const type = D[4 * I[i] + 2]
        if (type < 20 || type > 22 || D[4 * I[i] + 1] === 1) continue
        const a = 3 * I[i],
          b = 3 * I[i + 1],
          c = 3 * I[i + 2]
        if (a === b || a === c || b === c) continue
        const x0 = cell(Math.min(P[a], P[b], P[c])),
          x1 = cell(Math.max(P[a], P[b], P[c]))
        const z0 = cell(Math.min(P[a + 2], P[b + 2], P[c + 2])),
          z1 = cell(Math.max(P[a + 2], P[b + 2], P[c + 2]))
        for (let u = x0; u <= x1; u++)
          for (let v = z0; v <= z1; v++) {
            const id = key(u, v),
              bucket = this.faces.get(id)
            if (bucket) bucket.push(g, i)
            else this.faces.set(id, [g, i])
          }
      }
    }
  }

  at(x, z) {
    this.prepare(x, z)
    const list = this.faces.get(key(cell(x), cell(z))) || empty
    let y = -Infinity,
      gx,
      gz,
      type
    for (let j = 0; j < list.length; j += 2) {
      const g = list[j],
        i = list[j + 1],
        I = g.index.array,
        P = g.attributes.position.array
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3
      const bx = P[b] - P[a],
        bz = P[b + 2] - P[a + 2]
      const cx = P[c] - P[a],
        cz = P[c + 2] - P[a + 2]
      const det = bx * cz - bz * cx
      if (Math.abs(det) < 1e-6) continue
      const dx = x - P[a],
        dz = z - P[a + 2],
        u = (dx * cz - dz * cx) / det,
        v = (dz * bx - dx * bz) / det
      if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue
      const by = P[b + 1] - P[a + 1],
        cy = P[c + 1] - P[a + 1]
      const h = P[a + 1] + by * u + cy * v
      if (h <= y) continue
      y = h
      gx = (by * cz - cy * bz) / det
      gz = (cy * bx - by * cx) / det
      type = materials[g.attributes.aD.array[4 * I[i] + 2] - 20]
    }
    if (y === -Infinity) return null
    const slope = Math.hypot(gx, gz),
      ny = 1 / Math.sqrt(1 + slope * slope)
    return { y, type, slope, nx: -gx * ny, ny, nz: -gz * ny }
  }
}

export class ParkourMap {
  constructor(W) {
    this.world = W
    this.index = W.segs && W.house ? W : footprints(W.meta?.coll || [])
    this.roofs = new RoofIndex(W.chunks || [])
    this.streamed = new Map()
    this.edges = new WeakMap()
  }

  // Streamed neighbourhoods store positions relative to the tile origin.
  // Index only the tiles a player actually visits, and drop geometry on hide.
  addRoofs(geometry, ox, oz) {
    const b = geometry.boundingSphere
    const entry = { index: new RoofIndex([{ geometry }]), ox, oz }
    const ids = []
    for (
      let i = Math.floor((ox + b.center.x - b.radius) / 128);
      i <= Math.floor((ox + b.center.x + b.radius) / 128);
      i++
    ) {
      for (
        let j = Math.floor((oz + b.center.z - b.radius) / 128);
        j <= Math.floor((oz + b.center.z + b.radius) / 128);
        j++
      ) {
        const id = key(i, j)
        insert(this.streamed, id, entry)
        ids.push(id)
      }
    }
    return () => {
      for (const id of ids) {
        const list = this.streamed.get(id)?.filter((item) => item !== entry)
        if (list?.length) this.streamed.set(id, list)
        else this.streamed.delete(id)
      }
    }
  }

  surface(x, z) {
    let best = this.roofs.at(x, z)
    const entries = this.streamed.get(key(Math.floor(x / 128), Math.floor(z / 128)))
    if (entries)
      for (const { index, ox, oz } of entries) {
        const face = index.at(x - ox, z - oz)
        if (face && (!best || face.y > best.y)) best = face
      }
    return best
  }

  // Some roof meshes include the overhang in the sloped triangles themselves.
  // Locate the end of the same plane within a centimetre of the visible edge.
  overhang(b) {
    if (b.roof.type === 'footprint') return null
    const height = (d) => {
      const x = b.x + d * b.nx,
        z = b.z + d * b.nz
      const q = this.surface(x, z)
      const slope = -(b.roof.nx * b.nx + b.roof.nz * b.nz) / b.roof.ny
      return q && Math.abs(q.y - b.roof.y - d * slope) < 0.09 ? q.y : null
    }
    let lo = 0.065,
      hi = 0.76,
      y = height(lo)
    if (y === null || height(hi) !== null) return null
    for (let i = 0; i < 7; i++) {
      const d = (lo + hi) / 2,
        next = height(d)
      if (next === null) hi = d
      else {
        y = next
        lo = d
      }
    }
    return { kind: 'eave', lo: 0, hi: b.length, depth: lo, y }
  }

  roof(x, z) {
    const face = this.surface(x, z)
    if (face) return face
    // Outer tiles and some landmarks supply collision footprints only.
    let p = this.index.house(x, z)
    if (!p) return null
    for (;;) {
      const next = this.index.house(x, z, p[0])
      if (!next || next[0] <= p[0]) return level(p[0])
      p = next
    }
  }

  // Orient each segment so +t moves to the right when facing the facade.
  // The simplified polygons have both windings, including shared boundaries.
  edge(s) {
    if (this.edges.has(s)) return this.edges.get(s)
    let [ax, az, bx, bz] = s
    const x = (ax + bx) / 2,
      z = (az + bz) / 2,
      length = Math.hypot(bx - ax, bz - az)
    if (length < 0.02) return null
    let nx = (az - bz) / length,
      nz = (bx - ax) / length
    const a = this.index.house(x + nx * 0.03, z + nz * 0.03)
    const b = this.index.house(x - nx * 0.03, z - nz * 0.03)
    if (a && (!b || (a[0] === s[4] && b[0] !== s[4]))) {
      ax = s[2]
      az = s[3]
      bx = s[0]
      bz = s[1]
      nx = -nx
      nz = -nz
    }
    const e = { ax, az, bx, bz, nx, nz, tx: nz, tz: -nx, length, segment: s }
    this.edges.set(s, e)
    return e
  }

  hit(edge, t, y, d) {
    const { ax, az, tx, tz, nx, nz, length, segment } = edge
    const x = ax + tx * t,
      z = az + tz * t
    const ground = this.world.height?.(x, z) ?? this.world.ground?.(x, z) ?? 0
    if (segment[4] < ground || y < ground - 0.8 || (y < ground + 3.2 && this.world.door?.(x, z))) return null
    // Probe just inside the segment, avoiding ambiguous ownership at
    // corners. Evaluate the roof plane back at the exact hand position.
    const inset = Math.min(0.1, length / 4),
      u = clamp(t, inset, length - inset)
    const px = ax + tx * u,
      pz = az + tz * u
    let roof = null
    for (const r of probes) {
      const X = px - nx * r,
        Z = pz - nz * r
      roof = this.surface(X, Z)
      if (!roof) continue
      roof.y -= ((x - X) * roof.nx + (z - Z) * roof.nz) / roof.ny
      break
    }
    roof ||= level(segment[4])
    // On flat roofs a small raised parapet finishes at the facade height.
    // Hands land on that lip while the sole contact stays on the deck.
    const trim = segment[4] - roof.y
    const top = roof.type === 'flat' && trim > 0 && trim <= 0.43 ? segment[4] : roof.y
    if (y > top + 2.1) return null
    let base = ground
    const ox = px + nx * 0.08,
      oz = pz + nz * 0.08
    if (this.index.house(ox, oz)) base = Math.max(base, this.roof(ox, oz).y)
    if (top < base + 0.1 || y < base - 0.8) return null
    return { edge, x, z, nx, nz, tx, tz, t, length, d, base, top, roof, y }
  }

  walls(x, z, y, radius = 1.5) {
    // world.js indexes with two metres of overlap. Cover larger searches
    // with an overlapping stencil, deduplicating by live segment identity.
    let segments = this.index.segs(x, z)
    if (radius > 2) {
      const set = new Set(segments),
        n = Math.ceil(radius / 2)
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          for (const s of this.index.segs(x + radius * ((2 * i) / n - 1), z + radius * ((2 * j) / n - 1))) set.add(s)
        }
      segments = set
    }
    const hits = []
    for (const s of segments) {
      const edge = this.edge(s)
      if (!edge) continue
      const dx = x - edge.ax,
        dz = z - edge.az
      const t = clamp(dx * edge.tx + dz * edge.tz, 0, edge.length)
      const d = Math.hypot(dx - edge.tx * t, dz - edge.tz * t)
      if (d > radius) continue
      const h = this.hit(edge, t, y, d)
      if (h) hits.push(h)
    }
    return hits.sort((a, b) => a.d - b.d)
  }

  wall(x, z, y, radius = 1.5, fx = 0, fz = 0) {
    for (const h of this.walls(x, z, y, radius)) {
      if ((fx || fz) && (fx * h.nx + fz * h.nz >= 0 || (x - h.x) * h.nx + (z - h.z) * h.nz < -0.02)) continue
      return h
    }
    return null
  }

  // Follow actual connected corners in either direction. At a junction
  // prefer continuous eaves and a straight continuation over a sharp turn.
  along(hit, distance, y = hit.y) {
    if (!this.index.segs(hit.x, hit.z).includes(hit.edge.segment)) return null
    const forward = distance >= 0
    let e = hit.edge,
      t = hit.t + distance
    for (let step = 0; step < 32; step++) {
      if (t >= 0 && t <= e.length) return this.hit(e, t, y, hit.d)
      const x = forward ? e.bx : e.ax,
        z = forward ? e.bz : e.az
      const end = this.hit(e, forward ? e.length : 0, y, hit.d)
      if (!end) return null
      let next = null,
        best = Infinity
      for (const s of this.index.segs(x, z)) {
        const q = this.edge(s)
        if (!q || q === e) continue
        const gap = Math.hypot(x - (forward ? q.ax : q.bx), z - (forward ? q.az : q.bz))
        if (gap > 0.12) continue
        const start = this.hit(q, forward ? 0 : q.length, y, hit.d)
        if (!start) continue
        const score = gap * 5 + Math.abs(start.top - end.top) - e.tx * q.tx - e.tz * q.tz
        if (score < best) {
          best = score
          next = q
        }
      }
      if (!next) return null
      t += forward ? -e.length : next.length
      e = next
    }
    return null
  }
}
