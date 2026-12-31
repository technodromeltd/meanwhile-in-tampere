import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DirectionalLight, Group, PerspectiveCamera, Ray, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { removeFrame } from '../src/churchwindows.js'
import { build } from '../src/churchgeo.js'
import { ChurchLight } from '../src/churchlight.js'
import { AirLight } from '../src/air.js'

const atlas = JSON.parse(readFileSync(new URL('../public/photo/church/art.json', import.meta.url)))
const room = await build(atlas, () => {})

test('cathedral fittings share the existing batches and preserve the baked lightmap', () => {
  // The two shipped irradiance textures depend on every patch staying in the
  // same place. Update this fingerprint only with a new pair of bakes.
  const layout = createHash('sha256').update(JSON.stringify(room.rects)).digest('hex')
  assert.equal(layout, '6a72b9d51d6a94df367c04695b73f68ba33fdc952aa066445bbe396d03dee5b1')
  assert.deepEqual(Object.keys(room.M), ['paint', 'photo', 'glow'])
  for (const m of Object.values(room.M)) {
    for (const a of [m.p, m.n, m.t, m.q, m.c]) assert.ok(a.every(Number.isFinite))
    assert.ok(m.i.every((i) => i >= 0 && i < m.nv))
  }
})

test('pew arms have four open mortises and the chancel screens are not seats', () => {
  const centre = room.rows.filter(([, , a]) => a < 2)
  assert.ok(centre.length > 0 && centre.every(([, z]) => z < 32))
  // Look across the first armrest from the aisle. Trace just the short
  // segment through the end, before the next support or the far end.
  const g = room.M.paint,
    near = []
  const vertex = (i) => new Vector3().fromArray(g.p, i * 3)
  for (let i = 0; i < g.i.length; i += 3) {
    const a = vertex(g.i[i])
    if (a.x < 1 || a.x > 1.3 || a.z < 7 || a.z > 7.7) continue
    near.push([a, vertex(g.i[i + 1]), vertex(g.i[i + 2])])
  }
  const hit = new Vector3()
  for (let i = 0; i < 9; i++) {
    const d = 0.14 + 0.061 * Math.floor(i / 2) + (i % 2 ? 0.0485 : 0.018)
    const ray = new Ray(new Vector3(1, 0.568 - (d - 0.14) * (0.06 / 0.28), 7.2 + d), new Vector3(1, 0, 0))
    const blocked = near.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.x < 1.23)
    assert.equal(blocked, i % 2 === 0)
  }
})

test('there is room to walk past the piano to the pulpit and Garden of Death', () => {
  const walk = (x, z) => {
    for (const [x0, z0, x1, z1] of room.W0) {
      const d = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))
      assert.ok(d >= 0.24, `blocked at ${x}, ${z}`)
    }
  }
  const route = [
    [0, 6],
    [0, 34.45],
    [3.97, 34.45],
    [3.97, 33.36],
    [7.8, 33.36],
    [7.8, 34.4],
    [10.35, 34.4]
  ]
  for (let i = 1; i < route.length; i++) {
    const [x, z] = route[i - 1],
      [a, b] = route[i]
    const n = Math.ceil(Math.hypot(x - a, z - b) / 0.05)
    for (let j = 0; j <= n; j++) walk(x + ((a - x) * j) / n, z + ((b - z) * j) / n)
  }
  const garden = room.spots.find((o) => o.id === 'garden')
  assert.equal(garden.l, 0)
  assert.ok(Math.hypot(garden.x - 10.35, garden.z - 34.4) < garden.r)
})

test('the glass projection follows the sun and the indoor air pass lasts just one frame', () => {
  const camera = new PerspectiveCamera(),
    group = new Group(),
    sky = { sun: new DirectionalLight() }
  const air = new AirLight({ camera, standardCompositerMaterial: { uniforms: {}, fragmentShader: '' } }, sky, {}),
    scene = { width: 1200, height: 800, depthTexture: {} }
  const dir = new Vector3(0.3, 0.5, 1).normalize()
  const u = { uSunD: { value: dir }, uSunC: { value: new Vector3(1, 1, 1) } }
  const light = new ChurchLight(group, u, false, atlas)
  const draws = []
  let target = scene
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (t) => {
      target = t
    },
    render: () => draws.push(target)
  }
  light.prepare(renderer, camera, air, 0)
  assert.equal(target, scene)
  const a = light.centre.clone().applyMatrix4(u.toWindow.value)
  const b = light.centre.clone().addScaledVector(dir, 10).applyMatrix4(u.toWindow.value)
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6 && b.z < a.z)
  air.draw(renderer, scene)
  assert.equal(light.quad.material.uniforms.sceneZ.value, scene.depthTexture)
  assert.deepEqual(air.size.toArray(), [600, 400])
  assert.equal(target, scene)
  light.prepare(renderer, camera, air, 1)
  air.draw(renderer, scene)
  assert.deepEqual(draws, [light.map, air.target, air.target])
  dir.x *= -1
  light.prepare(renderer, camera, air, 2)
  air.draw(renderer, scene)
  assert.equal(draws[3], light.map)
  u.uSunC.value.setScalar(0)
  light.prepare(renderer, camera, air, 3)
  air.draw(renderer, scene)
  assert.equal(draws.length, 5)
  assert.equal(air.size.x, 0)
  assert.equal(light.dust.visible, false)
})

test('the three rose windows replace only their original grid frames', async () => {
  const data = readFileSync(new URL('../public/photo/citymodel/glb/cathedral.glb', import.meta.url))
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')
  scene.updateMatrixWorld(true)
  let removed = 0,
    kept = 0
  const centre = new Vector3(),
    vertex = new Vector3()
  scene.getObjectByName('cathedral_lod0').traverse((mesh) => {
    if (mesh.material?.name !== 'frame_brown') return
    const { index, attributes } = mesh.geometry
    for (let i = 0; i < index.count; i += 3) {
      centre.setScalar(0)
      for (let j = i; j < i + 3; j++) centre.add(vertex.fromBufferAttribute(attributes.position, index.getX(j)))
      centre.divideScalar(3).applyMatrix4(mesh.matrixWorld)
      if (removeFrame(centre.x, centre.y, centre.z)) removed++
      else kept++
    }
  })
  assert.equal(removed, 3 * 256)
  assert.ok(kept > 0)
})
