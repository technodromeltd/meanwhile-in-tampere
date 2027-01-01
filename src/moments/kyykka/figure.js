import * as T from 'three'
import { glow } from './glow.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { packedModels } from '../../packed.js'

// A person of the city who acts: the calm loops of the crowd, with arms, legs and head bent over them for throwing, cheering,
// ducking and despair. Figures look along +z, their right is -x. Student overalls are painted on the picture of the clothes.
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  Q = () => new T.Quaternion(),
  Y = V(0, 1, 0),
  X = V(1, 0, 0),
  DIR = import.meta.env.BASE_URL + 'photo/models/people/'
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
let loader
const loads = new Map()
const load = (name) => {
  loader ||= packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))
  if (!loads.has(name)) {
    const p = loader.loadAsync(DIR + name + '.glb')
    loads.set(name, p)
    p.catch(() => loads.delete(name))
  }
  return loads.get(name)
}

// The legs of the trousers on the sheet of clothes: two strips, below for women, above for men (people3d.js, part())
const LEGS = (f) => (f ? [0.57, 1] : [0, 0.42])
const PATCH = ['#c9a227', '#b23a2e', '#e8e4d8', '#2f6b4f', '#35507c', '#1d1e21', '#d77f2f', '#8b5a9a']
function overalls(map, female, color, seed) {
  const w = 1024,
    h = 512,
    cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const g = cv.getContext('2d', { willReadFrequently: true })
  g.drawImage(map.image, 0, 0, w, h)
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
    c = new T.Color(color).convertLinearToSRGB(),
    [v0, v1] = LEGS(female).map((v) => Math.round(v * h)),
    wide = Math.round(0.16 * w)
  for (const x0 of [0, Math.round(0.34 * w)]) {
    const d = g.getImageData(x0, v0, wide, v1 - v0),
      p = d.data
    let sum = 0
    for (let i = 0; i < p.length; i += 4) sum += p[i] * 0.3 + p[i + 1] * 0.6 + p[i + 2] * 0.1
    const mean = sum / (p.length / 4) || 1
    for (let i = 0; i < p.length; i += 4) {
      // the folds of the real trousers stay
      const l = clamp(0.5 + (0.5 * (p[i] * 0.3 + p[i + 1] * 0.6 + p[i + 2] * 0.1)) / mean, 0.3, 1.25) * 255
      p[i] = c.r * l
      p[i + 1] = c.g * l
      p[i + 2] = c.b * l
    }
    g.putImageData(d, x0, v0)
    // sewn badges of parties and societies, without any words
    for (let i = 0; i < 7; i++) {
      const x = x0 + 16 + r() * (wide - 40),
        y = mix(v0, v1, 0.1 + r() * 0.72),
        s = 7 + r() * 6
      g.save()
      g.translate(x, y)
      g.rotate((r() - 0.5) * 0.5)
      g.fillStyle = PATCH[(r() * PATCH.length) | 0]
      g.globalAlpha = 0.9
      g.beginPath()
      if (r() < 0.4) g.ellipse(0, 0, s * 1.1, s * 0.62, 0, 0, 7)
      else g.rect(-s * 1.2, -s * 0.5, s * 2.4, s)
      g.fill()
      g.fillStyle = PATCH[(r() * PATCH.length) | 0]
      g.fillRect(-s * 0.7, -s * 0.12, s * 1.4, s * 0.24)
      g.restore()
    }
  }
  const t = new T.CanvasTexture(cv)
  t.flipY = false
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const cloth = (color, o = {}) => glow(new T.MeshStandardMaterial({ color, roughness: 0.86, ...o }), 0.09)
const part = (to, geo, m, x = 0, y = 0, z = 0) => {
  const o = new T.Mesh(geo, m)
  o.position.set(x, y, z)
  o.castShadow = true
  to.add(o)
  return o
}

export async function figure(name, o = {}) {
  const female = name[0] === 'f',
    [model, clips] = await Promise.all([load(name), load(female ? 'clips_f' : 'clips_m')]),
    { clone } = await import('three/addons/utils/SkeletonUtils.js'),
    group = new T.Group(),
    inner = clone(model.scene)
  group.add(inner)
  group.name = 'kyykka ' + name
  for (const n of ['LOD1', 'LOD2']) inner.getObjectByName(n)?.removeFromParent()
  const skin = inner.getObjectByName('LOD0')
  skin.traverse((m) => {
    if (!m.isSkinnedMesh) return
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    m.material = glow(m.material.clone(), 0.11)
    if (o.color) m.material.map = overalls(m.material.map, female, o.color, o.seed || 7)
    m.material.normalScale?.setScalar(0.6)
  })
  const J = {},
    bones = []
  inner.updateMatrixWorld(true)
  inner.traverse((b) => {
    if (!b.name.startsWith('Bip01')) return
    J[b.name.replace(/^Bip01_?/, '') || 'Root'] = {
      b,
      q0: b.getWorldQuaternion(Q()),
      p0: b.getWorldPosition(V()),
      l0: b.quaternion.clone()
    }
    bones.push([b, b.quaternion.clone()])
  })
  const root = J.Root.b,
    rootAt = root.position.clone()
  const attach = (key) => {
    const a = new T.Group()
    a.applyMatrix4(J[key].b.matrixWorld.clone().invert())
    J[key].b.add(a)
    return a
  }
  // ---- what they wear
  const winter = [],
    summer = []
  if (o.color) {
    // the upper half hangs down, its sleeves tied in front
    const m = cloth(o.color),
      at = attach('Pelvis'),
      y = female ? 0.968 : 0.965
    const ring = part(at, new T.TorusGeometry(0.15, 0.027, 8, 24), m, 0, y, female ? -0.01 : 0.0)
    ring.rotation.x = Math.PI / 2
    ring.scale.set(1.08, female ? 0.76 : 0.79, 1.5)
    const z = female ? 0.112 : 0.122
    part(at, new T.SphereGeometry(0.04, 10, 8), m, 0, y - 0.005, z + 0.012).scale.set(1.1, 0.9, 0.8)
    for (const k of [-1, 1]) {
      const s = part(at, new T.CapsuleGeometry(0.029, 0.2, 3, 8), m, k * 0.055, y - 0.125, z + 0.012)
      s.rotation.z = k * 0.3
      s.scale.z = 0.62
    }
  }
  if (!o.bare) {
    const head = attach('Head'),
      y = female ? 1.657 : 1.727,
      z = female ? -0.04 : 0.029
    const hat = new T.Group()
    hat.position.set(0, y, z)
    const wool = cloth(o.hat || '#3b4a5c', { roughness: 1 })
    part(hat, new T.SphereGeometry(0.113, 20, 10, 0, 7, 0, Math.PI / 2), wool, 0, 0.026, 0).scale.set(1, 1.14, 1.13)
    // a knitted brim has ribs
    const brim = new T.CylinderGeometry(0.119, 0.118, 0.062, 56, 1, true),
      p = brim.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = (i % 57) % 2 ? 0.965 : 1
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k)
    }
    brim.computeVertexNormals()
    part(hat, brim, wool, 0, 0.008, 0).scale.z = 1.12
    part(
      hat,
      new T.IcosahedronGeometry(0.036, 1),
      cloth(o.tuft || '#d9d4c8', { roughness: 1, flatShading: true }),
      0,
      0.17,
      -0.01
    )
    head.add(hat)
    winter.push(hat)
    if (o.cap) {
      // the white cap with a tassel that engineering students of Tampere wear from May to September
      const cap = new T.Group(),
        white = cloth('#e9e6dc'),
        black = cloth('#15161a', { roughness: 0.55 })
      cap.position.set(0, y + 0.03, z)
      cap.rotation.x = -0.1
      cap.scale.set(1, 1, 1.13)
      part(cap, new T.CylinderGeometry(0.108, 0.108, 0.045, 28), black)
      part(
        cap,
        new T.LatheGeometry(
          [
            [0.107, 0.02],
            [0.128, 0.052],
            [0.126, 0.066],
            [0.07, 0.077],
            [0, 0.079]
          ].map((p) => new T.Vector2(...p)),
          28
        ),
        white
      )
      const peak = part(
        cap,
        new T.CylinderGeometry(0.108, 0.118, 0.006, 24, 1, false, -1.05, 2.1),
        black,
        0,
        -0.022,
        0.04
      )
      peak.rotation.x = 0.22
      const cord = part(cap, new T.CylinderGeometry(0.0035, 0.0035, 0.17, 6), black, -0.128, 0.005, -0.02)
      cord.rotation.z = -0.1
      part(cap, new T.CapsuleGeometry(0.014, 0.03, 3, 8), black, -0.137, -0.09, -0.02)
      head.add(cap)
      summer.push(cap)
    }
  }
  const neck = attach('Spine2'),
    scarf = new T.Group()
  if (!o.bare) {
    const m = cloth(o.hat || '#3b4a5c', { roughness: 1 }),
      y = female ? 1.43 : 1.505,
      z = female ? -0.02 : 0.0
    const r = part(scarf, new T.TorusGeometry(0.078, 0.033, 8, 20), m, 0, y, z)
    r.rotation.x = Math.PI / 2 + 0.28
    r.scale.set(1.1, 1.08, 1.25)
    const e = part(scarf, new T.CapsuleGeometry(0.036, 0.2, 3, 8), m, 0.035, y - 0.15, z + (female ? 0.125 : 0.13))
    e.rotation.x = -0.14
    e.scale.z = 0.42
    neck.add(scarf)
    winter.push(scarf)
  }
  // ---- where a joint is now, in the space of the figure
  const q_ = Q(),
    t_ = Q(),
    p_ = V()
  const turnOf = (b, q = Q()) => {
      q.identity()
      for (let k = b; k && k !== inner; k = k.parent) q.premultiply(k.quaternion)
      return q
    },
    placeOf = (b, p = V()) => {
      p.set(0, 0, 0)
      for (let k = b; k && k !== inner; k = k.parent) p.applyQuaternion(k.quaternion).add(k.position)
      return p
    }
  const put = (b, want, w) => {
    turnOf(b.parent, q_).invert()
    b.quaternion.slerp(t_.copy(q_).multiply(want), w)
  }
  // a bone points from its joint to the next along dir
  const toward = (key, next, dir, w) => {
    const d0 = J[next].p0.clone().sub(J[key].p0).normalize()
    put(J[key].b, Q().setFromUnitVectors(d0, dir.clone().normalize()).multiply(J[key].q0), w)
  }
  // two bones so that the end of the second comes to the target; the joint between them bends towards pole
  function reach(a, b, c, target, pole, w) {
    const s = placeOf(J[a].b),
      l1 = J[a].p0.distanceTo(J[b].p0),
      l2 = J[b].p0.distanceTo(J[c].p0),
      dir = target.clone().sub(s),
      d = clamp(dir.length(), 0.08, l1 + l2 - 0.004)
    dir.normalize()
    const x = (d * d + l1 * l1 - l2 * l2) / (2 * d),
      out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(),
      mid = dir
        .clone()
        .multiplyScalar(x)
        .addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - x * x)))
    toward(a, b, mid, w)
    toward(b, c, dir.multiplyScalar(d).sub(mid), w)
  }
  const arm = (side, target, w) => {
    const k = side === 'R' ? -1 : 1
    reach(side + '_UpperArm', side + '_Forearm', side + '_Hand', target, V(0.6 * k, -1, -0.35), w)
  }
  const spin = (key, axis, a) => {
    const b = J[key].b
    put(b, Q().setFromAxisAngle(axis, a).multiply(turnOf(b)), 1)
  }
  // the right hand closed round the handle: fingers across it, the bat along dir
  const fing0 = J.R_Finger2.p0.clone().sub(J.R_Hand.p0).normalize(),
    across0 = J.R_Finger1.p0.clone().sub(J.R_Finger4.p0)
  across0.addScaledVector(fing0, -across0.dot(fing0)).normalize()
  const palm0 = V().crossVectors(fing0, across0),
    m0 = new T.Matrix4().makeBasis(fing0, across0, palm0).invert(),
    inward = J.R_Finger0.p0.clone().sub(J.R_Hand.p0).dot(palm0) < 0 ? -1 : 1
  const bat = o.bat?.()
  if (bat) group.add(bat)
  function grip(dir, along, w) {
    const ax = dir.clone().normalize(),
      f = along.clone().addScaledVector(ax, -along.dot(ax)).normalize(),
      r = new T.Matrix4().makeBasis(f, ax, V().crossVectors(f, ax)).multiply(m0)
    put(J.R_Hand.b, Q().setFromRotationMatrix(r).multiply(J.R_Hand.q0), w)
    for (const n of ['1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42']) {
      const j = J['R_Finger' + n],
        a = across0.clone().applyQuaternion(j.q0.clone().invert())
      j.b.quaternion.copy(j.l0).multiply(Q().setFromAxisAngle(a, -inward * (n.length > 1 ? 1.0 : 0.85)))
    }
    const at = placeOf(J.R_Hand.b)
    at.addScaledVector(f, 0.078).addScaledVector(V().crossVectors(f, ax), inward * 0.033)
    bat.position.copy(at).addScaledVector(ax, 0.43)
    bat.quaternion.setFromUnitVectors(Y, ax)
  }

  const mixer = new T.AnimationMixer(inner),
    clip = clips.animations.find((a) => a.name === (o.clip || 'idle2')) || clips.animations[0]
  mixer.clipAction(clip).play()
  mixer.setTime((o.seed || 1) * 1.7)
  const now = { cheer: 0, clap: 0, oops: 0, duck: 0, throw: 0, yaw: 0, pitch: 0 }
  let t = (o.seed || 1) * 3
  const shot = { type: 'sweep', power: 0, u: -1 }
  return {
    group,
    bat,
    shot, // u: below 0 the arm is held back as far as power says, 0..1 it comes forward
    pose: '', // cheer, clap, oops, duck
    throwing: false,
    at: null, // what they look at, in the world
    season(snow) {
      for (const h of winter) h.visible = !!snow
      for (const h of summer) h.visible = !snow
    },
    update(dt) {
      t += dt
      for (const [b, q] of bones) b.quaternion.copy(q)
      mixer.update(dt)
      for (const [b, q] of bones) q.copy(b.quaternion)
      root.position.y = Math.max(root.position.y, rootAt.y - 0.03)
      for (const k of ['cheer', 'clap', 'oops', 'duck'])
        now[k] += ((this.pose === k ? 1 : 0) - now[k]) * (1 - Math.exp(-dt * (k === 'duck' ? 16 : 7)))
      now.throw += ((this.throwing ? 1 : 0) - now.throw) * (1 - Math.exp(-dt * 14))
      const th = now.throw,
        low = now.duck * 0.36 + th * 0.07 + now.cheer * 0.035 * (0.5 + 0.5 * Math.sin(t * 11))
      root.position.y -= low
      if (low > 0.01)
        for (const [s, k] of [
          ['L', 1],
          ['R', -1]
        ]) {
          const foot = J[s + '_Foot'].p0.clone()
          foot.z += k * 0.25 * th
          foot.x += k * 0.04 * th
          if (s === 'R' && th > 0.5) foot.y += 0.05 * ease(shot.u) // the back heel comes up
          reach(s + '_Thigh', s + '_Calf', s + '_Foot', foot, V(0.12 * k, 0, 1), Math.min(1, low * 14))
          put(
            J[s + '_Foot'].b,
            Q()
              .setFromAxisAngle(Y, k * 0.12)
              .multiply(J[s + '_Foot'].q0),
            Math.min(1, low * 14)
          )
        }
      if (now.duck > 0.02) {
        spin('Spine1', X, 0.5 * now.duck)
        spin('Spine2', X, 0.4 * now.duck)
      }
      let hand, dir, along
      if (th > 0.01 && bat) {
        const { type, power, u } = shot,
          k = ease(u),
          s = female ? V(-0.165, 1.33, 0) : V(-0.19, 1.42, 0)
        if (type === 'lob') {
          // like a pendulum beside the leg
          const a = mix(-0.35 - 1.35 * power, 2.1, k)
          hand = V(-0.1, -Math.cos(a) * 0.5, Math.sin(a) * 0.5).add(s)
          dir = V(-0.05, -Math.cos(a + 0.25 * (1 - k)), Math.sin(a + 0.25 * (1 - k)))
          spin('Spine1', X, 0.16 * (1 - k) + 0.02)
          along = V(0.25, 0, 1)
        } else {
          // round the hip, the bat trailing
          const a = mix(0.75 + 1.5 * power, -0.55, k),
            b = a + mix(0.55, 0.9, k),
            r = mix(0.5, 0.52, k)
          hand = V(-Math.sin(a) * r, mix(-0.32 + 0.16 * power, -0.42, k), Math.cos(a) * r).add(s)
          dir = V(-Math.sin(b), 0.16 * (1 - k), Math.cos(b))
          spin('Spine1', X, 0.24)
          spin('Spine1', Y, -0.38 * (a - 0.3) * th)
          spin('Spine2', Y, -0.3 * (a - 0.3) * th)
          along = V(-Math.sin(a - 1.2), 0, Math.cos(a - 1.2))
        }
        arm('R', hand, th)
        arm('L', V(0.36, s.y - 0.3 + 0.1 * k, mix(0.3, -0.12, k)), th * 0.85)
        grip(dir, along, th)
      }
      const two = (p, w) => {
        arm('L', p, w)
        if (th < 0.5) arm('R', V(-p.x, p.y, p.z), w)
      }
      const top = female ? 0.94 : 1
      if (now.cheer > 0.02) two(V(0.3, (1.92 + 0.07 * Math.sin(t * 11)) * top, 0.1), now.cheer)
      if (now.clap > 0.02) two(V(0.035 + 0.11 * Math.abs(Math.sin(t * 9.5)), 1.23 * top, 0.33), now.clap)
      if (now.oops > 0.02) two(V(0.125, 1.73 * top, 0.06), now.oops)
      if (now.duck > 0.02) two(V(0.1, placeOf(J.Head.b, p_).y + 0.16, p_.z + 0.05), now.duck)
      // the head follows the bat
      let yaw = 0,
        pitch = 0
      if (this.at) {
        group.updateWorldMatrix(true, false)
        const e = group.worldToLocal(p_.copy(this.at)).sub(V(0, 1.6 * top, 0))
        yaw = clamp(Math.atan2(e.x, e.z), -1.15, 1.15)
        pitch = clamp(-Math.atan2(e.y, Math.hypot(e.x, e.z)), -0.4, 0.6)
      }
      const soft = 1 - Math.exp(-dt * 8)
      now.yaw += (yaw - now.yaw) * soft
      now.pitch += (pitch - now.pitch) * soft
      spin('Neck', Y, now.yaw * 0.4)
      spin('Head', Y, now.yaw * 0.6)
      if (now.duck < 0.5) spin('Head', X, now.pitch * 0.5)
    },
    /** a figure that is put away does not finish its last movement when it comes back */
    calm() {
      for (const k in now) now[k] = 0
      this.pose = ''
      this.throwing = false
      shot.u = -1
    }
  }
}
