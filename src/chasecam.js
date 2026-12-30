// The view over the shoulder of the player on foot. The camera swings out to the side first and then back, and stops
// before house walls, the ground, fences, stalls and cars. Without room behind him (his back to a wall) one looks out
// of his own eyes until there is room again; S.close tells people3d.js not to draw him then.
const R = 0.24, // free space round the camera: more than the corner of the near plane
  STEP = 0.2
export class ChaseCam {
  constructor({ S, W, solids }) {
    Object.assign(this, { S, W, solids })
    this.side = null
  }
  blocked(x, y, z, hall) {
    const { W, S, solids } = this
    if (W.ground(x, z, S.p.y + 1) > y - 0.25 || W.inside(x, z, y - 0.3) || !!W.house(x, z, y - 0.3) !== hall)
      return true
    for (const s of W.segs(x, z)) {
      if (s[4] < y - 0.3) continue
      const dx = s[2] - s[0],
        dz = s[3] - s[1],
        t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))),
        qx = s[0] + dx * t,
        qz = s[1] + dz * t
      if (Math.abs(x - qx) < R && Math.abs(z - qz) < R && Math.hypot(x - qx, z - qz) < R && !W.door?.(qx, qz))
        return true
    }
    return solids.hides(x, z, y - 0.25)
  }
  // how far one can go from (x, y, z) along (dx, dy, dz), at most d
  sweep(x, y, z, dx, dy, dz, d, hall) {
    const n = Math.max(1, Math.ceil(d / STEP))
    let a = 0
    for (let i = 1; i <= n; i++) {
      let b = (d * i) / n
      if (this.blocked(x + dx * b, y + dy * b, z + dz * b, hall)) {
        for (let k = 0; k < 4; k++) {
          const m = (a + b) / 2
          if (this.blocked(x + dx * m, y + dy * m, z + dz * m, hall)) b = m
          else a = m
        }
        return a
      }
      a = b
    }
    return a
  }
  // cp holds the eyes of the player and gets the place of the camera
  update(cp, dt, d, h, side) {
    const { S, W } = this,
      p = S.p,
      s = Math.sin(S.yaw),
      c = Math.cos(S.yaw),
      cx = Math.cos(S.pitch),
      oy = p.y + h,
      hall = !!W.house(p.x, p.z, oy),
      grow = 7.2 * dt,
      out = this.sweep(p.x, oy, p.z, c, 0, -s, side, hall)
    this.side = Math.min(out, (this.side ?? out) + grow * 0.4)
    const ox = p.x + c * this.side,
      oz = p.z - s * this.side,
      k = this.sweep(ox, oy, oz, s * cx, -Math.sin(S.pitch), c * cx, d, hall)
    S.td = Math.min(k, (S.td ?? k) + grow)
    S.close = S.td < (S.close ? 1.15 : 0.95)
    if (!S.close) cp.set(ox + s * cx * S.td, oy - Math.sin(S.pitch) * S.td + 0.1, oz + c * cx * S.td)
  }
}
