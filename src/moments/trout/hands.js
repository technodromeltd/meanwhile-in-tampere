import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { packedModels } from '../../packed.js'
import { U } from '../../shared.js'

// The player's own arms: one of the people of the city without his head, standing where the eyes are. Shoulder and elbow are solved
// for a place of the palm, the hand is turned by two directions, the fingers close by degrees.
const V = T.Vector3,
  Q = T.Quaternion
export async function makeHands(name = 'm03') {
  const loader = packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)),
    { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'photo/models/people/' + name + '.glb'),
    body = new T.Group(),
    bone = (n) => scene.getObjectByName('Bip01_' + n)
  body.add(scene)
  for (const l of ['LOD1', 'LOD2']) {
    const m = scene.getObjectByName(l)
    if (m) m.visible = false
  }
  const skin = scene.getObjectByName('LOD0'),
    mat = skin.material
  skin.frustumCulled = false
  skin.receiveShadow = true
  // only the arms are drawn: when one leans forward nobody wants to look into his own collar
  const ours = new Set()
  for (const s of ['R', 'L']) bone(s + '_UpperArm').traverse((o) => ours.add(skin.skeleton.bones.indexOf(o)))
  const { skinIndex: si, skinWeight: sw } = skin.geometry.attributes,
    part = new Float32Array(si.count)
  for (let i = 0; i < si.count; i++)
    for (let k = 0; k < 4; k++) if (ours.has(si.getComponent(i, k))) part[i] += sw.getComponent(i, k)
  skin.geometry.setAttribute('aArm', new T.BufferAttribute(part, 1))
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aArm; varying float vArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArm=aArm;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vArm;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif(vArm<.4) discard;')
  }
  mat.customProgramCacheKey = () => 'troutarm'
  mat.emissive.set(0xffdfb8)
  mat.emissiveMap = mat.map
  mat.emissiveIntensity = 0
  bone('Head').scale.setScalar(0.001)
  body.updateMatrixWorld(true)
  const a = new V(),
    b = new V(),
    c = new V(),
    d = new V(),
    e = new V(),
    q = new Q(),
    p = new Q(),
    r = new Q(),
    m1 = new T.Matrix4(),
    m2 = new T.Matrix4()
  // turn a joint in the space of the world
  const twist = (j, by) => {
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
  const arm = (S) => {
    const upper = bone(S + '_UpperArm'),
      elbow = bone(S + '_Forearm'),
      hand = bone(S + '_Hand'),
      fingers = [0, 1, 2, 3, 4].map((i) => ['', '1', '2'].map((k) => bone(S + '_Finger' + i + k))),
      rest = [upper, elbow, hand, ...fingers.flat()].filter(Boolean).map((j) => [j, j.quaternion.clone()]),
      l1 = upper.getWorldPosition(new V()).distanceTo(elbow.getWorldPosition(new V())),
      l2 = elbow.getWorldPosition(new V()).distanceTo(hand.getWorldPosition(new V())),
      sign = S === 'R' ? 1 : -1,
      wrist = new V(),
      knee = new V(),
      side = new V()
    /** palm: middle of the palm; dir: wrist to knuckles; face: where the palm looks; curl: 0 flat to 1 fist; out: where the elbow goes */
    return (palm, dir, face, curl, out, thumb = curl) => {
      for (const [j, o] of rest) j.quaternion.copy(o)
      upper.updateWorldMatrix(true, true)
      wrist.copy(palm).addScaledVector(dir, -0.085).addScaledVector(face, -0.022)
      upper.getWorldPosition(d)
      e.copy(wrist).sub(d)
      const len = Math.min(l1 + l2 - 0.002, e.length()),
        f = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
      e.normalize()
      knee.copy(out).addScaledVector(e, -out.dot(e)).normalize()
      knee
        .multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - f * f)))
        .addScaledVector(e, f)
        .add(d)
      aim(upper, elbow, knee)
      aim(elbow, hand, wrist)
      // the hand: its own two directions now, and those wanted
      hand.getWorldPosition(a)
      const now = fingers[2][0].getWorldPosition(new V()).sub(a).normalize(),
        across = fingers[1][0].getWorldPosition(new V()).sub(fingers[4][0].getWorldPosition(new V())),
        flat = (x, y, out_) =>
          out_.makeBasis(
            x,
            side.copy(y).addScaledVector(x, -y.dot(x)).normalize().clone(),
            new V().crossVectors(x, side)
          )
      const want = new V().crossVectors(dir, face).multiplyScalar(sign)
      flat(now, across, m1)
      flat(dir, want, m2)
      twist(hand, q.setFromRotationMatrix(m2.multiply(m1.transpose())))
      // fingers close round the line across the palm
      for (let i = 1; i <= 4; i++)
        fingers[i].forEach((j, k) => {
          if (j) twist(j, q.setFromAxisAngle(want, sign * curl * [1.15, 1.45, 0.85][k] * (1 + 0.04 * (i - 2))))
        })
      const [t0, t1, t2] = fingers[0]
      if (t0) twist(t0, q.setFromAxisAngle(dir, sign * -0.55 * thumb))
      if (t1) twist(t1, q.setFromAxisAngle(face, sign * 0.5 * thumb))
      if (t2) twist(t2, q.setFromAxisAngle(face, sign * 0.55 * thumb))
    }
  }
  return {
    body,
    right: arm('R'),
    left: arm('L'),
    /** feet at (x, y, z), looking along yaw */
    stand(x, y, z, yaw) {
      body.position.set(x, y, z)
      body.rotation.y = yaw + Math.PI
      body.updateMatrixWorld(true)
      mat.emissiveIntensity = 0.13 * U.uNight.value
    }
  }
}
