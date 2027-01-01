import { Matrix4, Quaternion, Vector3 as V } from 'three'

// Joints of the people in the sauna: turning one in the space of the world, and limbs of two bones that reach for a point.
const a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  q = new Quaternion(),
  p = new Quaternion(),
  r = new Quaternion(),
  m1 = new Matrix4(),
  m2 = new Matrix4()
// turn a joint in the space of the world
export const twist = (j, by) => {
    j.parent.getWorldQuaternion(p)
    j.quaternion.premultiply(r.copy(p).invert().multiply(by).multiply(p))
    j.updateWorldMatrix(false, true)
  },
  aim = (j, end, target) => {
    j.getWorldPosition(a)
    end.getWorldPosition(b).sub(a).normalize()
    c.copy(target).sub(a).normalize()
    twist(j, q.setFromUnitVectors(b, c))
  }
/** an arm or a leg of two bones: its end goes to `to`, its middle joint towards `out` */
export function reach(upper, mid, end, to, out) {
  upper.getWorldPosition(c0)
  const l1 = upper.getWorldPosition(c1).distanceTo(mid.getWorldPosition(c2)),
    l2 = c2.distanceTo(end.getWorldPosition(c1))
  c3.copy(to).sub(c0)
  const len = Math.max(0.05, Math.min(l1 + l2 - 0.002, c3.length())),
    f = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
  c3.normalize()
  c4.copy(out)
    .addScaledVector(c3, -out.dot(c3))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - f * f)))
  c4.addScaledVector(c3, f).add(c0)
  c5.copy(c0).addScaledVector(c3, len)
  aim(upper, mid, c4)
  aim(mid, end, c5)
}
const [c0, c1, c2, c3, c4, c5] = Array.from({ length: 6 }, () => new V())

/** an arm of a skeleton: bone(name) gives its joints, S is 'R' or 'L'. Returns pose({ shoulder, palm, dir, face, out, curl, thumb, spread }):
 * without a shoulder the joint stays where the body has it. bend: the turns of the three joints of the thumb and of
 * every finger, in place of curl and thumb, where something has to be held exactly */
export function armOf(bone, S) {
  const upper = bone(S + '_UpperArm'),
    elbow = bone(S + '_Forearm'),
    hand = bone(S + '_Hand'),
    fingers = [0, 1, 2, 3, 4].map((i) => ['', '1', '2'].map((k) => bone(S + '_Finger' + i + k))),
    all = [upper, elbow, hand, ...fingers.flat()].filter(Boolean),
    rest = all.map((j) => [j, j.quaternion.clone()]),
    l1 = upper.getWorldPosition(new V()).distanceTo(elbow.getWorldPosition(new V())),
    l2 = elbow.getWorldPosition(new V()).distanceTo(hand.getWorldPosition(new V())),
    sign = S === 'R' ? 1 : -1,
    wrist = new V(),
    knee = new V(),
    side = new V(),
    n0 = new V(),
    n1 = new V(),
    n2 = new V(),
    want = new V(),
    own = new V()
  const flat = (x, y, out) => {
    side.copy(y).addScaledVector(x, -y.dot(x)).normalize()
    return out.makeBasis(x, side, n2.crossVectors(x, side))
  }
  const pose = ({ shoulder, palm, dir, face, out, curl = 0.9, thumb = curl, spread = 0, bend }) => {
    for (const [j, o] of rest) j.quaternion.copy(o)
    upper.parent.updateWorldMatrix(true, false)
    if (shoulder) upper.position.copy(upper.parent.worldToLocal(a.copy(shoulder)))
    upper.updateWorldMatrix(false, true)
    if (!shoulder) shoulder = upper.getWorldPosition(own)
    wrist.copy(palm).addScaledVector(dir, -0.085).addScaledVector(face, -0.022)
    e.copy(wrist).sub(shoulder)
    const len = Math.min(l1 + l2 - 0.002, e.length()),
      f = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
    e.normalize()
    knee.copy(out).addScaledVector(e, -out.dot(e)).normalize()
    knee
      .multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - f * f)))
      .addScaledVector(e, f)
      .add(shoulder)
    aim(upper, elbow, knee)
    aim(elbow, hand, wrist)
    // the hand: its own two directions now, and those wanted
    hand.getWorldPosition(a)
    fingers[2][0].getWorldPosition(n0).sub(a).normalize()
    fingers[1][0].getWorldPosition(n1).sub(fingers[4][0].getWorldPosition(b))
    want.crossVectors(dir, face).multiplyScalar(sign)
    flat(n0, n1, m1)
    flat(dir, want, m2)
    q.setFromRotationMatrix(m2.multiply(m1.transpose()))
    // a part of the turn belongs to the forearm, or the wrist is wrung like a cloth
    b.copy(wrist).sub(knee).normalize()
    const s = b.x * q.x + b.y * q.y + b.z * q.z,
      turn = 2 * Math.atan2(s, q.w)
    const roll = Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.45
    n0.copy(b)
    d.copy(dir)
    twist(elbow, q.setFromAxisAngle(n0, roll))
    hand.getWorldPosition(a)
    n0.copy(fingers[2][0].getWorldPosition(c)).sub(a).normalize()
    fingers[1][0].getWorldPosition(n1).sub(fingers[4][0].getWorldPosition(b))
    flat(n0, n1, m1)
    flat(d, want, m2)
    twist(hand, q.setFromRotationMatrix(m2.multiply(m1.transpose())))
    // fingers close round the line across the palm
    for (let i = 1; i <= 4; i++)
      fingers[i].forEach((j, k) => {
        if (!j) return
        if (!k && spread) twist(j, q.setFromAxisAngle(face, sign * spread * (i - 2.5)))
        twist(
          j,
          q.setFromAxisAngle(want, sign * (bend ? bend[i][k] : curl * [1.15, 1.45, 0.85][k] * (1 + 0.05 * (i - 2))))
        )
      })
    const [t0, t1, t2] = fingers[0]
    if (t0) twist(t0, q.setFromAxisAngle(dir, sign * (bend ? bend[0][0] : -0.55 * thumb)))
    if (t1) twist(t1, q.setFromAxisAngle(face, sign * (bend ? bend[0][1] : 0.5 * thumb)))
    if (t2) twist(t2, q.setFromAxisAngle(face, sign * (bend ? bend[0][2] : 0.55 * thumb)))
  }
  pose.reach = l1 + l2 + 0.06
  pose.upper = upper
  pose.joints = all
  return pose
}
