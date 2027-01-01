import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { mat4 } from '../../vehicles3d.js'
import { clamp, wrap } from './rules.js'

// The eye of the bus shift: the driver's seat, where the head follows the bus and turns to the door at a stop, the place behind the bus,
// a place beside the open doors, and the one look back along the bus at somebody who runs for it.
const ease = (r, dt) => 1 - Math.exp(-r * dt),
  smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10)
export class View {
  constructor(ctx) {
    this.ctx = ctx
    this.p = new Vector3()
    this.q = new Quaternion()
    this.p2 = new Vector3()
    this.q2 = new Quaternion()
    this.e = new Euler(0, 0, 0, 'YXZ')
    this.reset()
  }
  reset() {
    this.side = 0 // 0 behind the bus, 1 beside the doors
    this.at = null // the place beside the doors, or of the look back: [metres to the right, metres back]
    this.held = false
    this.lag = 0
    this.far = 1
    this.right = 0
    this.cy = this.ctx.S.car?.y || 0
    this.punch = 0
    this.vp = this.pitch = this.vr = this.roll = 0
    this.out = 0
    this.was = this.fix = null
    this.room = false // the eye is under the roof at the back of the saloon
    this.tour = null // seconds of the walk through the saloon at the end
    if (this.cut) this.ctx.S.cam = this.cut.cam
    this.cut = null // { who, t }: a look from the street at somebody who leaves through a window
  }
  spot(x, z, y, a = this.ctx.S.car.a) {
    const c = this.ctx.S.car,
      s = Math.sin(a),
      q = Math.cos(a)
    return [c.x + x * q + z * s, y, c.z - x * s + z * q]
  }
  /** the street sees him come: from the side he leaves by, a little ahead. False if there is no room for that */
  street_(who, t = 1.5) {
    const { S, dv, W } = this.ctx,
      c = S.car,
      x = who.m[12],
      z = who.m[14],
      s = Math.sin(c.a),
      q = Math.cos(c.a),
      u = (x - c.x) * q - (z - c.z) * s,
      w = (x - c.x) * s + (z - c.z) * q,
      side = Math.abs(u) > 0.9 ? Math.sign(u) : 1
    // what stands in the way is known to the camera behind the car only once it has run
    dv.behind(c.x, c.z, c.y)
    dv.hall = !!W.house(c.x, c.z, c.y + 1)
    for (const [a, b] of [
      [4.6, -5.5],
      [3.6, -7],
      [4.2, 5],
      [3, -3]
    ]) {
      const [X, , Z] = this.spot(side * (1.2 + a), w + b, 0),
        Y = W.ground(X, Z, c.y + 1) + 1.25
      if (Math.abs(Y - c.y) > 3 || [0.25, 0.5, 0.75, 1].some((k) => dv.wall(x + (X - x) * k, Y, z + (Z - z) * k, 2)))
        continue
      this.cut = { who, t, at: [X, Y, Z], cam: S.cam }
      S.cam = 1
      return true
    }
    return false
  }
  /** seconds of the clock on the wall, not of slow motion */
  tick(dt) {
    if (!this.cut || (this.cut.t -= dt) > 0) return
    this.ctx.S.cam = this.cut.cam
    this.cut = null
  }
  // the first of these places with no post between it and what is to be seen
  clear(spots, [tu, tw], h, a) {
    const { S, solids } = this.ctx,
      open = ([u, w]) => {
        for (let t = 0; t < 0.9; t += 0.03) {
          const [x, y, z] = this.spot(u + (tu - u) * t, w + (tw - w) * t, S.car.y + h - t * 0.5, a)
          if (solids.within(x, z, y, 0.4, 0.3)) return false
        }
        return true
      }
    return spots.find(open) || spots[0]
  }
  /** a knock: the head nods, the picture jumps a little. 0..1 */
  kick(v) {
    this.vp += v * 1.1
    this.punch = Math.max(this.punch, v)
  }
  /** o: { open, last, door (somebody is at it), ahead, right (pull of the bus, m/s²), stand } */
  update(cam, dt, o) {
    const { S, W, dv } = this.ctx,
      c = S.car,
      s = Math.sin(c.a),
      q = Math.cos(c.a)
    let fov
    // the neck is a soft spring: it follows braking and bends, and comes back
    const to = clamp(-o.ahead * 0.012, -0.05, 0.07)
    this.vp += ((to - this.pitch) * 60 - this.vp * 9) * dt
    this.pitch += this.vp * dt
    this.vr += ((clamp(-o.right * 0.011, -0.05, 0.05) - this.roll) * 40 - this.vr * 9) * dt
    this.roll += this.vr * dt
    this.punch *= Math.exp(-dt * 8)
    const mode = this.cut
      ? 'cut'
      : this.held
        ? 'held'
        : this.tour !== null
          ? 'tour'
          : S.cam
            ? 'out'
            : this.room
              ? 'room'
              : 'seat'
    if (this.was !== mode) {
      this.was = mode
      this.side = o.open ? 1 : 0
      this.at = mode === 'held' ? this.at : null
      cam.fov = { seat: 62, out: 58, held: 34, room: 78, tour: 66, cut: 46 }[mode]
      cam.updateProjectionMatrix()
    }
    if (mode === 'cut') {
      const { who, at } = this.cut
      this.p.fromArray(at)
      this.p2.set(who.m[12], who.m[13] + 0.95, who.m[14])
      if (this.was_ !== this.cut) this.aim = this.p2.clone()
      this.was_ = this.cut
      this.aim.lerp(this.p2, ease(9, dt))
      this.q.setFromEuler(
        this.e.set(
          Math.atan2(this.aim.y - this.p.y, Math.hypot(this.aim.x - this.p.x, this.aim.z - this.p.z)),
          Math.atan2(this.p.x - this.aim.x, this.p.z - this.aim.z),
          0.03,
          'YXZ'
        )
      )
      fov = 46
    } else if (mode === 'seat') {
      dv.seat.eye(this.p)
      // at a stop the driver looks at those who come in
      if (o.open && S.idle > 0.9) {
        S.yaw += wrap(c.a - (o.door ? (cam.aspect < 1 ? 1.12 : 0.86) : 0.1) - S.yaw) * ease(o.door ? 3.4 : 2.6, dt)
        S.pitch += ((o.door ? 0.03 : -0.13) - S.pitch) * ease(3, dt)
      }
      const fwd = clamp(-o.ahead * 0.014, -0.05, 0.08)
      this.p.x -= s * fwd + q * clamp(o.right, -4, 4) * 0.012
      this.p.z -= q * fwd - s * clamp(o.right, -4, 4) * 0.012
      this.p.y -= Math.abs(this.pitch) * 0.25
      this.q.setFromEuler(this.e.set(S.pitch - this.pitch + this.shiver(), S.yaw, (c.r || 0) * 0.8 + this.roll, 'YXZ'))
      fov = 62 + Math.min(9, Math.abs(S.v) * 0.7)
    } else if (mode === 'room' || mode === 'tour') {
      dv.seat.eye(this.p)
      const M = (this.bus ||= new Matrix4())
      mat4(M.elements, c.x, c.y, c.z, c.a, c.p || 0, c.r || 0)
      if (mode === 'room') {
        // a camera on a bendy arm: it lags behind every jolt
        this.p.set(-0.08 - this.roll * 1.6, 2.12 - Math.abs(this.pitch) * 0.8, 1.75 - this.pitch * 2.2).applyMatrix4(M)
        this.q.setFromEuler(
          this.e.set(S.pitch - this.pitch + this.shiver() * 1.6, S.yaw, (c.r || 0) + this.roll * 1.5, 'YXZ')
        )
        fov = 78
      } else {
        const t = smooth(clamp((this.tour += dt) / 5, 0, 1))
        // backwards through the aisle: first what lies on the floor, in the end the whole saloon
        this.p.set(0.1 * Math.sin(t * 5), 1.6 + 0.5 * t, 2.2 - 6.5 * t).applyMatrix4(M)
        this.q.setFromEuler(this.e.set(-0.62 + 0.24 * t, c.a + Math.PI + 0.3 * Math.sin(t * 6.28), 0, 'YXZ'))
        fov = 66
      }
    } else if (mode === 'held') {
      dv.seat.eye(this.p)
      const k = (this.out += dt)
      const [x, y, z] =
        this.fix ||
        this.spot(this.at[0], this.at[1] - Math.min(k, 9) * 0.05, c.y + 2.45 - Math.min(0.9, k * 0.13), this.street)
      this.p.set(x, Math.max(y, W.ground(x, z, c.y + 1) + 0.9), z)
      const [tx, ty, tz] = o.look || this.spot(2.2, 8, c.y + 1.2, this.street)
      // it breathes: nobody knows yet how this ends
      this.p.y += Math.sin(k * 1.9) * 0.012
      this.aim ||= new Vector3(tx, ty, tz)
      this.aim.lerp(this.p2.set(tx, ty, tz), ease(5, dt))
      this.q.setFromEuler(
        this.e.set(
          Math.atan2(this.aim.y - this.p.y, Math.hypot(this.aim.x - this.p.x, this.aim.z - this.p.z)) + this.shiver(),
          Math.atan2(this.p.x - this.aim.x, this.p.z - this.aim.z),
          Math.sin(k * 1.3) * 0.004,
          'YXZ'
        )
      )
      // a long lens: first a small figure far down the street, in the end somebody at the door
      fov = clamp(114.6 * Math.atan(1.9 / (0.34 + Math.min(0.3, k * 0.045)) / 2 / this.p.distanceTo(this.aim)), 6, 46)
      if (k <= dt) cam.fov = fov - 0.1
      fov = this.wide = Math.max(fov, this.wide || 0)
    } else {
      dv.seat.eye(this.p)
      dv.chase(this.p, dt)
      // low behind the bus and a little to the left: one sees the street, the side with its windows, and the bend comes late
      this.lag += (clamp(-S.steer * 2.2, -1, 1) - this.lag) * ease(1.5, dt)
      this.right = clamp(this.right + (o.near ? dt / 1.5 : -dt / 2.2), 0, 1)
      const tilt = clamp(S.pitch + 0.19, -0.9, 0.12),
        yq = Math.cos(S.yaw),
        ys = Math.sin(S.yaw),
        // on the left while it drives; on the side of the doors when a stop is near, so that the eye never goes through the bus
        u = (-2.7 - this.lag * 0.8) * (1 - smooth(this.right)) + 2.9 * smooth(this.right),
        D = 12.8 + Math.min(1.6, Math.abs(S.v) * 0.12),
        from = (t) => [
          c.x + (ys * D * Math.cos(tilt) + u * yq) * t,
          this.cy + 2.35 - Math.sin(tilt) * D * t,
          c.z + (yq * D * Math.cos(tilt) - u * ys) * t
        ]
      this.cy += (c.y - this.cy) * ease(Math.abs(c.y - this.cy) > 1 ? 30 : 7, dt)
      // as far back as nothing stands in the way; over the roof where it is narrow
      let t = 1
      while (t > 0.3 && [1, 0.85, 0.7].some((k) => dv.wall(...from(t * Math.max(k, 0.3)), 2))) t -= 0.1
      this.far += (t - this.far) * ease(t < this.far ? 9 : 1.6, dt)
      const [X, Y, Z] = from(this.far),
        g = W.ground(X, Z, c.y + 1) + 0.7
      this.p.set(X, Math.max(Y + (1 - this.far) * 4.5, g), Z)
      this.q.setFromEuler(
        this.e.set(
          tilt - 0.03 - (1 - this.far) * 0.35 - this.pitch * 0.35 + this.shiver(),
          S.yaw - 0.13 * this.far * (1 - 2 * smooth(this.right)),
          (c.r || 0) * 0.35 - this.lag * 0.02,
          'YXZ'
        )
      )
      fov = 58 + Math.min(14, Math.abs(S.v) * 1.05)
      this.side = clamp(this.side + (o.open ? dt / 1.15 : -dt / 0.9), 0, 1)
      if (this.side > 0) {
        this.at ||= o.last
          ? this.clear(
              [
                [2.7, -12.5],
                [1.9, -12],
                [3.4, -10.5],
                [1.2, -13]
              ],
              [1.8, -3.6],
              2.2
            )
          : this.clear(
              [
                [5.2, -10.6],
                [5.9, -11],
                [6.6, -8.6],
                [4.6, -12.2],
                [7.2, -6.5],
                [3.6, -11.5]
              ],
              [1.8, -3.6],
              2
            )
        const [u2, w] = this.at,
          [X, Y, Z] = this.spot(u2, w, c.y + 1.95),
          g = W.ground(X, Z, c.y + 1) + 0.6,
          [px, , pz] = this.spot(1.5, -3.9, 0)
        this.p2.set(X, Math.max(Y, g), Z)
        this.q2.setFromEuler(
          this.e.set(
            Math.atan2(c.y + 1.4 - this.p2.y, Math.hypot(px - X, pz - Z)),
            Math.atan2(X - px, Z - pz),
            0,
            'YXZ'
          )
        )
        const t = smooth(this.side)
        this.p.lerp(this.p2, t)
        // round the corner of the bus with some room, not along its side
        const out = Math.sin(t * Math.PI) * 3.2
        this.p.x += q * out
        this.p.z -= s * out
        this.q.slerp(this.q2, t)
        fov += (50 - fov) * t
      } else this.at = null
    }
    cam.position.copy(this.p)
    cam.quaternion.copy(this.q)
    if (Math.abs(cam.fov - fov) > 0.02) {
      cam.fov += (fov - cam.fov) * ease(4, dt)
      cam.updateProjectionMatrix()
    }
    return true
  }
  shiver() {
    const k = this.punch
    return k < 0.01 ? 0 : Math.sin(this.ctx.S.time * 47) * 0.012 * k
  }
  /** the bus leaves, the eye stays where it is */
  stay() {
    this.fix = [this.p.x, this.p.y, this.p.z]
  }
  /** the look back along the bus */
  hold(on, street, u = 2.95) {
    // along the street: the bus itself may stand crooked
    this.street = street
    this.held = on
    this.out = 0
    this.aim = null
    this.wide = 0
    this.fix = null
    if (on)
      this.at = this.clear(
        [
          [u, -8.7],
          [u + 0.5, -8.9],
          [u - 0.5, -9],
          [u + 1.1, -8.2]
        ],
        [2.6, 6],
        1.5,
        street
      )
  }
}
