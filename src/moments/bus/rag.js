import { DataUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { chest, person, JOINTS } from './body.js'

// From the falling balls of body.js to the figure that one sees. A figure is moved by one line of the picture of movements
// (people3d.js); each faller borrows a line of his own. He starts in the very pose he stood or sat in, every limb turns with its
// bone, and afterwards he gets up: over a squat and back into the pose of an animation.
const BALL = {
  // bone of the skeleton, and how far from its joint the ball is
  head: ['Head', 0, 0.09, 0.02],
  neck: ['Neck', 0, 0, 0],
  lsh: ['L_UpperArm', 0, 0, 0],
  rsh: ['R_UpperArm', 0, 0, 0],
  lel: ['L_Forearm', 0, 0, 0],
  rel: ['R_Forearm', 0, 0, 0],
  lha: ['L_Hand', 0, 0, 0],
  rha: ['R_Hand', 0, 0, 0],
  belly: ['Spine1', 0, 0, 0.03],
  lhip: ['L_Thigh', 0, 0, 0],
  rhip: ['R_Thigh', 0, 0, 0],
  lkn: ['L_Calf', 0, 0, 0],
  rkn: ['R_Calf', 0, 0, 0],
  lft: ['L_Foot', 0, 0, 0],
  rft: ['R_Foot', 0, 0, 0]
}
const J = Object.fromEntries(JOINTS.map((k, i) => [k, i]))
// the limbs: [name, from, to, hangs on]
const LIMBS = [
  ['head', 'neck', 'head', 'chest'],
  ['larm', 'lsh', 'lel', 'chest'],
  ['lfore', 'lel', 'lha', 'larm'],
  ['rarm', 'rsh', 'rel', 'chest'],
  ['rfore', 'rel', 'rha', 'rarm'],
  ['lthigh', 'lhip', 'lkn', 'hips'],
  ['lcalf', 'lkn', 'lft', 'lthigh'],
  ['rthigh', 'rhip', 'rkn', 'hips'],
  ['rcalf', 'rkn', 'rft', 'rthigh']
]
const SEG = ['hips', 'chest', ...LIMBS.map((l) => l[0])]
const limbOf = (n) =>
  /^(|Pelvis|Spine)$/.test(n)
    ? 'hips'
    : /^Head$/.test(n)
      ? 'head'
      : /^L_(Forearm|Hand|Finger)/.test(n)
        ? 'lfore'
        : /^R_(Forearm|Hand|Finger)/.test(n)
          ? 'rfore'
          : { L_UpperArm: 'larm', R_UpperArm: 'rarm', L_Thigh: 'lthigh', R_Thigh: 'rthigh' }[n] ||
            (/^L_(Calf|Foot|Toe)/.test(n) ? 'lcalf' : /^R_(Calf|Foot|Toe)/.test(n) ? 'rcalf' : 'chest')

/** the skeleton of men or women: places of its bones in the standing figure, who hangs on whom */
export function skeleton(F, g) {
  const all = (F.bones_ ||= {})
  if (all[g]) return all[g]
  const N = F.N3?.[g]
  if (!N) return null
  const names = F.an.bones,
    at = names.map((n) => N.findIndex((q) => q.name === n)),
    parent = names.map(() => -1)
  N.forEach((n, i) =>
    (n.children || []).forEach((k) => {
      const b = at.indexOf(k)
      if (b >= 0) parent[b] = at.indexOf(i)
    })
  )
  const bind = at.map((i) => new Vector3().setFromMatrixPosition(N[i].w)),
    order = []
  while (order.length < names.length) {
    const was = order.length
    names.forEach((_, i) => !order.includes(i) && (parent[i] < 0 || order.includes(parent[i])) && order.push(i))
    if (order.length === was) return null
  }
  const short = names.map((n) => n.replace(/^Bip01_?/, ''))
  return (all[g] = {
    n: names.length,
    bind,
    parent,
    order,
    seg: short.map((n) => SEG.indexOf(limbOf(n))),
    bone: Object.fromEntries(short.map((n, i) => [n, i]))
  })
}
const un = DataUtils.fromHalfFloat,
  half = DataUtils.toHalfFloat
/** the matrix of bone b in line row */
export function bone(F, row, b, m) {
  const H = F.half,
    o = row * F.an.width * 4 + b * 12,
    v = (i) => un(H[o + i])
  return m.set(v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7), v(8), v(9), v(10), v(11), 0, 0, 0, 1)
}
const A = new Matrix4(),
  B = new Matrix4(),
  I = new Matrix4(),
  X = new Vector3(),
  Y = new Vector3(),
  Z = new Vector3(),
  V = new Vector3(),
  P = new Vector3(),
  Q = new Quaternion(),
  ONE = new Vector3(1, 1, 1),
  turn = (m, q) => {
    // the turn in a matrix, whatever its size
    const e = m.elements
    X.set(e[0], e[1], e[2]).normalize()
    Y.set(e[4], e[5], e[6]).normalize()
    Z.crossVectors(X, Y).normalize()
    Y.crossVectors(Z, X)
    return q.setFromRotationMatrix(B.makeBasis(X, Y, Z))
  },
  ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export class Rag {
  /** c: a passenger whose matrix c.L and line c.e_[0][0] are those of the last picture. v: [x, y, z] his speed on board */
  constructor(F, c, W, line, v = [0, 0, 0]) {
    const K = (this.K = skeleton(F, c.av.g))
    Object.assign(this, { F, c, W, line, up: null, age: 0, calm: 0 })
    const row = Math.round(c.e_[0][0])
    this.size = c.s
    A.fromArray(c.L)
    this.B0 = Array.from({ length: K.n }, (_, b) => new Matrix4().multiplyMatrices(A, bone(F, row, b, I)))
    const at = {}
    for (const k in BALL) {
      const [n, x, y, z] = BALL[k],
        b = K.bone[n]
      at[k] = V.copy(K.bind[b])
        .add(P.set(x, y, z))
        .applyMatrix4(this.B0[b])
        .toArray()
    }
    this.b = person(W, at, at, { data: c })
    if (!this.b) return
    this.b.wave = c.seed * 9
    W.push(this.b, ...v)
    this.q0 = SEG.map(() => new Quaternion())
    this.q = SEG.map(() => new Quaternion())
    this.p0 = SEG.map(() => new Vector3())
    this.p = SEG.map(() => new Vector3())
    this.dir = LIMBS.map(() => new Vector3())
    this.M = SEG.map(() => new Matrix4())
    this.frame(this.q0, this.p0)
    LIMBS.forEach(([, a, b], i) => {
      this.along(this.dir[i], a, b)
      this.ball(a, this.p0[i + 2])
    })
    this.Q0 = this.P0 = null
  }
  ball(k, v) {
    const i = this.b.at[J[k]],
      W = this.W
    return v.set(W.x[i], W.y[i], W.z[i])
  }
  along(v, a, b) {
    this.ball(b, v)
    return v.sub(this.ball(a, P)).normalize()
  }
  // chest and hips: three points each make a frame
  frame(q, p) {
    const [l, u, f] = chest(this.W, this.b)
    q[1].setFromRotationMatrix(B.makeBasis(X.fromArray(l), Y.fromArray(u), Z.fromArray(f)))
    this.ball('belly', p[1])
    this.ball('lhip', X)
    this.ball('rhip', Y)
    p[0].addVectors(X, Y).multiplyScalar(0.5)
    Y.subVectors(p[1], p[0]).normalize()
    X.sub(this.ball('rhip', V)).normalize()
    Z.crossVectors(X, Y).normalize()
    X.crossVectors(Y, Z)
    q[0].setFromRotationMatrix(B.makeBasis(X, Y, Z))
  }
  /** where every limb is now, compared with how he began */
  read() {
    const { q, p, q0, p0 } = this
    this.frame(q, p)
    for (const i of [0, 1]) q[i].multiply(Q.copy(q0[i]).invert())
    LIMBS.forEach(([, a, b, on], i) => {
      const s = i + 2,
        from = q[SEG.indexOf(on)]
      this.along(V, a, b)
      X.copy(this.dir[i]).applyQuaternion(from)
      q[s].setFromUnitVectors(X, V).multiply(from)
      this.ball(a, p[s])
    })
    for (let s = 0; s < SEG.length; s++) {
      this.M[s].compose(p[s], q[s], ONE)
      this.M[s].multiply(B.makeTranslation(-p0[s].x, -p0[s].y, -p0[s].z))
    }
  }
  get middle() {
    return this.p[0]
  }
  /** how fast he still moves, in m/s */
  get speed() {
    const v = this.W.speed(this.b, [0, 0, 0])
    return Math.hypot(...v)
  }
  /** a: the matrix of his figure (c.L or its twin in the street): the line is written for it */
  write(a) {
    const { F, K, line } = this,
      H = F.half,
      w = F.an.width * 4
    I.copy(a).invert()
    let n = line * w
    for (let b = 0; b < K.n; b++) {
      if (this.up) A.multiplyMatrices(I, this.now[b])
      else A.multiplyMatrices(I, this.M[K.seg[b]]).multiply(this.B0[b])
      const e = A.elements
      for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) H[n++] = half(e[k * 4 + j])
    }
    const e = this.c.e_[0]
    e[0] = e[1] = line
    e[2] = e[3] = 0
  }
  /** which way he looks, for a figure that stands: the angle that riders.js uses */
  get face() {
    const [, u, f] = chest(this.W, this.b),
      flat = Math.hypot(f[0], f[2]) > 0.5,
      s = flat ? 1 : f[1] > 0 ? -1 : 1, // on his back his head points away from where he will look
      d = flat ? f : u
    return Math.atan2(-d[0] * s, -d[2] * s)
  }
  /** gets up. steps: [[line of a pose, matrix of the figure, seconds], …] */
  rise(steps) {
    this.up = { steps: [...steps], t: 0 }
    this.now = this.K.bind.map(() => new Matrix4())
    this.pose(this.K.bind.map((_, b) => A.multiplyMatrices(this.M[this.K.seg[b]], this.B0[b]).clone()))
    this.aim()
  }
  pose(m) {
    // places and turns of all bones
    this.P0 = m.map((q, b) => this.K.bind[b].clone().applyMatrix4(q))
    this.Q0 = m.map((q) => turn(q, new Quaternion()))
  }
  aim() {
    const [row, mat] = this.up.steps[0]
    const m = this.K.bind.map((_, b) => new Matrix4().multiplyMatrices(mat, bone(this.F, row, b, I)))
    this.P1 = m.map((q, b) => this.K.bind[b].clone().applyMatrix4(q))
    this.Q1 = m.map((q) => turn(q, new Quaternion()))
  }
  /** true when he stands */
  rising(dt) {
    const u = this.up,
      K = this.K
    u.t += dt / u.steps[0][2]
    const t = ease(u.t),
      q = (this.qn ||= K.bind.map(() => new Quaternion())),
      p = (this.pn ||= K.bind.map(() => new Vector3()))
    for (const b of K.order) {
      q[b].slerpQuaternions(this.Q0[b], this.Q1[b], t)
      const a = K.parent[b]
      if (a < 0) p[b].lerpVectors(this.P0[b], this.P1[b], t)
      else p[b].subVectors(K.bind[b], K.bind[a]).multiplyScalar(this.size).applyQuaternion(q[a]).add(p[a])
      this.now[b]
        .compose(p[b], q[b], V.setScalar(this.size))
        .multiply(B.makeTranslation(-K.bind[b].x, -K.bind[b].y, -K.bind[b].z))
    }
    if (u.t < 1) return false
    u.steps.shift()
    u.t = 0
    if (!u.steps.length) return true
    this.P0 = p.map((v) => v.clone())
    this.Q0 = q.map((v) => v.clone())
    this.aim()
    return false
  }
}
