/**
 * Runs inside the game's page (so it may not use anything from outside itself). Looks at the finished detail where it
 * stands and answers with { triangles, drawCalls, problems, notes }.
 */
export async function inspect(name) {
  const problems = new Set()
  const notes = new Set()
  const { W, traffic, people, community, outer, solids } = window.G
  const detail = community.list.find((d) => d.name === name)
  if (detail?.state !== 'shown')
    return {
      triangles: 0,
      drawCalls: 0,
      notes: [],
      problems: community.errors.length ? community.errors : ['the detail was not built']
    }

  // every corner of the detail on the map
  const points = []
  let triangles = 0
  let drawCalls = 0
  let lowest = Infinity
  detail.group.traverse((o) => {
    if (!o.isMesh) return
    drawCalls++
    const p = o.geometry.attributes.position
    const v = o.position.clone()
    const m = o.matrixWorld.clone()
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      triangles += (o.geometry.index?.count ?? p.count) / 3
      if (o.isInstancedMesh) {
        o.getMatrixAt(k, m)
        m.premultiply(o.matrixWorld)
      }
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m)
        const up = v.y - W.ground(v.x, v.z, v.y + 0.5)
        lowest = Math.min(lowest, up)
        points.push([v.x, v.z, up, v.y])
      }
    }
  })

  const { place } = detail.data
  const line = (a, b, x, z) => {
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
  }
  /** Pieces of the lines of a net within 80 m of the place, with half their width. */
  const pieces = (edges, half) => {
    const out = []
    for (const e of edges)
      for (let i = 1; i < e.p.length; i++)
        if (line(e.p[i - 1], e.p[i], place.x, place.z) < 80) out.push([e.p[i - 1], e.p[i], half(e)])
    return out
  }
  const blocks = (list, x, z, extra = 0) => list.some(([a, b, half]) => line(a, b, x, z) < half + extra)

  const streets = pieces(traffic.net.e, (e) => (e.q.w || 5) / 2)
  const paths = pieces(people.net.e, () => 0.75)
  // tram tracks of the centre (centimetres, each point as a step from the last one), of the tiles outside it, and the railway
  const { TRACKS } = await import('/src/tramlines.js')
  const { TK } = await import('/src/trains.js')
  const rails = Object.values(TRACKS).map(({ p }) => {
    let x = 0
    let z = 0
    return { p: Array.from({ length: p.length / 2 }, (_, i) => [(x += p[i * 2]) / 100, (z += p[i * 2 + 1]) / 100]) }
  })
  for (const t of outer.tiles.values()) for (const p of t.rails?.t || []) rails.push({ p })
  for (const p of Object.values(TK))
    rails.push({ p: Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]) })
  const tracks = pieces(rails, () => 1.9)

  // the own solid boxes do not count, and touching a building is allowed: signs hang on walls
  detail.open?.()
  const { house } = W
  W.inside = () => null
  W.collide = () => false

  for (const [x, z, up, y] of points) {
    if (up > 4.8) continue
    if (blocks(streets, x, z)) problems.add('something stands on a street, or hangs lower than 4.8 m over it')
    if (blocks(tracks, x, z))
      problems.add('something stands on the tracks of the tram or the railway, or hangs lower than 4.8 m over them')
    if (up < 2.3 && blocks(paths, x, z)) problems.add('something is in the way of walkers in the middle of a path')
    if (up > 0.1 && up < 2.3 && !solids.free(x, z, y - up, 0.05))
      problems.add('it goes through a tree, lamp, bench or other thing that stands there')
    if (W.water(x, z) > y + 0.4) notes.add('part of it is under water')
    if (house(x, z, y + 0.2)) notes.add('part of it is inside a building')
  }
  if (lowest > 0.3) problems.add(`it hangs ${lowest.toFixed(1)} m above the ground`)
  if (drawCalls > 24) problems.add(`${drawCalls} draw calls, at most 24: join the parts and materials of the model`)

  for (const wall of detail.walls) {
    for (let i = 1; i < wall.length; i += 2) {
      const j = i + 2 < wall.length ? i + 2 : 1
      const steps = Math.ceil(Math.hypot(wall[j] - wall[i], wall[j + 1] - wall[i + 1]) / 0.3)
      for (let s = 0; s <= steps; s++) {
        const x = wall[i] + ((wall[j] - wall[i]) * s) / steps
        const z = wall[i + 1] + ((wall[j + 1] - wall[i + 1]) * s) / steps
        if (blocks(streets, x, z, 0.4)) problems.add('a solid box is on a street')
        if (blocks(tracks, x, z, 0.4)) problems.add('a solid box is on the tracks of the tram or the railway')
        if (blocks(paths, x, z, 0.3)) problems.add('a solid box closes a path')
      }
    }
  }
  for (const other of community.list)
    if (other !== detail && Math.hypot(other.data.place.x - place.x, other.data.place.z - place.z) < 6)
      notes.add(`community/${other.name} is less than 6 m away`)
  return { triangles: Math.round(triangles), drawCalls, problems: [...problems], notes: [...notes] }
}
