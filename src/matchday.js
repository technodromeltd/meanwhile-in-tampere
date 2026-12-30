// Match traffic borrows the same walkers, crossings and pavement graph as
// the rest of the city. Routes store edges, since streaming renumbers nodes.
const plaza = [659.6, 518.6]
const origins = [
  [370.85, 373.98],
  [660.5, 19.1]
] // Sorin aukio and the railway station

export function matchPhase(hour) {
  if (hour >= 16.5 && hour < 19) return 1
  if (hour >= 21 && hour < 22.5) return -1
  return 0
}

export function matchRoutes(edges) {
  const local = edges.filter((e) => {
    const [x, z] = e.p[0]
    return x > 200 && x < 930 && z > -125 && z < 775
  })
  const nodes = new Map(),
    incoming = new Map()
  for (const e of local) {
    nodes.set(e.a, e.p[0])
    nodes.set(e.b, e.p.at(-1))
    if (!incoming.has(e.b)) incoming.set(e.b, [])
    incoming.get(e.b).push(e)
  }
  // A few spur paths at the edge of the square are disconnected. Start
  // from every entrance within a short walk of the destination.
  function towards(targets) {
    const dist = new Map(),
      next = new Map(),
      queue = []
    for (const [k, [x, z]] of nodes) {
      const d = Math.min(...targets.map(([a, b]) => Math.hypot(x - a, z - b)))
      if (d < 26) {
        dist.set(k, d)
        queue.push(k)
      }
    }
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i]
      for (const e of incoming.get(k) || []) {
        const d = dist.get(k) + e.L * (e.q.w < 1.8 ? 1.25 : 1)
        if (d >= (dist.get(e.a) ?? 850)) continue
        dist.set(e.a, d)
        next.set(e.a, e)
        queue.push(e.a)
      }
    }
    const route = new Map()
    for (const e of next.values()) route.set(e, next.get(e.b) || null)
    return route
  }
  const into = towards([plaza]),
    out = towards(origins)
  // Focus the extra groups on paths between the two transport hubs and
  // the arena, including nearby parallel streets.
  for (const route of [into, out]) {
    const starts = route === into ? origins : [plaza],
      ends = route === into ? [plaza] : origins
    const corridor = new Set()
    for (const edge of route.keys()) {
      const [x, z] = edge.p[0]
      if (!starts.some(([a, b]) => Math.hypot(x - a, z - b) < 70)) continue
      let e = edge
      while (e && !corridor.has(e)) {
        corridor.add(e)
        e = route.get(e)
      }
    }
    route.starts = [...corridor].filter(
      (e) => e.L > 3 && ends.every(([x, z]) => Math.hypot(e.p[0][0] - x, e.p[0][1] - z) > 25)
    )
  }
  return { 1: into, '-1': out }
}

export function onApproach(p) {
  return p.x > 210 && p.x < 850 && p.z > -90 && p.z < 655
}

export function supporterColours(c) {
  if (!c.club) return
  const blue = c.club === 1
  // The shirt tint multiplies the original cloth. Winter outerwear uses
  // linear colour directly and has a separate fabric for hats and scarves.
  c.e_[2].set(blue ? [0.14, 0.6, 2.8] : [0.11, 1.32, 0.5])
  if (c.coat && c.X) {
    // Replace references, never mutate an entry of the shared palette.
    c.X[0].e[2] = blue ? [0.022, 0.095, 0.45] : [0.018, 0.24, 0.075]
    c.X[0].e[3] = blue ? [0.87, 0.16, 0.01] : [0.95, 0.61, 0.015]
  }
}
