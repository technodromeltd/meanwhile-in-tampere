import * as THREE from 'three'
import { Geo, mesh, COL } from './parkkit.js'
import { key } from './keyname.js'
// What all rides of the park share that one can board: the hint, sitting down, looking round from the seat, the view from outside, getting off, and what one sees of oneself.
const { sin, cos, hypot, max, abs, round, PI, exp } = Math,
  V3 = THREE.Vector3,
  M4 = THREE.Matrix4,
  cl = (v, a, b) => (v < a ? a : v > b ? b : v)
// one's own body in front of the eye: x right, y up, the way ahead is -z, 0 is the eye. horns: the padded restraint that comes over the shoulders; else a bar across the lap
function body(horns) {
  const g = new Geo(),
    jean = [0.05, 0.075, 0.13],
    skin = [0.6, 0.37, 0.27],
    shoe = [0.5, 0.5, 0.48],
    sleeve = [0.09, 0.13, 0.2],
    blk = [0.03, 0.032, 0.035],
    yel = COL.yellow
  for (const s of [-1, 1]) {
    if (horns) {
      g.tube(
        [
          [s * 0.27, 0.06, 0.12],
          [s * 0.27, 0.02, -0.06],
          [s * 0.25, -0.12, -0.2],
          [s * 0.2, -0.32, -0.3],
          [s * 0.15, -0.52, -0.36],
          [s * 0.12, -0.6, -0.36]
        ],
        [0.05, 0.055, 0.058, 0.056, 0.05, 0.03],
        12,
        blk
      )
      g.tube(
        [
          [s * 0.21, -0.1, -0.2],
          [s * 0.16, -0.3, -0.3],
          [s * 0.11, -0.5, -0.36]
        ],
        0.014,
        6,
        yel
      )
      g.tube(
        [
          [s * 0.22, -0.3, -0.36],
          [s * 0.2, -0.33, -0.44],
          [s * 0.16, -0.42, -0.45],
          [s * 0.15, -0.46, -0.38]
        ],
        0.017,
        8,
        yel
      )
    }
    const h = horns ? [s * 0.19, -0.365, -0.45] : [s * 0.17, -0.475, -0.565]
    g.tube(
      [
        [s * 0.36, -0.52, 0.0],
        [s * 0.34, -0.56, -0.14],
        [s * 0.29, h[1] - 0.08, h[2] + 0.18]
      ],
      [0.062, 0.056, 0.05],
      10,
      sleeve
    )
    g.tube(
      [
        [s * 0.292, h[1] - 0.082, h[2] + 0.185],
        [s * 0.22, h[1] - 0.03, h[2] + 0.06],
        [h[0], h[1] + 0.005, h[2] + 0.01]
      ],
      [0.041, 0.032, 0.036],
      10,
      skin
    )
    for (let i = 0; i < 4; i++) {
      const x = h[0] + s * (0.032 - i * 0.022)
      g.tube(
        [
          [x, h[1] + 0.02, h[2] + 0.025],
          [x, h[1] + 0.034, h[2] - 0.012],
          [x, h[1] + 0.012, h[2] - 0.034],
          [x, h[1] - 0.012, h[2] - 0.03]
        ],
        [0.0115, 0.0122, 0.0112, 0.009],
        7,
        skin
      )
    }
    g.tube(
      [
        [h[0] - s * 0.045, h[1] - 0.005, h[2] + 0.03],
        [h[0] - s * 0.058, h[1] - 0.012, h[2] - 0.008]
      ],
      [0.013, 0.01],
      7,
      skin
    )
    // thighs, knees and the feet that hang free
    const q = s * 0.13
    g.tube(
      [
        [q, -0.7, 0.05],
        [q + s * 0.01, -0.67, -0.25],
        [q + s * 0.02, -0.67, -0.55],
        [q + s * 0.022, -0.71, -0.66],
        [q + s * 0.02, -0.86, -0.76],
        [q + s * 0.015, -1.05, -0.86]
      ],
      [0.098, 0.092, 0.08, 0.076, 0.062, 0.052],
      12,
      jean
    )
    g.hull([q + s * 0.02, -1.1, -0.98], [0.046, 0, 0], [0, 0.042, 0.012], [0, -0.02, 0.135], shoe)
    g.hull([q + s * 0.02, -1.148, -0.985], [0.051, 0, 0], [0, 0.014, 0], [0, -0.02, 0.145], [0.8, 0.8, 0.78])
  }
  if (horns) {
    g.box(0.2, 0.14, 0.05, 0, -0.6, -0.37, blk)
    g.box(0.06, 0.05, 0.02, 0, -0.6, -0.4, COL.red)
  } else {
    g.rod([-0.42, -0.485, -0.57], [0.42, -0.485, -0.57], 0.02, 10, COL.steel, 0, 0.02, true)
    g.tube(
      [
        [-0.09, -0.485, -0.57],
        [0.09, -0.485, -0.57]
      ],
      0.034,
      10,
      blk,
      0,
      true
    )
    for (const s of [-1, 1]) g.rod([s * 0.4, -0.485, -0.57], [s * 0.43, -0.75, -0.2], 0.016, 8, COL.steel)
  }
  return g.build()
}
const BIG = new M4().makeScale(1.75, 1.75, 1.75)
export class Own {
  constructor(P, scene) {
    this.m = {}
    for (const k of ['horns', 'lap']) {
      const m = (this.m[k] = mesh(P, body(k === 'horns'), 1, null, { shadow: false }))
      m.visible = false
      scene.add(m)
    }
  }
  // the padded restraint comes from so near that the camera would cut it open: it is drawn larger and as much farther away, which looks the same
  show(k, M) {
    for (const q in this.m) {
      const m = this.m[q]
      m.visible = q === k
      if (q === k) {
        m.setMatrixAt(0, q === 'horns' ? (this.t_ ||= new M4()).copy(M).multiply(BIG) : M)
        m.instanceMatrix.needsUpdate = true
      }
    }
  }
}
export class Rider {
  // o: name, text, near(p) = may one board from here, out [x, z, yaw], open() = it stands, wait() = seconds until it stands, go() = it starts soon, frame(M) = the eye with x right, y up, z back, mid(v) = middle for the view from outside, D its distance, body, me_ = the figure that sits there when seen from outside
  constructor(park, o) {
    Object.assign(this, { park, S: park.S, W: park.W, fov: 76, D: 13, body: 'lap', tilt: -0.12 }, o)
    this.Name = this.name[0].toUpperCase() + this.name.slice(1)
    this.me = false
    this.view = 0
    this.look3 = { x: 0, y: 0 }
    this.M = new M4()
    this.q = new THREE.Quaternion()
    this.v = new V3()
  }
  offer() {
    const S = this.S
    if (this.me)
      return this.open()
        ? { t: 'park', r: this, do: 'off', s: this.done ? 'get off' : 'get off before the start' }
        : null
    if (!this.near(S.p)) return null
    if (S.snow) return { t: 'park', r: this, do: 'shut', s: 'ask about ' + this.name }
    if (this.open()) return { t: 'park', r: this, do: 'in', s: 'ride ' + this.name }
    const w = max(1, round(this.wait()))
    return {
      t: 'park',
      r: this,
      do: 'wait',
      s: `${this.Name} ${this.many ? 'stop' : 'stops'} in ${w} second${w > 1 ? 's' : ''}`
    }
  }
  use(n) {
    const S = this.S
    if (n.do === 'shut')
      this.park.toast(
        'Closed for the season',
        'The rides of Särkänniemi stand still in winter. Press ' + key('N') + ' to change the season.',
        7000
      )
    if (n.do === 'in') {
      S.mode = 'park'
      this.park.on = this
      this.me = true
      this.done = this.ran = false
      S.cam = 0
      this.view = 0
      S.speed = S.vy = 0
      S.climb = null
      this.look3 = { x: 0, y: this.tilt }
      this.fresh = true
      this.was = null
      this.go()
      this.park.toast(this.Name, this.text + ' ' + key('V') + ' shows it from outside.', 6500)
      this.park.sound?.bell?.(0.06, [880, 1320])
    }
    if (n.do === 'off') this.leave()
  }
  leave() {
    const S = this.S,
      [x, z, a] = this.out
    this.drop()
    S.mode = 'walk'
    S.speed = S.vy = 0
    S.p.set(x, this.W.ground(x, z, this.oy ?? 1e9), z)
    S.yaw = a
    S.pitch = 0
    this.off?.()
  }
  drop() {
    this.me = false
    this.view = 0
    this.S.cam = 0
    this.park.on = null
    this.park.own?.show(null)
    this.hush?.()
  }
  cycle() {
    this.view = this.view ? 0 : 1
    this.S.cam = this.view
    this.fresh = true
    this.look3 = this.view ? { x: this.side || 0.6, y: -0.16 } : { x: 0, y: this.tilt }
  }
  tick() {
    if (!this.me) return
    if (this.me_) this.me_.renew = false
    if (!this.open()) this.ran = true
    else if (this.ran && !this.done) {
      this.done = true
      this.park.toast('The ride is over', key('E') + ' to get off, or stay seated for another round.', 6000)
    }
  }
  eye(cp, dt) {
    const S = this.S,
      l = this.look3
    if (this.fresh) {
      this.fresh = false
      this.ly = S.yaw
      this.lp = S.pitch
    }
    const a = S.yaw - this.ly
    l.x += a - round(a / (2 * PI)) * 2 * PI
    l.y = cl(l.y + S.pitch - this.lp, -1.25, 1.2)
    if (!this.view) {
      l.x = cl(l.x, -2.2, 2.2)
      this.frame(this.M)
      cp.setFromMatrixPosition(this.M)
      S.p.set(cp.x, cp.y - 1.6, cp.z)
    } else {
      this.mid(this.v)
      S.p.copy(this.v)
      const c = cos(l.y),
        D = this.D
      cp.set(this.v.x + sin(l.x) * c * D, this.v.y - sin(l.y) * D, this.v.z + cos(l.x) * c * D)
      cp.y = max(cp.y, this.W.ground(cp.x, cp.z, cp.y + 2) + 0.6)
    }
    void dt
  }
  aim(camera, dt) {
    const S = this.S,
      l = this.look3,
      q = (this.qt ||= new THREE.Quaternion()),
      e = (this.et ||= new THREE.Euler(0, 0, 0, 'YXZ'))
    if (!this.view) {
      q.setFromRotationMatrix(this.M)
      if (this.was !== 0) this.q.copy(q)
      else this.q.slerp(q, 1 - exp(-dt * 18))
      const B = (this.B ||= new M4())
      B.makeRotationFromQuaternion(this.q).setPosition(camera.position)
      this.park.own?.show(this.body, B)
      camera.quaternion.copy(this.q).multiply(q.setFromEuler(e.set(l.y, l.x, 0)))
    } else {
      camera.rotation.set(l.y, l.x, 0)
      this.park.own?.show(null)
    }
    this.was = this.view
    const f = (this.f_ ||= new V3()).set(0, 0, -1).applyQuaternion(camera.quaternion)
    S.yaw = Math.atan2(-f.x, -f.z)
    S.pitch = cl(Math.asin(cl(f.y, -1, 1)), -1.45, 1.45)
    this.ly = S.yaw
    this.lp = S.pitch
  }
}
void abs
void hypot
