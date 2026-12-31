import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { add, point, facing } from './trail.js'
import { LENGTH, ease } from './glide.js'

// A small flock draws alongside when the long strokes settle into a rhythm.
// Follow the bend ahead rather than the lateral movement of the skater.
const V = T.Vector3
function whooper() {
  const pieces = []
  function part(g, color, x = 0, y = 0, z = 0) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.translate(x, y, z)
    const rgb = new T.Color(color)
    const n = geo.attributes.position.count,
      a = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) rgb.toArray(a, 3 * i)
    geo.setAttribute('color', new T.BufferAttribute(a, 3))
    pieces.push(geo)
  }
  const ivory = '#f9f8ed',
    black = '#242638'
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  function assemble() {
    const geo = mergeGeometries(pieces.splice(0))
    const m = new T.Mesh(geo, material)
    m.castShadow = true
    return m
  }
  function oval(c, x, y, z, w, h, d) {
    part(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z)
  }
  oval(ivory, 0, 0, 0, 0.146, 0.126, 0.39)
  part(new T.ConeGeometry(0.123, 0.36, 9).rotateX(-Math.PI / 2).scale(1, 0.52, 1), ivory, 0, 0.035, -0.345)
  const neck = new T.CatmullRomCurve3([
    new V(0, 0.01, 0.23),
    new V(0, 0.025, 0.42),
    new V(0, 0.084, 0.7),
    new V(0, 0.117, 0.87)
  ])
  part(new T.TubeGeometry(neck, 10, 0.041, 8), ivory)
  oval(ivory, 0, 0.125, 0.88, 0.059, 0.067, 0.105)
  oval('#ffa609', 0, 0.12, 0.98, 0.043, 0.033, 0.08)
  oval(black, 0, 0.113, 1.055, 0.035, 0.026, 0.057)
  for (const side of [-1, 1]) {
    oval(black, side * 0.052, 0.145, 0.911, 0.011, 0.012, 0.013)
    oval(black, side * 0.062, -0.066, -0.404, 0.031, 0.023, 0.14)
  }
  const body = assemble()
  // Overlapping tapered primaries make the wing tip separate into fingers
  // on the upstroke. Two pivots let the wrist lag the shoulder.
  oval(ivory, 0.268, 0, -0.013, 0.355, 0.049, 0.218)
  const arm = assemble()
  for (let i = 0; i < 8; i++) {
    const feather = new T.SphereGeometry(1, 10, 6)
    feather.scale(0.39 - i * 0.017, 0.019, 0.053).rotateY(i * 0.095 - 0.095)
    part(feather, i % 2 ? '#f2f0e5' : ivory, 0.334 - i * 0.026, -i * 0.004, 0.12 - i * 0.044)
  }
  const hand = assemble()
  for (const k of [-1, 1]) {
    const shoulder = add(body, new T.Group(), k * 0.088, 0.057, 0.032)
    shoulder.scale.x = k
    const wing = add(shoulder, arm.clone())
    add(wing, hand.clone(), 0.497, 0, 0.014)
  }
  return body
}

export function flyAlong(parent) {
  const flock = add(parent, new T.Group())
  const bird = whooper(),
    birds = []
  for (let i = 0; i < 5; i++) birds.push(add(flock, bird.clone()))
  flock.visible = false
  let leg, age, sinceBeat, away, distance, next
  return (r, dt) => {
    if (r !== leg) {
      leg = r
      flock.visible = false
      next = 0
    }
    const dir = r.back ? -1 : 1,
      left = LENGTH - r.s
    if (!flock.visible) {
      if (r.chain < 6 || r.time < next || left < 160) return
      flock.visible = true
      age = sinceBeat = away = 0
      distance = -6
    }
    age += dt
    sinceBeat = r.chain >= 2 ? 0 : sinceBeat + dt
    if (away || sinceBeat > 5 || left < 125 || age > 26) away += dt
    distance += dt * (away ? Math.max(6, 16 - r.speed) : Math.max(0, Math.min(8, (19 - distance) * 0.5)))
    if (away > 8) {
      flock.visible = false
      next = r.time + 42
      return
    }
    const height = 2.85 + 1.6 * ease(0, 14, age) + away * away * 0.78
    const arc = 3.1 * Math.cos(age * 0.29)
    for (const [i, b] of birds.entries()) {
      const row = Math.ceil(i / 2),
        k = i % 2 ? -1 : 1
      const s = Math.min(LENGTH, r.s + distance - row * 3.1)
      const u = r.back ? LENGTH - s : s
      const beat = age * 13.4 + i * 2.35
      const strength = 1 - 0.87 * ease(0.24, 0.76, Math.sin(age * 1.14 + i * 0.7))
      b.position.copy(point(u, dir * (arc + row * k * 2.2), height + 0.14 * row + 0.08 * Math.sin(beat - 1.6)))
      b.rotation.set(-0.03 - away * 0.058, facing(u) + (r.back ? Math.PI : 0), -0.105 * Math.sin(age * 0.29), 'YXZ')
      for (const wing of b.children) {
        wing.rotation.z = wing.scale.x * (0.1 + strength * 0.67 * Math.sin(beat))
        wing.children[0].children[0].rotation.z = -0.12 + strength * 0.39 * Math.sin(beat - 1.35)
      }
    }
  }
}
