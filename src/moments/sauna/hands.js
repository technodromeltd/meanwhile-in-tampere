import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { packedModels } from '../../packed.js'
import { U } from '../../shared.js'
import { armOf } from './limbs.js'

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

  const make = (S) => {
    const pose = armOf(bone, S),
      { upper } = pose,
      far = new V()
    /** out of the picture */
    pose.hide = () => {
      upper.position.copy(upper.parent.worldToLocal(scene.getWorldPosition(far).setY(far.y - 30)))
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
      const n = U.uNight.value
      mat.emissiveIntensity = 0.1 * n
      // the yellow lamps make skin redder than it is
      mat.color.setRGB(1 - 0.22 * n, 1 + 0.25 * n, 1 + 0.08 * n)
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
