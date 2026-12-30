// Pure sums for the sun of sky.js.
// the way of the sun to a new hour or season: p, q = [hour angle, declination]. Small steps (the running clock) are taken at once, jumps in about a second
export function glide(p, q, dt) {
  const a = Math.atan2(Math.sin(q[0] - p[0]), Math.cos(q[0] - p[0])),
    b = q[1] - p[1],
    k = Math.abs(a) > 0.012 || Math.abs(b) > 0.004 ? 1 - Math.exp(-dt * 3.2) : 1
  return k < 1 ? [p[0] + a * k, p[1] + b * k] : q
}
// Moves the middle q of the shadow map after the place p, only by whole steps tx along the two sides of the map (counted from where it stood, not from
// the origin: that would slide while the sun turns), so edges do not crawl while one walks. d: towards the sun, a way that moves no pixel
export function stepMid(q, p, d, tx) {
  const l = Math.hypot(d.x, d.z) || 1,
    rx = d.z / l,
    rz = -d.x / l,
    ux = (-d.x * d.y) / l,
    uz = (-d.z * d.y) / l,
    x = p.x - q.x,
    y = p.y - q.y,
    z = p.z - q.z,
    a = Math.round((x * rx + z * rz) / tx) * tx,
    b = Math.round((x * ux + y * l + z * uz) / tx) * tx,
    k = x * d.x + y * d.y + z * d.z
  if (a || b || Math.abs(k) > 16) {
    q.x += rx * a + ux * b + d.x * k
    q.y += l * b + d.y * k
    q.z += rz * a + uz * b + d.z * k
  }
  return q
}
