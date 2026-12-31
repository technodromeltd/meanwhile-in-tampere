import { Euler, Quaternion, Vector3 } from 'three'
// The camera leaves a place upwards and comes down into the next one. It works on the picture only: whoever plays stands where they stand.
const TOP = 320, // metres over the place
  DOWN = -0.7, // how steeply it looks down from there, radians
  clamp = (v) => Math.max(0, Math.min(1, v)),
  soft = (t) => t * t * (3 - 2 * t)
/** Shares of the way done at time t (0..1): [along the ground, height, turn]. Going up, height comes first; coming down, last. */
export const pace = (t, up) => {
  t = clamp(t)
  return up
    ? [t ** 3, soft(t) ** 1.2, soft(clamp(t * 1.3))]
    : [1 - (1 - t) ** 4, soft(t ** 0.85), soft(clamp(t * 1.25 - 0.25))]
}
export class Swoop {
  constructor(camera, ground) {
    this.cam = camera
    this.ground = ground
    this.calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    this.a = { p: new Vector3(), q: new Quaternion() }
    this.b = { p: new Vector3(), q: new Quaternion() }
    this.live = { p: new Vector3(), q: new Quaternion() }
    this.on = null
  }
  // above a place, looking along the way (yaw)
  over(o, x, z, yaw) {
    o.p.set(x + Math.sin(yaw) * TOP * 1.1, this.ground(x, z) + TOP, z + Math.cos(yaw) * TOP * 1.1)
    o.q.setFromEuler(new Euler(DOWN, yaw, 0, 'YXZ'))
  }
  here(o) {
    o.p.copy(this.cam.position)
    o.q.copy(this.cam.quaternion)
  }
  /** Up from where the camera is; it stays there until down() or stop(). Gives the time it takes, in ms. */
  up(x, z, yaw, s = 0.95) {
    if (this.calm?.matches) return 0
    this.here(this.a)
    this.over(this.b, x, z, yaw)
    Object.assign(this, { on: 'up', t: 0, s, wait: false })
    return s * 1000
  }
  /** Down to the eye of the player, from above the place or (without a place) from where the camera is. With wait it hangs there until go(). */
  down(x, z, yaw, s = 2, wait = false) {
    if (this.calm?.matches) return this.stop()
    x === undefined ? this.here(this.a) : this.over(this.a, x, z, yaw)
    Object.assign(this, { on: 'down', t: 0, s, wait })
  }
  go() {
    this.wait = false
  }
  stop() {
    this.on = null
  }
  // after the camera of the game was set for this picture
  update(dt) {
    if (!this.on) return
    const c = this.cam,
      up = this.on === 'up'
    if (!this.wait) this.t += Math.min(dt, 0.05) / this.s
    this.here(this.live)
    const [g, h, r] = pace(this.t, up),
      a = this.a,
      b = up ? this.b : this.live
    c.position.set(a.p.x + (b.p.x - a.p.x) * g, a.p.y + (b.p.y - a.p.y) * h, a.p.z + (b.p.z - a.p.z) * g)
    c.quaternion.slerpQuaternions(a.q, b.q, r)
    if (!up && this.t >= 1) this.on = null
  }
}
