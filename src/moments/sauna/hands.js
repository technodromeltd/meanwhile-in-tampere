import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { packedModels } from '../../packed.js'
import { U } from '../../shared.js'

// The bather's own arms: hands and bare forearms of one of the people of the city. Only the skin of the arms is kept, so there is
// nothing else of him to hide. Each arm hangs from a shoulder one gives it; two bones are solved for the palm and the fingers close.
const V = T.Vector3,
  SLEEVE = 0.56, // from here down the picture of his clothes is arm, from SKIN on a bare one: the skin is drawn out over the sleeve
  SKIN = 0.645,
  // the two arms in that picture (2048 x 1024), put side by side
  CUT = [
    [0, 344],
    [704, 320]
  ]
const crop = (t, colour) => {
  const src = t.image,
    k = src.width / 2048,
    c = document.createElement('canvas'),
    x = c.getContext('2d')
  c.width = 688 * k
  c.height = 384 * k
  CUT.forEach(([from, w], i) => x.drawImage(src, from * k, 640 * k, w * k, 384 * k, i * 344 * k, 0, w * k, 384 * k))
  const o = new T.CanvasTexture(c)
  o.flipY = false
  if (colour) o.colorSpace = T.SRGBColorSpace
  o.anisotropy = 4
  t.dispose()
  src.close?.()
  return o
}

export async function makeHands(name = 'm01') {
  const loader = packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)),
    { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'photo/models/people/' + name + '.glb'),
    body = new T.Group(),
    bone = (n) => scene.getObjectByName('Bip01_' + n),
    skin = scene.getObjectByName('LOD0')
  for (const l of ['LOD1', 'LOD2']) scene.getObjectByName(l)?.removeFromParent()
  body.name = 'sauna hands'
  body.add(scene)
  body.updateMatrixWorld(true)
  // only what hangs on the bones of an arm and is bare
  const g = skin.geometry,
    uv = g.attributes.uv,
    { skinIndex, skinWeight } = g.attributes,
    arm = skin.skeleton.bones.map((b) => /UpperArm|Forearm|Hand|Finger/.test(b.name)),
    ok = new Uint8Array(uv.count),
    put = new Float32Array(uv.count * 2),
    keep = []
  for (let i = 0; i < uv.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (arm[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k)
    const x = uv.getX(i) * 2048,
      y = uv.getY(i)
    ok[i] = w > 0.7 && y > SLEEVE ? 1 : 0
    put[i * 2] = (x < 512 ? x : x - 704 + 344) / 688
    put[i * 2 + 1] = (Math.max(y, SKIN + 0.008) * 1024 - 640) / 384
  }
  for (let i = 0; i < g.index.count; i += 3) {
    const t = [0, 1, 2].map((k) => g.index.getX(i + k))
    if (t.every((k) => ok[k])) keep.push(...t)
  }
  g.setIndex(keep)
  g.setAttribute('uv', new T.BufferAttribute(put, 2))
  const old = skin.material,
    map = crop(old.map, true),
    normalMap = crop(old.normalMap)
  old.roughnessMap?.dispose()
  old.roughnessMap?.image?.close?.()
  old.dispose()
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap,
    roughness: 0.46,
    emissive: 0xffc08a,
    emissiveMap: map,
    emissiveIntensity: 0
  })
  skin.material = mat
  skin.frustumCulled = false
  skin.castShadow = skin.receiveShadow = true

  const a = new V(),
    b = new V(),
    c = new V(),
    d = new V(),
    e = new V(),
    q = new T.Quaternion(),
    p = new T.Quaternion(),
    r = new T.Quaternion(),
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
  const make = (S) => {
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
      want = new V()
    const flat = (x, y, out) => {
      side.copy(y).addScaledVector(x, -y.dot(x)).normalize()
      return out.makeBasis(x, side, n2.crossVectors(x, side))
    }
    const pose = ({ shoulder, palm, dir, face, out, curl = 0.9, thumb = curl, spread = 0 }) => {
      for (const [j, o] of rest) j.quaternion.copy(o)
      upper.parent.updateWorldMatrix(true, false)
      upper.position.copy(upper.parent.worldToLocal(a.copy(shoulder)))
      upper.updateWorldMatrix(false, true)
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
          twist(j, q.setFromAxisAngle(want, sign * curl * [1.15, 1.45, 0.85][k] * (1 + 0.05 * (i - 2))))
        })
      const [t0, t1, t2] = fingers[0]
      if (t0) twist(t0, q.setFromAxisAngle(dir, sign * -0.55 * thumb))
      if (t1) twist(t1, q.setFromAxisAngle(face, sign * 0.5 * thumb))
      if (t2) twist(t2, q.setFromAxisAngle(face, sign * 0.55 * thumb))
    }
    pose.reach = l1 + l2 + 0.06
    /** out of the picture */
    pose.hide = () => {
      upper.position.copy(upper.parent.worldToLocal(a.copy(scene.getWorldPosition(b)).setY(b.y - 30)))
      upper.updateWorldMatrix(false, true)
    }
    return pose
  }
  return {
    body,
    skin,
    mat,
    right: make('R'),
    left: make('L'),
    /** where they are needed: near the place, so that the numbers stay small */
    stand(v) {
      body.position.copy(v)
      body.updateMatrixWorld(true)
      mat.emissiveIntensity = 0.1 * U.uNight.value
    }
  }
}
/** how a hand holds something round: at: a point of its middle line, axis: that line towards the fingertips' side, face: where the palm
 * looks, r: how thick it is, slant: how much the hand crosses it */
export function grip(o, at, axis, face, r, slant, side) {
  o.face.copy(face).addScaledVector(axis, -face.dot(axis)).normalize()
  o.dir.copy(axis).applyAxisAngle(o.face, side * slant)
  o.palm.copy(at).addScaledVector(o.face, -r).addScaledVector(o.dir, -0.012)
  return o
}
