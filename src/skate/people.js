import * as T from 'three'
import { fitMap } from './textiles.js'
import { packedModels } from '../packed.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { mesh, box, add, surface } from './trail.js'
import { BEAT, DRIVE, clamp, ease } from './glide.js'

const V = T.Vector3,
  Q = T.Quaternion
const loader = packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))
const cache = new Map()
const cap = (p, w, h, d, m, x, y, z) => mesh(p, new RoundedBoxGeometry(w, h, d, 3, 0.04), m, x, y, z)
const along = (v, angle) => new Q().setFromAxisAngle(v, angle)
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1)

async function person(name, color, skates, seated = false) {
  if (!cache.has(name)) {
    const model = loader.loadAsync(import.meta.env.BASE_URL + 'photo/models/people/' + name + '.glb')
    cache.set(name, model)
    model.catch(() => cache.delete(name)) // let a subsequent visit retry an interrupted request
  }
  const template = await cache.get(name),
    group = new T.Group(),
    body = clone(template.scene)
  group.add(body)
  body.getObjectByName('LOD1').visible = body.getObjectByName('LOD2').visible = false
  const skin = body.getObjectByName('LOD0')
  if (seated) {
    fitMap(skin.material.map, 1024)
    fitMap(skin.material.normalMap, 512)
  }
  skin.castShadow = skin.receiveShadow = true
  skin.frustumCulled = false
  const joints = {}
  body.updateMatrixWorld(true)
  body.traverse((b) => {
    if (!b.name.startsWith('Bip01')) return
    const key = b.name.replace(/^Bip01_?/, '')
    joints[key] = { b, q: b.getWorldQuaternion(new Q()), pos: b.getWorldPosition(new V()) }
  })
  // Keep the pose in metres, relative to the avatar, irrespective of route
  // yaw. These attachments start in the unposed skeleton's coordinate system.
  function attach(key) {
    const obj = new T.Group()
    obj.applyMatrix4(joints[key].b.matrixWorld.clone().invert())
    joints[key].b.add(obj)
    return obj
  }
  const female = name[0] === 'f',
    head = attach('Head'),
    y = female ? 1.657 : 1.727,
    z = female ? -0.026 : 0.043
  const wool = surface(color),
    dark = surface('#17253a')
  if (skates) {
    const hat = mesh(
      head,
      new T.SphereGeometry(0.11, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      wool,
      0,
      y + 0.024,
      z - 0.014
    )
    hat.scale.set(1, 1.14, 1.13)
    mesh(head, new T.CylinderGeometry(0.112, 0.111, 0.059, 32), wool, 0, y + 0.006, z - 0.014).scale.z = 1.12
  }
  const lips = female ? 1.552 : 1.613
  const mouth =
    !skates &&
    !seated &&
    mesh(head, new T.SphereGeometry(1, 16, 12), '#431620', 0, lips, female ? 0.059 : name === 'mb4' ? 0.123 : 0.128)
  const neck = attach('Spine2')
  const blades = []
  if (skates) {
    const rib = surface('#c1ae95')
    const bag = surface('#bd4822'),
      strap = surface('#46382c')
    cap(neck, 0.31, 0.415, 0.162, bag, 0, 1.294, -0.223)
    cap(neck, 0.322, 0.149, 0.181, bag, 0, 1.418, -0.228)
    cap(neck, 0.162, 0.083, 0.05, rib, 0, 1.395, -0.315)
    for (const k of [-1, 1]) {
      box(neck, 0.03, 0.35, 0.02, strap, k * 0.11, 1.275, -0.314)
      box(neck, 0.044, 0.032, 0.02, dark, k * 0.11, 1.315, -0.33)
    }
    const steel = surface('#c1d8dd', { roughness: 0.16, metalness: 0.8 })
    for (const side of ['L', 'R']) {
      const foot = attach(side + '_Foot'),
        sign = side === 'L' ? 1 : -1
      const skate = add(foot, new T.Group(), sign * 0.117, 0, -0.015)
      cap(skate, 0.163, 0.134, 0.33, dark, 0.018 * sign, 0.068, 0.064).rotation.y = sign * 0.12
      cap(skate, 0.148, 0.132, 0.175, dark, 0, 0.146, -0.004)
      box(skate, 0.064, 0.034, 0.4, '#e27a21', 0, -0.014, 0.06)
      blades.push(box(skate, 0.014, 0.052, 0.48, steel, 0, -0.05, 0.08))
      box(skate, 0.014, 0.054, 0.084, steel, 0, -0.036, 0.35).rotation.x = -0.44
      const glove = attach(side + '_Hand'),
        hand = joints[side + '_Hand'].pos
      cap(glove, 0.123, 0.211, 0.12, dark, hand.x + 0.023 * sign, hand.y - 0.046, hand.z + 0.03).rotation.z =
        sign * 0.49
    }
  }
  const hips = joints[''].b,
    rootY = hips.position.y
  function rotate(key, delta) {
    const { b, q } = joints[key]
    b.quaternion.copy(b.parent.getWorldQuaternion(new Q()).invert()).multiply(delta).multiply(q)
  }
  // Two-link inverse kinematics. The supporting ankle stays on the steel edge
  // while the knee bends. The other foot extends, lifts and returns under the hip.
  function leg(side, target, yaw, pitch) {
    const a = side + '_Thigh',
      b = side + '_Calf',
      c = side + '_Foot'
    const hip = joints[a].b.getWorldPosition(new V())
    const ab = joints[b].pos.clone().sub(joints[a].pos),
      bc = joints[c].pos.clone().sub(joints[b].pos)
    const l = ab.length(),
      m = bc.length(),
      d = target.clone().sub(hip)
    const len = Math.min(l + m - 0.0001, d.length())
    d.normalize()
    const forward = new V(Math.sin(yaw), 0, Math.cos(yaw))
    const knee = forward.clone().addScaledVector(d, -forward.dot(d)).normalize()
    const proj = (l * l - m * m + len * len) / (2 * len)
    knee.multiplyScalar(Math.sqrt(Math.max(0, l * l - proj * proj))).addScaledVector(d, proj)
    rotate(a, new Q().setFromUnitVectors(ab.normalize(), knee.clone().normalize()))
    rotate(b, new Q().setFromUnitVectors(bc.normalize(), d.multiplyScalar(len).sub(knee).normalize()))
    rotate(c, along(Y, yaw).multiply(along(X, pitch)))
  }
  // Pose under identity ancestors. The outer group supplies scene placement.
  function pose(t, amount, phase, sing, index, balance = 0, recover = 0) {
    const geo = group.matrixWorld
    group.matrixWorld = new T.Matrix4()
    group.matrixWorldAutoUpdate = false
    const lean = skates ? amount : 0
    const pulse = Math.sin(t * 5.4 + index),
      bob = skates ? Math.abs(phase) : pulse
    hips.position.y = rootY + (skates ? 0.078 - lean * (0.121 + 0.043 * bob) : 0.009 * bob)
    if (seated) hips.position.y += 0.635 - joints['L_Thigh'].pos.y
    const nod = sing * 0.077
    if (!skates && !seated) balance = 0.123 * Math.sin(2.68 * t + index * 0.47) + 0.057 * sing
    if (mouth) {
      mouth.scale.set(0.017 + sing * 0.003, 0.001 + sing * 0.012, 0.006)
      mouth.position.y = lips - sing * 0.004
    }
    rotate(
      'Spine',
      along(Z, skates ? 0.19 * balance : 0.034 * Math.sin(t * 2.7 + index) + balance * 0.178).multiply(
        along(X, lean * 0.44)
      )
    )
    rotate(
      'Spine2',
      along(Z, 0.14 * balance)
        .multiply(along(Y, skates ? -0.18 * phase : 0.058 * pulse))
        .multiply(along(X, lean * 0.52))
    )
    rotate(
      'Head',
      along(X, skates ? 0.11 * lean : -0.045 - nod).multiply(along(Y, skates ? 0 : 0.095 * Math.sin(t * 1.6 + index)))
    )
    for (const [k, key] of [
      [1, 'L'],
      [-1, 'R']
    ]) {
      const swing = k * phase,
        out = Math.max(0, swing),
        loading = Math.max(0, -swing)
      if (skates) {
        const lift = Math.max(0, k * recover)
        leg(
          key,
          new V(
            k * (0.104 + 0.354 * out - 0.073 * loading),
            0.18 + 0.099 * lift,
            -0.023 - 0.315 * out + 0.15 * loading
          ),
          k * (0.042 + 0.41 * out),
          0.21 * lift
        )
      }
      if (seated) leg(key, new V(k * 0.142, 0.089, 0.42 + 0.06 * k), k * 0.08, 0)
      const lift = skates ? lean * (0.83 * swing - 0.23) : 0.1 * Math.sin(t * 2.72 + index + k) + 0.18 * sing
      rotate(key + '_UpperArm', along(X, -lift).multiply(along(Z, -k * (0.61 - lean * 0.2))))
      const clap = skates ? 0.21 + lean * (0.28 + 0.47 * swing) : 0.69 + 0.31 * Math.sin(t * 2.7 + index) + 0.16 * k
      rotate(key + '_Forearm', along(X, -clap).multiply(along(Z, -k * (skates ? 0.86 : 1.11))))
    }
    group.matrixWorld = geo
    group.matrixWorldAutoUpdate = true
    group.matrixWorldNeedsUpdate = true
  }
  const rest = () => pose(0, 0, 0, 0, 0)
  rest()
  return { group, pose, blades }
}

export async function makeSkater(color = '#f04e17') {
  const avatar = await person('m03', color, true)
  let phase = 0,
    amount = 0,
    balance = 0,
    recovery = 0,
    prev
  return {
    group: avatar.group,
    blades: avatar.blades,
    update(t, dt, r) {
      if (r !== prev) {
        phase = amount = balance = recovery = 0
        prev = r
      }
      const age = t - r.last
      // The rig's +X limb is anatomical left. Gliding left extends the -X
      // leg and loads the +X knee. The free blade lifts only on recovery.
      const extension = ease(0, DRIVE, age) * (1 - ease(DRIVE, BEAT, age))
      const lift = ease(DRIVE - 0.08, DRIVE + 0.21, age) * (1 - ease(DRIVE + 0.21, BEAT, age))
      const reach = -r.pushingFoot * (0.68 + 0.32 * clamp(r.power))
      const active = Math.max(clamp(r.speed / 2.1), extension * 0.94)
      amount += (active - amount) * (1 - Math.exp(-6 * dt))
      phase += (reach * extension - phase) * (1 - Math.exp(-15 * dt))
      recovery += (reach * lift - recovery) * (1 - Math.exp(-18 * dt))
      balance += (clamp(r.lateral * 0.65 + phase * 0.34, -1, 1) - balance) * (1 - Math.exp(-7 * dt))
      avatar.pose(t, amount, phase, 0, 0, balance, recovery)
    }
  }
}

export async function audience() {
  const guests = await Promise.all([
    person('f09', '#964129', false, true),
    person('m13', '#275d4a', false, true),
    person('f07', '#d7c697', false, true)
  ])
  const root = new T.Group()
  for (const [i, x, z, a] of [
    [0, 3.47, -10.16, 3.68],
    [1, -5.65, -14.55, 2.1],
    [2, 2.92, -14.35, 3.85]
  ]) {
    add(root, guests[i].group, x, 0.13, z).rotation.y = a
  }
  return {
    root,
    update(t) {
      guests.forEach((g, i) => g.pose(0.46 * t, 0, 0, 0, i + 3))
    }
  }
}

export async function singers() {
  const band = await Promise.all(
    ['mb4', 'f04', 'f05', 'm03'].map((m, i) => person(m, ['#b93124', '#17a289', '#d68a2d', '#34688d'][i], false))
  )
  const root = new T.Group()
  band.forEach(({ group }, i) => {
    add(root, group, (i - 1.5) * 0.84, 0, Math.abs(i - 1.5) * 0.19)
    group.rotation.y = (1.5 - i) * 0.18
  })
  return {
    root,
    update(t, levels) {
      band.forEach((v, i) => v.pose(t, 0, 0, levels[i], i))
    }
  }
}
