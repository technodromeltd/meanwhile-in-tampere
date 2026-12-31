import * as T from 'three'
import { DRIVE } from './glide.js'

// Sample each actual blade in world space. Only the edge touching the ice
// scribes a line. Tiny chips fly off sideways during the push and brake.
export function makeMarks(parent, blades) {
  const count = 280,
    chips = 96
  const lines = new T.BufferGeometry(),
    dust = new T.BufferGeometry()
  const tracks = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
  const xyz = new T.BufferAttribute(new Float32Array(chips * 3), 3).setUsage(T.DynamicDrawUsage)
  lines.setAttribute('position', tracks)
  dust.setAttribute('position', xyz)
  const cuts = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0xf2fcff,
      opacity: 0.72
    })
  )
  const spray = new T.Points(
    dust,
    new T.PointsMaterial({
      size: 0.029,
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      depthWrite: false
    })
  )
  for (const o of [cuts, spray]) {
    o.renderOrder = 6
    o.frustumCulled = false
    parent.add(o)
  }
  const last = [],
    active = []
  let leg,
    n = 0,
    emitted = 0
  return (r, y, dt, braking) => {
    if (r !== leg) {
      leg = r
      n = emitted = active.length = last.length = 0
      lines.setDrawRange(0, 0)
      dust.setDrawRange(0, 0)
      if (!r.speed) return
    }
    const burst = braking || r.time - r.last < DRIVE
    if (burst) emitted += dt * (braking ? 90 : r.perfect ? 54 : 31) * Math.min(1, r.speed / 4)
    for (let i = 0; i < 2; i++) {
      const blade = blades[i],
        side = i === 0 ? -1 : 1
      const p = blade.localToWorld(new T.Vector3(0, -0.026, -0.09))
      const touch = p.y - y < 0.034
      p.y = y + 0.009
      const prev = last[i]
      if (touch && prev && prev.distanceToSquared(p) > 0.001) {
        const k = (n++ % count) * 2
        tracks.setXYZ(k, prev.x, prev.y, prev.z)
        tracks.setXYZ(k + 1, p.x, p.y, p.z)
        lines.setDrawRange(0, 2 * Math.min(n, count))
        tracks.needsUpdate = true
      }
      last[i] = touch ? p : null
      if (burst && (braking || r.pushingFoot === side) && r.speed > 0.25) {
        while (emitted >= 1 && active.length < chips) {
          const velocity = new T.Vector3(
            -side * (0.4 + Math.random() * 1.9),
            0.43 + Math.random() * 1.8,
            Math.random() * 1.5
          )
          velocity.applyQuaternion(blade.getWorldQuaternion(new T.Quaternion()))
          active.push({ p: p.clone(), velocity })
          emitted--
        }
      }
    }
    let i = 0
    while (i < active.length) {
      const { p, velocity } = active[i]
      p.addScaledVector(velocity, dt)
      velocity.y -= 9.81 * dt
      if (p.y < y) {
        active.splice(i, 1)
        continue
      }
      xyz.setXYZ(i++, p.x, p.y, p.z)
    }
    dust.setDrawRange(0, active.length)
    if (active.length) xyz.needsUpdate = true
  }
}
