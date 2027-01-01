import * as T from 'three'
import { lit } from './light.js'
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
const cloth = (color, o = {}) => lit(new T.MeshStandardMaterial({ color, roughness: 0.86, ...o }))
const part = (to, geo, m, x = 0, y = 0, z = 0) => {
  const o = new T.Mesh(geo, m)
  o.position.set(x, y, z)
  o.castShadow = true
  to.add(o)
  return o
}

function capShape() {
  // the white cap with a tassel that engineering students of Tampere wear from May to September
  const cap = new T.Group(),
    white = cloth('#e9e6dc'),
    black = cloth('#15161a', { roughness: 0.55 })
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
  const peak = part(cap, new T.CylinderGeometry(0.108, 0.118, 0.006, 24, 1, false, -1.05, 2.1), black, 0, -0.022, 0.04)
  peak.rotation.x = 0.22
  const cord = part(cap, new T.CylinderGeometry(0.0035, 0.0035, 0.17, 6), black, -0.128, 0.005, -0.02)
  cord.rotation.z = -0.1
  part(cap, new T.CapsuleGeometry(0.014, 0.03, 3, 8), black, -0.137, -0.09, -0.02)
  return cap
}
// strips of hair lie in the upper right corner of the sheet and would shine like glass
function hair(material) {
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1., step(.5, vMapUv.x) * step(.7, vMapUv.y));'
    )
  }
  material.customProgramCacheKey = () => 'kyykka hair'
  return material
}
// points of the back of a standing figure
function backOf(skin) {
  const out = []
  skin.traverse((m) => {
    if (!m.isSkinnedMesh) return
    const n = m.geometry.attributes.position.count,
      inv = new T.Matrix4().copy(m.bindMatrix)
    for (let i = 0; i < n; i++) {
      const p = V().fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(inv)
      out.push(p)
    }
  })
  return out.filter((p) => p.z < -0.02 && Math.abs(p.x) < 0.24 && p.y > 1.05 && p.y < 1.6)
}
const HALF = new T.Quaternion(0, 1, 0, 0)
let wool_
// stitches of a knitted hat
function knit() {
  if (wool_) return wool_
  const s = 128,
    cv = document.createElement('canvas')
  cv.width = cv.height = s
  const g = cv.getContext('2d')
  g.fillStyle = '#555'
  g.fillRect(0, 0, s, s)
  g.lineCap = 'round'
  g.lineWidth = 3.4
  for (let x = 0; x < 16; x++)
    for (let y = -1; y < 17; y++) {
      g.strokeStyle = (x + y) & 1 ? '#ddd' : '#c4c4c4'
      g.beginPath()
      g.moveTo(x * 8 + 1, y * 8)
      g.lineTo(x * 8 + 4, y * 8 + 6)
      g.lineTo(x * 8 + 7, y * 8)
      g.stroke()
    }
  wool_ = new T.CanvasTexture(cv)
  wool_.wrapS = wool_.wrapT = T.RepeatWrapping
  wool_.repeat.set(6, 3)
  return wool_
}

// A throw is four poses: waiting, held back, the moment the bat leaves, the follow-through. In the space of the figure, metres and
// radians: the hips [x, y, z], turn of hips and chest, lean, the hand [angle, reach, height], the bat [angle, rise], the left hand
// [x, y, z], left and right foot forward, the right heel, the step of the left foot (worked out in pose())
const [HX, HY, HZ, YAW, TWIST, LEAN, HA, HR, HH, BA, BE, LX, LY, LZ, FL, FR, HEEL, STEP, N] = Array(19).keys(),
  KEYS = {
    // round the side, low: a = 0 in front, positive to the right and back
    sweep: [
      [0, -0.05, 0, 0, -0.2, 0.15, 0.7, 0.47, 0.98, 0.5, 0.25, 0.3, 1.02, 0.3, 0.1, -0.1, 0, 0],
      [-0.05, -0.12, -0.15, -0.4, -0.75, 0.2, 2.2, 0.5, 1.14, 2.3, 1.02, 0.16, 1.22, 0.42, 0.12, -0.28, 0, 0],
      [0.03, -0.16, 0.24, 0.15, 0.2, 0.32, 0.75, 0.55, 0.74, 1.45, 0.03, 0.46, 1.1, -0.1, 0.6, -0.28, 0.06, 0],
      [0.06, -0.07, 0.4, 0.45, 0.7, 0.2, -0.7, 0.46, 1.38, -1.3, 0.5, 0.5, 1.0, -0.35, 0.6, -0.04, 0.1, 0]
    ],
    // from the left side, across the body
    back: [
      [0, -0.05, 0, 0, 0.1, 0.15, 0.4, 0.42, 1.0, 0.1, 0.25, 0.3, 1.02, 0.3, 0.1, -0.1, 0, 0],
      [0.04, -0.11, -0.12, 0.3, 0.75, 0.2, -0.75, 0.42, 1.08, -2.1, 0.5, 0.36, 1.12, 0.05, 0.1, -0.2, 0, 0],
      [0, -0.15, 0.24, -0.1, -0.1, 0.3, 0.35, 0.55, 0.78, -1.45, 0.03, 0.3, 1.0, -0.35, 0.6, -0.28, 0.06, 0],
      [0, -0.06, 0.38, -0.45, -0.55, 0.15, 1.7, 0.54, 1.35, 1.9, 0.4, 0.35, 0.95, -0.35, 0.6, -0.05, 0.1, 0]
    ],
    // like a pendulum beside the leg: a = 0 down, positive to the front; rise: how far the bat points to the side
    lob: [
      [0, -0.05, 0, 0, -0.1, 0.12, 0.6, 0.48, 0, 1.0, 0.15, 0.3, 1.02, 0.3, 0.1, -0.1, 0, 0],
      [-0.04, -0.13, -0.14, -0.2, -0.35, 0.3, -1.2, 0.52, 0, -1.75, 0.15, 0.24, 1.15, 0.42, 0.12, -0.25, 0, 0],
      [0.02, -0.1, 0.24, 0.1, 0.15, 0.1, 1.25, 0.54, 0, 1.4, 1.2, 0.42, 1.05, -0.2, 0.55, -0.28, 0.07, 0],
      [0.02, -0.02, 0.36, 0.2, 0.25, -0.1, 2.65, 0.52, 0, 2.6, 0.5, 0.45, 1.0, -0.3, 0.55, -0.1, 0.1, 0]
    ]
  },
  GRIP = 0.5, // from the middle of the hand to the balance point of the bat
  RATE = { duck: 16, sip: 4, fold: 4, mug: 5, point: 8, chat: 4, five: 13, cheer: 12, wear: 5 }

export async function figure(name, o = {}) {
  const female = name[0] === 'f',
    [model, clips] = await Promise.all([load(name), load(female ? 'clips_f' : 'clips_m')]),
    { clone } = await import('three/addons/utils/SkeletonUtils.js'),
    group = new T.Group(),
    own = [], // to free when the figure goes
    inner = clone(model.scene)
  group.add(inner)
  group.name = 'kyykka ' + name
  for (const n of ['LOD1', 'LOD2']) inner.getObjectByName(n)?.removeFromParent()
  const skin = inner.getObjectByName('LOD0')
  skin.traverse((m) => {
    if (!m.isSkinnedMesh) return
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    m.material = lit(hair(m.material.clone()))
    own.push(m.material)
    if (o.color) own.push((m.material.map = overalls(m.material.map, female, o.color, o.seed || 7)))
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
      l0: b.quaternion.clone(),
      m0: b.matrixWorld.clone().invert()
    }
    bones.push([b, b.quaternion.clone()])
  })
  const root = J.Root.b,
    rootAt = root.position.clone(),
    rootNow = rootAt.clone()
  const attach = (key) => {
    const a = new T.Group()
    a.applyMatrix4(J[key].b.matrixWorld.clone().invert())
    J[key].b.add(a)
    return a
  }
  // ---- what they wear
  const winter = [],
    summer = []
  let given = null,
    spots = null,
    snowy = false
  if (o.color) {
    // the upper half hangs down, its sleeves tied in front
    const m = cloth(o.color),
      wide = o.waist || 1,
      at = attach('Pelvis'),
      y = female ? 0.968 : 0.965
    const ring = part(at, new T.TorusGeometry(0.15, 0.027, 8, 24), m, 0, y, female ? -0.01 : 0.0)
    ring.rotation.x = Math.PI / 2
    ring.scale.set(1.08 * wide, (female ? 0.76 : 0.79) * (wide > 1 ? 1.24 : 1), 1.5)
    if (wide > 1) ring.position.z -= 0.022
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
    hat.name = 'hat'
    hat.position.set(0, y, z)
    const wool = cloth(o.hat || '#3b4a5c', { roughness: 1, bumpMap: knit(), bumpScale: 1.4 })
    // it sits deep at the back, the top falls a little over: wool, not a helmet
    const crown = new T.SphereGeometry(0.105, 28, 14, 0, 7, 0, Math.PI / 2),
      p = crown.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) / 0.105,
        a = Math.atan2(p.getZ(i), p.getX(i)),
        k = 1 + 0.03 * Math.sin(a * 3 + 1) * u * (1.2 - u)
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.02 + 0.006 * Math.sin(a * 2) * u, p.getZ(i) * k - 0.03 * u * u)
    }
    crown.computeVertexNormals()
    part(hat, crown, wool, 0, 0.026, 0).scale.set(1, 1, 1.13)
    const brim = part(hat, new T.TorusGeometry(0.1, 0.0115, 10, 40), wool, 0, 0.018, 0)
    brim.rotation.x = Math.PI / 2
    brim.scale.set(1, 1.13, 2.2)
    if (o.tuft)
      part(
        hat,
        new T.IcosahedronGeometry(0.032, 2),
        cloth(o.tuft, { roughness: 1, flatShading: true }),
        0,
        0.165,
        -0.03
      )
    hat.rotation.x = -0.1
    head.add(hat)
    winter.push(hat)
    if (o.cap) {
      const cap = capShape()
      cap.position.set(0, y + 0.03, z)
      cap.rotation.x = -0.1
      head.add(cap)
      if (o.cap === 'later') (given = cap).visible = false
      else summer.push(cap)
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
  const arm = (side, target, w, pole) => {
    const k = side === 'R' ? -1 : 1
    reach(side + '_UpperArm', side + '_Forearm', side + '_Hand', target, pole || V(0.6 * k, -1, -0.35), w)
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
  // the right hand closes round a handle that points along dir. The fingers lie a little aslant across it, as they do on any club:
  // so the wrist stays nearly straight. fore: where the forearm points. Gives the middle of the handle
  const CURL = ['1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'],
    f_ = V(),
    a_ = V(),
    c_ = V(),
    mt_ = new T.Matrix4()
  function grip(dir, fore, w, out = V()) {
    a_.copy(dir).normalize()
    f_.copy(fore).addScaledVector(a_, -fore.dot(a_)).normalize()
    const tilt = clamp(fore.dot(a_) / (fore.length() || 1), -0.55, 0.55)
    f_.addScaledVector(a_, tilt).normalize()
    a_.addScaledVector(f_, -a_.dot(f_)).normalize()
    mt_.makeBasis(f_, a_, c_.crossVectors(f_, a_)).multiply(m0)
    put(J.R_Hand.b, Q().setFromRotationMatrix(mt_).multiply(J.R_Hand.q0), w)
    for (const n of CURL) {
      const j = J['R_Finger' + n],
        a = across0.clone().applyQuaternion(j.q0.clone().invert())
      j.b.quaternion.slerp(q_.copy(j.l0).multiply(t_.setFromAxisAngle(a, -inward * (n.length > 1 ? 1.05 : 0.95))), w)
    }
    // the thumb closes over the fingers
    const th = J.R_Finger0
    th.b.quaternion.slerp(
      q_
        .copy(th.l0)
        .multiply(t_.setFromAxisAngle(a_.copy(across0).applyQuaternion(th.q0.clone().invert()), -inward * 0.35)),
      w
    )
    a_.copy(dir).normalize()
    return placeOf(J.R_Hand.b, out)
      .addScaledVector(f_, 0.076)
      .addScaledVector(c_.crossVectors(f_, a_).normalize(), inward * 0.034)
  }
  const bat = o.bat?.()
  if (bat) group.add(bat)
  const mug = o.mug
  if (mug) group.add(mug)

  const mixer = new T.AnimationMixer(inner),
    clip = {}
  for (const n of ['idle', 'idle2']) {
    const c = clips.animations.find((a) => a.name === n)
    if (!c) continue
    clip[n] = mixer.clipAction(c)
    clip[n].setEffectiveWeight(n === (o.clip || 'idle2') ? 1 : 0).play()
    clip[n].time = ((o.seed || 1) * 1.7) % c.duration
  }
  const now = {
      cheer: 0,
      clap: 0,
      oops: 0,
      duck: 0,
      fold: 0,
      mug: 0,
      sip: 0,
      five: 0,
      point: 0,
      chat: 0,
      drum: 0,
      wear: 0
    },
    POSES = Object.keys(now),
    top = female ? 0.94 : 1,
    rnd = o.seed || 1
  Object.assign(now, { throw: 0, yaw: 0, pitch: 0 })
  let t = rnd * 3,
    hop = 0,
    pose0 = ''
  const shot = { type: 'sweep', power: 0, u: -1 },
    K = new Float32Array(N)
  /** the pose of the throw for shot: the arm held back as far as power says (u below 0), then it comes forward with the whole body */
  function pose() {
    const k = KEYS[shot.type],
      w = ease(shot.power),
      // slow to start and fast at the end: the weight of the bat
      go = shot.u <= 0 ? 0 : shot.u < 0.5 ? (shot.u * 2) ** 1.9 : 1,
      on = shot.u > 0.5 ? 1 - (1 - (shot.u - 0.5) * 2) ** 2.6 : 0
    for (let i = 0; i < N; i++) K[i] = mix(mix(mix(k[0][i], k[1][i], w), k[2][i], go), k[3][i], on)
    K[STEP] = Math.sin(Math.PI * clamp(shot.u * 2)) * 0.11
    return K
  }
  return {
    group,
    bat,
    mug,
    shot, // u: below 0 the arm is held back as far as power says, 0..1 it comes forward, the bat leaves at 0.5
    pose: '', // cheer, clap, oops, duck, fold, mug, sip, five, point, drum, wear
    throwing: false,
    at: null, // what they look at, in the world
    raise: 0, // wear: 0 the cap is held in front of the chest, 1 over the head of another
    drum: 0, // drum: the beat, one a hand
    /** shifts to one of the calm loops: idle, idle2 */
    loop(n) {
      for (const k in clip) clip[k].want = k === n ? 1 : 0
    },
    cloth: (x) => cloth('#ffffff', x),
    /** the cloth of the back, in the space of the standing figure: z at a place */
    back(x, y) {
      spots ||= backOf(skin)
      let z = 0,
        w = 1e-6
      for (const p of spots) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2
        if (d > 0.0025) continue
        const k = 1 / (d + 2e-5)
        z += p.z * k
        w += k
      }
      return z / w
    },
    /** the white cap that is given to who wins */
    capped(v) {
      if (!given) return
      given.visible = v
      for (const h of winter) if (h.name === 'hat') h.visible = !v && snowy
    },
    /** lays another cap between the hands, in the space of the field */
    cap(o) {
      if (!o.children.length) o.add(capShape())
      placeOf(J.L_Hand.b, p_).add(placeOf(J.R_Hand.b, a_)).multiplyScalar(0.5)
      o.position.copy(p_.add(c_.set(0, -0.005, 0.1)))
      group.updateMatrix()
      o.position.applyMatrix4(group.matrix)
      o.quaternion.copy(group.quaternion).multiply(HALF)
    },
    head: (out) => group.localToWorld(placeOf(J.Head.b, out)),
    /** something that is carried on the head or on the back from now on, placed in the space of the standing figure */
    wear(key, o) {
      const a = new T.Group()
      a.applyMatrix4(J[key].m0)
      a.add(o)
      J[key].b.add(a)
      return a
    },
    season(snow) {
      snowy = !!snow
      for (const h of winter) h.visible = snowy
      for (const h of summer) h.visible = !snow
    },
    update(dt) {
      t += dt
      for (const [b, q] of bones) b.quaternion.copy(q)
      root.position.copy(rootNow)
      for (const k in clip) {
        const c = clip[k]
        if (c.want === undefined) continue
        c.setEffectiveWeight(c.weight + clamp(c.want - c.weight, -dt * 1.6, dt * 1.6))
      }
      mixer.update(dt)
      for (const [b, q] of bones) q.copy(b.quaternion)
      rootNow.copy(root.position)
      root.position.y = Math.max(root.position.y, rootAt.y - 0.03)
      for (const k of POSES) now[k] += ((this.pose === k ? 1 : 0) - now[k]) * (1 - Math.exp(-dt * (RATE[k] || 7)))
      now.throw += ((this.throwing ? 1 : 0) - now.throw) * (1 - Math.exp(-dt * (this.throwing ? 14 : 5)))
      if (this.pose !== pose0) {
        pose0 = this.pose
        hop = 0
      }
      hop += dt
      const th = now.throw,
        k = pose(),
        // a jump: down into the knees, up, and down again; a different beat for everybody
        beat = 0.52 + (rnd % 5) * 0.025,
        n = hop / beat,
        up = this.pose === 'cheer' && n < 1 + (rnd % 3) ? Math.sin(Math.PI * clamp(((n % 1) - 0.25) / 0.6)) : 0,
        lift = up * (0.17 + (rnd % 4) * 0.02) * now.cheer,
        crouch = this.pose === 'cheer' ? (0.06 + 0.05 * Math.cos((n % 1) * 6.283)) * now.cheer * (1 - up) : 0,
        // the weight goes from one foot to the other while nothing happens
        calm = (1 - th) * (1 - now.duck) * (1 - now.cheer),
        side = calm * 0.032 * Math.sin(t * 0.43 + rnd) * (0.6 + 0.4 * Math.sin(t * 0.17 + rnd * 2)),
        low = now.duck * 0.36 + crouch + now.drum * 0.3 - K[HY] * th
      root.position.y += lift - low
      root.position.x += side + K[HX] * th
      root.position.z += K[HZ] * th
      if (th > 0.01) spin('Pelvis', Y, K[YAW] * th)
      for (const [s, g] of [
        ['L', 1],
        ['R', -1]
      ]) {
        const foot = J[s + '_Foot'].p0.clone(),
          f = s === 'L' ? K[FL] : K[FR],
          heel = (s === 'L' ? K[STEP] : K[HEEL]) * th
        foot.z += f * th
        foot.x += g * 0.05 * th
        foot.y += lift * 0.92 + heel
        if (low < 0.008 && lift < 0.004 && Math.abs(side) < 0.003 && th < 0.01) continue
        reach(s + '_Thigh', s + '_Calf', s + '_Foot', foot, V(0.14 * g, 0, 1), 1)
        put(
          J[s + '_Foot'].b,
          Q()
            .setFromAxisAngle(Y, g * 0.14 - (s === 'R' ? 0.45 * th : 0))
            .multiply(Q().setFromAxisAngle(X, (s === 'R' ? heel * 5 : 0) + lift * 3))
            .multiply(J[s + '_Foot'].q0),
          1
        )
      }
      if (now.duck > 0.02) {
        spin('Spine1', X, 0.5 * now.duck)
        spin('Spine2', X, 0.4 * now.duck)
      }
      if (now.drum > 0.02) spin('Spine1', X, 0.55 * now.drum)
      if (now.cheer > 0.02) spin('Spine1', X, -0.14 * now.cheer)
      if (now.oops > 0.02) spin('Spine1', X, 0.2 * now.oops)
      if (th > 0.01) {
        spin('Spine', X, 0.45 * K[LEAN] * th)
        spin('Spine1', X, 0.55 * K[LEAN] * th)
        spin('Spine1', Y, 0.45 * K[TWIST] * th)
        spin('Spine2', Y, 0.55 * K[TWIST] * th)
      }
      if (th > 0.01 && bat) {
        const sh = placeOf(J.R_UpperArm.b),
          sweep = shot.type !== 'lob',
          b = K[BA],
          e = K[BE],
          hand = sweep
            ? V(-Math.sin(K[HA]) * K[HR], 0, Math.cos(K[HA]) * K[HR])
            : V(-0.06, -Math.cos(K[HA]) * K[HR], Math.sin(K[HA]) * K[HR]),
          dir = sweep
            ? V(-Math.sin(b) * Math.cos(e), Math.sin(e), Math.cos(b) * Math.cos(e))
            : V(-0.06, -Math.cos(b), Math.sin(b))
        if (sweep) hand.y = K[HH] * top - sh.y
        hand.add(sh)
        arm('R', hand, th)
        const fore = placeOf(J.R_Hand.b).sub(placeOf(J.R_Forearm.b))
        grip(dir, fore, th, bat.position)
        bat.position.addScaledVector(dir.normalize(), GRIP)
        bat.quaternion.setFromUnitVectors(Y, dir)
        // the left hand steadies the thick end until the swing begins
        const l = V(K[LX], K[LY] * top, K[LZ])
        arm('L', l, th)
      }
      const two = (p, w, r = V(-p.x, p.y, p.z)) => {
        arm('L', p, w)
        if (th < 0.5) arm('R', r, w)
      }
      const free = 1 - th
      if (now.cheer > 0.02) {
        // both arms, or one fist: not everybody the same
        const s = 0.06 * Math.sin(t * 9 + rnd)
        if (rnd % 3) two(V(0.27 + s, (1.95 + lift) * top, 0.08), now.cheer, V(-0.25 + s, (1.98 + lift) * top, 0.12))
        else arm('R', V(-0.16, (1.98 + lift + s) * top, 0.16), now.cheer * free)
      }
      if (now.clap > 0.02) two(V(0.03 + 0.1 * Math.abs(Math.sin(t * 9.5 + rnd)), 1.25 * top, 0.33), now.clap)
      if (now.oops > 0.02) two(V(0.125, 1.74 * top, 0.07), now.oops)
      if (now.duck > 0.02) two(V(0.1, placeOf(J.Head.b, p_).y + 0.16, p_.z + 0.05), now.duck)
      if (now.wear > 0.02) two(V(0.15, (1.5 + 0.34 * this.raise) * top, 0.44), now.wear)
      if (now.drum > 0.02) {
        const y = (k) => 0.52 + 0.16 * Math.max(0, Math.cos(this.drum * Math.PI + k))
        two(V(0.13, y(0), 0.47), now.drum, V(-0.13, y(Math.PI), 0.47))
      }
      if (now.fold > 0.02) {
        arm('R', V(0.01, 1.165 * top, female ? 0.17 : 0.195), now.fold, V(-0.7, -1, -0.25))
        arm('L', V(0.0, 1.1 * top, female ? 0.21 : 0.24), now.fold, V(0.7, -1, -0.25))
        for (const [s, g] of [
          ['L', 1],
          ['R', -1]
        ]) {
          spin(s + '_Hand', Y, g * -0.35 * now.fold)
          spin(s + '_Hand', V(0, 0, 1), g * 0.25 * now.fold)
        }
      }
      // one hand talks along
      if (now.chat > 0.02)
        arm(
          'L',
          V(
            0.23 + 0.05 * Math.sin(t * 2.3),
            (1.13 + 0.07 * Math.sin(t * 3.1 + 1) * Math.sin(t * 0.9)) * top,
            0.31 + 0.04 * Math.sin(t * 1.7)
          ),
          now.chat * free
        )
      if (now.point > 0.02) arm('R', V(-0.3, 1.42 * top, 0.52), now.point * free)
      if (now.five > 0.02)
        arm('R', V(-0.2, 1.72 * top, 0.42 + 0.1 * Math.sin(clamp(hop * 4) * Math.PI)), now.five * free)
      if (mug) {
        const w = Math.max(now.mug, now.sip) * free,
          s = now.sip / (now.mug + now.sip + 1e-4)
        mug.visible = w > 0.3
        if (w > 0.02) {
          const mouth = placeOf(J.Head.b, V())
          const p = V(-0.17, 1.13 * top, 0.3).lerp(V(-0.075, mouth.y - 0.035, mouth.z + 0.2), s)
          arm('R', p, w, V(-0.9, -1, -0.1))
          const fore = placeOf(J.R_Hand.b).sub(placeOf(J.R_Forearm.b)),
            dir = V(0.05, 1, 0.1 - 0.85 * s).normalize()
          grip(dir, fore, w, mug.position)
          mug.quaternion.setFromUnitVectors(Y, dir)
        }
      }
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
      // who throws keeps the eyes on the pins while the body turns under the head
      now.yaw += ((th > 0.3 ? clamp(yaw - (K[YAW] + K[TWIST]) * 0.9, -1.25, 1.25) : yaw) - now.yaw) * soft
      now.pitch += (pitch - now.pitch) * soft
      spin('Neck', Y, now.yaw * 0.4)
      spin('Head', Y, now.yaw * 0.6)
      if (now.duck < 0.5) spin('Head', X, now.pitch * 0.5 - 0.16 * now.sip)
    },
    /** a figure that is put away does not finish its last movement when it comes back */
    calm() {
      for (const k in now) now[k] = 0
      this.pose = ''
      this.throwing = false
      shot.u = -1
    },
    free() {
      group.removeFromParent()
      mixer.stopAllAction()
      bat?.removeFromParent()
      mug?.removeFromParent()
      for (const x of own) x.dispose()
      group.traverse((m) => {
        if (m.isSkinnedMesh) return m.skeleton.dispose() // the shape itself belongs to the loaded model
        m.geometry?.dispose()
        m.material?.dispose()
      })
    }
  }
}
