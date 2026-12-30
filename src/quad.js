import { Euler, Quaternion, Vector3 } from 'three'

// X quad in Three's local frame: nose -Z, thrust +Y. Motor order is
// front left, front right, rear left, rear right. Diagonals spin together.
const rad = Math.PI / 180,
  g = 9.81,
  mass = 0.62,
  arm = 0.085
const maxForce = (5 * mass * g) / 4,
  reaction = 0.015
const I = new Vector3(0.0026, 0.0042, 0.0026)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

export class Quad {
  constructor(yaw, tilt) {
    this.euler = new Euler(0, yaw, 0, 'YXZ')
    this.body = new Quaternion().setFromEuler(this.euler)
    this.delta = new Quaternion()
    this.local = new Vector3()
    this.omega = new Vector3()
    this.gyro = new Vector3()
    this.motors = new Float64Array(4).fill(Math.sqrt(1 / 5))
    this.force = new Float64Array(4)
    this.mx = this.my = 0
    this.thrust = 1
    this.tilt = tilt
  }

  get rpmPercent() {
    const m = this.motors
    return Math.round(25 * (m[0] + m[1] + m[2] + m[3]))
  }

  // Rate feedback produces body torques. Keep differential authority near
  // idle and full throttle by shifting the common motor command first.
  mix(x, y, z, collective, h) {
    const w = this.omega,
      gyro = this.gyro.copy(w).multiply(I)
    gyro.crossVectors(w, gyro)
    const pitch = (I.x * 32 * (x - w.x) + gyro.x) / (4 * arm)
    const yaw = (I.y * 24 * (y - w.y) + gyro.y) / (4 * reaction)
    const roll = (I.z * 32 * (z - w.z) + gyro.z) / (4 * arm)
    const f = this.force
    f[0] = pitch + yaw - roll
    f[1] = pitch - yaw + roll
    f[2] = -pitch - yaw - roll
    f[3] = -pitch + yaw + roll
    const lo = Math.min(f[0], f[1], f[2], f[3]),
      hi = Math.max(f[0], f[1], f[2], f[3])
    const scale = maxForce / Math.max(maxForce, hi - lo)
    const base = clamp((collective * mass * g) / 4, -lo * scale, maxForce - hi * scale)
    for (let i = 0; i < 4; i++) {
      const target = Math.sqrt(Math.max(0, base + scale * f[i]) / maxForce)
      const speed = this.motors[i]
      // Rotor speed lags the ESC. Thrust is proportional to squared speed.
      this.motors[i] += (target - speed) * (1 - Math.exp(-h / (target > speed ? 0.022 : 0.016)))
      f[i] = maxForce * this.motors[i] ** 2
    }
    this.thrust = (f[0] + f[1] + f[2] + f[3]) / (mass * g)
    w.x += (((f[0] + f[1] - f[2] - f[3]) * arm - gyro.x) * h) / I.x
    w.y += (((f[0] - f[1] - f[2] + f[3]) * reaction - gyro.y) * h) / I.y
    w.z += (((f[1] + f[3] - f[0] - f[2]) * arm - gyro.z) * h) / I.z
    const speed = w.length()
    if (speed > 1e-8) {
      this.delta.setFromAxisAngle(this.local.copy(w).divideScalar(speed), speed * h)
      this.body.multiply(this.delta).normalize()
    }
  }

  fly(d, S, cmd, n, h) {
    // Spring-centred inputs balance weight at level attitude only. On a
    // keyboard leave room to feather thrust with short taps or boost.
    const { up, boost, analog } = cmd
    const rate = (analog ? 600 : boost ? 540 : 225) * rad
    const yaw = (analog ? 360 : boost ? 290 : 135) * rad
    const collective = up < 0 ? (1 + up) ** 2 : analog ? 1 + up + 3 * up * up : 1 + (boost ? 4 : 1.5) * up
    const response = 1 - Math.exp(-30 * h)
    for (let i = 0; i < n; i++) {
      // Feed pointer movement through the same controller as the sticks.
      const dx = clamp(this.mx * response, -yaw * h, yaw * h)
      const dy = clamp(this.my * response, -rate * h, rate * h)
      this.mx -= dx
      this.my -= dy
      this.mix(
        clamp(-cmd.f * rate + dy / h, -rate, rate),
        clamp((cmd.yaw || 0) * yaw + dx / h, -yaw, yaw),
        -cmd.r * rate,
        collective,
        h
      )

      // More air resistance through the rotor disk than edge-on. There is
      // no horizontal velocity target, yaw correction or levelling torque.
      const a = this.local.set(d.vx, d.vy, d.vz).applyQuaternion(this.delta.copy(this.body).conjugate())
      a.x *= -0.07 - 0.012 * Math.abs(a.x)
      a.z *= -0.06 - 0.009 * Math.abs(a.z)
      a.y = this.thrust * g - a.y * (0.13 + 0.036 * Math.abs(a.y))
      a.applyQuaternion(this.body)
      d.vx += a.x * h
      d.vy += (a.y - g) * h
      d.vz += a.z * h
      d.move(S.p, h)
    }
    this.delta.setFromAxisAngle(this.local.set(1, 0, 0), this.tilt * rad).premultiply(this.body)
    this.euler.setFromQuaternion(this.delta, 'YXZ')
    d.yaw = S.yaw = this.euler.y
    S.pitch = this.euler.x
    d.bank = this.euler.z
    d.load = Math.sqrt(this.thrust) - 1
  }
}
