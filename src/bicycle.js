import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crankLength, pedalPosition, rake, steeringAxis, steeringPivot } from './cyclefit.js'

const { PI, sin, cos, abs, hypot } = Math
const rubber = 0x202126,
  alloy = 0xa2a4a6,
  amber = 0xff960c

// The street models are baked into a single draw. Reuse the painted frame,
// basket, saddle and steering assembly, replacing the baked tyres and pedals
// with working parts only on the bike the player has taken.
function splitFrame(geometry, matrix, fit) {
  const pos = geometry.attributes.position,
    index = geometry.index
  const p = new THREE.Vector3(),
    vertices = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++)
    p.fromBufferAttribute(pos, i)
      .applyMatrix4(matrix)
      .toArray(vertices, i * 3)
  const frame = [],
    fork = [],
    rearWheel = [],
    frontWheel = [],
    r = fit.radius
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const mid = (j) => (vertices[a * 3 + j] + vertices[b * 3 + j] + vertices[c * 3 + j]) / 3
    const x = abs(mid(0) - fit.x),
      y = mid(1),
      z = mid(2)
    const d = hypot(y - r, z - (z > 0 ? fit.front : fit.rear))
    if (fit.deck) {
      // The scooter already has moulded tyres and hubs. Keep the guards,
      // fork legs and footboard stationary relative to their own pivots.
      if (x < 0.041 && d < r + 0.002) (z > 0 ? frontWheel : rearWheel).push(a, b, c)
      else if (y > 0.52 || (z > 0.28 && (y < 0.405 || z > 0.355))) fork.push(a, b, c)
      else frame.push(a, b, c)
      continue
    }
    if (x < 0.026 && d < r + 0.005 && (d > r - 0.069 || x < 0.014)) continue
    if (x > 0.059 && hypot(y - fit.crank[0], z - fit.crank[1]) < 0.235) continue
    const bar = y > fit.grip[1] - 0.125 && z > 0.07
    const front = z > 0.18 && (d < r + 0.045 || z > 0.365 - rake * (y - 0.78))
    ;(bar || front ? fork : frame).push(a, b, c)
  }
  return [frame, fork, rearWheel, frontWheel]
}

// Combine small fittings by pivot, keeping the spoke count independent of
// the number of draws. All rotating hardware shares one vertex-colour material.
function parts(parent, material, build) {
  const list = []
  build((g, hex) => {
    const c = new THREE.Color(hex),
      n = g.attributes.position.count,
      rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(rgb, 3 * i)
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    list.push(g)
  })
  const m = new THREE.Mesh(mergeGeometries(list), material)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
const ring = (radius, thick) => new THREE.TorusGeometry(radius, thick, 8, 56).rotateY(PI / 2)
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z)
const axle = (r, width) => new THREE.CylinderGeometry(r, r, width, 12).rotateZ(PI / 2)

function wheel(parent, material, fit, front, tan) {
  const r = fit.radius
  const m = parts(parent, material, (add) => {
    add(ring(r - 0.021, 0.021), rubber)
    add(ring(r - 0.037, 0.012), tan ? 0xb8764a : 0x525458)
    add(ring(r - 0.048, 0.009), alloy)
    add(axle(0.026, 0.094), alloy)
    for (let i = 0; i < 32; i++) {
      const a = (2 * PI * i) / 32
      add(
        box(0.0025, r - 0.048, 0.0025)
          .translate(0, (r - 0.048) / 2, 0)
          .rotateZ(i % 2 ? 0.082 : -0.082)
          .rotateX(a),
        0x777d83
      )
    }
    for (const sign of [-1, 1]) {
      add(box(0.014, 0.032, 0.082).translate(0, sign * (r - 0.105), 0), amber)
      add(box(0.016, 0.009, 0.073).translate(0, sign * (r - 0.105), 0), 0xffda73)
    }
    add(
      box(0.009, 0.029, 0.009)
        .translate(0, 0, r - 0.061)
        .rotateX(PI / 2),
      rubber
    )
  })
  m.position.set(fit.x, r, front ? fit.front : fit.rear)
  return m
}

export function rigCycle(root, ref, b) {
  const { fit } = b,
    pivot = new THREE.Group(),
    fork = new THREE.Group()
  const axis = steeringAxis(fit, new THREE.Vector3())
  steeringPivot(fit, pivot.position)
  root.add(pivot)
  pivot.add(fork)
  fork.position.copy(pivot.position).negate()
  function hub(parent, z) {
    const group = new THREE.Group()
    group.position.set(fit.x, fit.radius, z)
    parent.add(group)
    return group
  }
  const groups = [root, fork]
  if (fit.deck) groups.push(hub(root, fit.rear), hub(fork, fit.front))
  const pool = ref.P.pools[ref.k],
    near = pool.lv[0]
  for (const source of near.ms) {
    const sets = splitFrame(source.geometry, near.mx, fit)
    for (const [j, group] of groups.entries()) {
      if (!sets[j].length) continue
      const g = source.geometry.clone().setIndex(sets[j])
      const mesh = new THREE.InstancedMesh(g, source.material, 1)
      mesh.setMatrixAt(0, near.mx)
      if (j >= 2) mesh.position.copy(group.position).negate()
      if (source.instanceColor) mesh.setColorAt(0, new THREE.Color().fromArray(pool.C, ref.i * 3))
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  const metal = fit.deck
    ? null
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.51, metalness: 0.18 })
  const rear = groups[2] || wheel(root, metal, fit, false, ref.k === 'bike1')
  const front = groups[3] || wheel(fork, metal, fit, true, ref.k === 'bike1')
  const pedal = fit.crank && drivetrain(root, metal, fit)
  return {
    draw(b) {
      pivot.quaternion.setFromAxisAngle(axis, b.steer)
      rear.rotation.x = b.wheel || 0
      front.rotation.x = b.frontWheel || 0
      if (pedal) pedal(b)
    },
    dispose() {
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        o.geometry?.dispose()
      })
      metal?.dispose()
    }
  }
}

function drivetrain(root, metal, fit) {
  const crank = parts(root, metal, (add) => {
    add(axle(0.019, 0.16), rubber)
    add(ring(0.081, 0.006).translate(-0.055, 0, 0), alloy)
    for (const s of [1, -1]) {
      add(box(0.018, crankLength, 0.026).translate(s * 0.072, (s * crankLength) / 2, 0), alloy)
      add(axle(0.012, 0.048).translate(s * 0.09, s * crankLength, 0), rubber)
    }
  })
  crank.position.set(fit.x, ...fit.crank)
  const pedals = [1, -1].map(() =>
    parts(root, metal, (add) => {
      add(box(0.094, 0.023, 0.081), rubber)
      add(box(0.072, 0.011, 0.083), amber)
    })
  )
  return (b) => {
    crank.rotation.x = b.phase * 2 * PI
    pedalPosition(b, 1, pedals[0].position)
    pedalPosition(b, -1, pedals[1].position)
  }
}
