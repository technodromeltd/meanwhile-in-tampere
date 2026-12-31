import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Bone, Vector3 } from 'three'
import { concertSeats } from '../src/concertSeats.js'
import { guitarMotion, alignGuitarPalm } from '../src/laikkuMotion.js'
import { singerFace, vocalPose } from '../src/laikkuFace.js'
import { hairBreeze } from '../src/laikkuHair.js'
import { stageShadows } from '../src/laikkuShadows.js'

const stage = new Vector3(-44.6, 92.12, -103.4)
const bench = { x: -2.18, y: -0.5, z: 8.6, angle: -0.08 }
function setup() {
  const p = stage.clone().add(new Vector3(bench.x - 0.32, bench.y, bench.z - 0.7))
  const S = { p, on: true, speed: 2, vy: 0, cam: 0 }
  return { S, seating: concertSeats(S, stage, [bench]) }
}

test('Laikunlava seats leave room for listeners and face the performance', () => {
  const { S, seating } = setup()
  const { place } = seating.offer()
  assert.ok(S.p.distanceTo(place) < 1.25)
  seating.sit(place)
  assert.ok(S.p.distanceTo(seating.audience[0]) > 0.63)
  assert.equal(S.yaw, Math.atan2(S.p.x - stage.x, S.p.z - stage.z))
  assert.equal(S.speed, 0)
  assert.equal(S.cam, 0)
  assert.equal(seating.offer().s, 'stand up')
})

test('Approach input does not eject the player. Moving again returns them to the aisle', () => {
  const { S, seating } = setup()
  const from = S.p.clone()
  seating.sit(seating.offer().place)
  seating.input({ moving: true })
  S.cam = 1
  seating.input({ moving: false })
  assert.ok(S.concertSeat)
  seating.input({ moving: true })
  assert.equal(S.concertSeat, null)
  assert.deepEqual(S.p, from)
  assert.equal(S.cam, 1)
  assert.equal(seating.offer().s, 'sit down')
})

test('Benches are available only nearby at ground level', () => {
  const { S, seating } = setup()
  S.on = false
  assert.ok(!seating.offer())
  S.on = true
  S.p.y += 2
  assert.ok(!seating.offer())
  S.p.y -= 2
  S.p.z -= 1
  assert.ok(!seating.offer())
})

test('Picking follows the recording clock, settles in silence and repeats on loop', () => {
  const first = guitarMotion(0.29)
  assert.ok(first.stroke > 0)
  assert.ok(guitarMotion(0.39).stroke < 0)
  assert.equal(guitarMotion(256).stroke, 0)
  assert.equal(guitarMotion(0).stroke, 0)
  assert.deepEqual(guitarMotion(0.29), first)
  for (let i = 0; i < 25720; i++) {
    const { stroke, accent, fret } = guitarMotion(i / 100)
    assert.ok(Math.abs(stroke) <= 1 && accent >= 0 && accent <= 1)
    assert.ok(fret >= 0.322 && fret <= 0.398)
  }
})

test('Only visible opaque stage meshes participate in sunlight shadows', () => {
  for (const [visible, transparent] of [
    [true, true],
    [false, false],
    [true, false]
  ]) {
    const mesh = { visible, material: { transparent }, castShadow: false, receiveShadow: false }
    stageShadows(mesh)
    assert.equal(mesh.castShadow, visible && !transparent)
    assert.equal(mesh.receiveShadow, mesh.castShadow)
  }
})

test('The singer keeps both palms facing the strings even when the seated clip twists her wrists', () => {
  const bytes = readFileSync(new URL('../public/photo/models/people/laikunlava.glb', import.meta.url))
  const { nodes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  const point = (joint) => joint.getWorldPosition(new Vector3())
  for (const side of ['L', 'R']) {
    const forearm = new Bone(),
      wrist = new Bone()
    forearm.add(wrist)
    forearm.rotation.set(0.5, -0.4, 0.7)
    const [thumb, index, middle, little] = [0, 1, 2, 4].map((i) => {
      const joint = new Bone()
      joint.position.fromArray(nodes.find((n) => n.name === 'Bip01_' + side + '_Finger' + i).translation)
      wrist.add(joint)
      return joint
    })
    const aim = side === 'L' ? new Vector3(0, 0.07, 0.08) : new Vector3(0.09, -0.09, -0.07)
    aim.normalize()
    wrist.quaternion.setFromUnitVectors(
      middle.position.clone().normalize(),
      aim.clone().applyQuaternion(forearm.quaternion.clone().invert())
    )
    for (const twist of [0, 1.3, Math.PI, -2]) {
      wrist.rotateOnAxis(middle.position.clone().normalize(), twist)
      const before = point(middle)
      alignGuitarPalm(wrist, side, index, middle, little)
      assert.ok(point(middle).distanceTo(before) < 1e-6)
      const direction = side === 'L' ? 'x' : 'y'
      assert.ok(point(thumb)[direction] > point(little)[direction])
      assert.ok(point(index)[direction] > point(little)[direction])
    }
  }
})

const vocalTrack = readFileSync(new URL('../src/laikkuFace.bin', import.meta.url))
test('Finnish vowels, lip closures and instrumental breaks use the recording clock', () => {
  assert.equal(vocalTrack.length, 257.2 * 50 * 5)
  const pose = (t) => vocalPose(vocalTrack, t)
  for (const time of [0, 11, 17, 61, 89, 99, 180, 189, 245, 257.2]) {
    assert.equal(pose(time).open, 0)
    assert.equal(pose(time).voice, 0)
  }
  assert.ok(pose(13.07).open > 0.7)
  assert.ok(pose(13.26).spread > 0.65)
  assert.ok(pose(65).round > 0.85)
  for (const time of [19.29, 21.64, 66.97]) {
    assert.ok(pose(time).seal > 0.9)
    assert.ok(pose(time).open < 0.04)
  }
  assert.ok(pose(239.4).open > 0.55)
  assert.ok(pose(241.5).open < 0.03)
})

test('The dedicated facial skeleton sings, blinks and returns to the same pose on replay', () => {
  const bytes = readFileSync(new URL('../public/photo/models/people/laikunlava.glb', import.meta.url))
  const { nodes, scenes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  function build(i) {
    const n = nodes[i],
      b = new Bone()
    b.name = n.name
    if (n.translation) b.position.fromArray(n.translation)
    if (n.rotation) b.quaternion.fromArray(n.rotation)
    for (const child of n.children || []) b.add(build(child))
    return b
  }
  const body = build(scenes[0].nodes[0])
  const animate = singerFace(body, vocalTrack)
  const point = (name) => body.getObjectByName('Bip01_' + name).getWorldPosition(new Vector3())
  animate(0)
  const eye = point('LEyeBlinkTop'),
    lip = point('MBottomLip')
  animate(13.07)
  assert.ok(point('MBottomLip').y < lip.y - 0.01)
  animate(18.98)
  assert.ok(point('LEyeBlinkTop').y < eye.y - 0.008)
  animate(65)
  assert.ok(point('MUpperLip').z > 0.062)
  animate(0)
  assert.deepEqual(point('LEyeBlinkTop'), eye)
  assert.deepEqual(point('MBottomLip'), lip)
})

test('Only the loose strands carry the four wind shapes on the head', () => {
  const b = readFileSync(new URL('../public/photo/models/people/laikunlava.glb', import.meta.url))
  const { nodes, meshes } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
  const head = nodes.find((n) => n.name === 'Bip01_Head')
  const hair = (name) => meshes[nodes[head.children.find((i) => nodes[i].name === name)].mesh]
  assert.deepEqual(hair('Wisps').extras.targetNames, ['Bend', 'Lift', 'Wave', 'Ripple'])
  assert.ok(hair('Wisps').primitives[0].targets.every((target) => Number.isInteger(target.POSITION)))
  assert.equal(hair('Strands').primitives[0].targets, undefined)
})

test('The breeze varies with time, follows turns and settles consistently across frame rates', () => {
  const w = [],
    still = [],
    move = hairBreeze(w),
    steady = hairBreeze(still)
  const tick = (yaw) => {
    move(1 / 60, yaw, 0)
    steady(1 / 60, 0, 0)
  }
  tick(0)
  tick(0.12)
  assert.ok(w[0] < still[0] - 0.2)
  const paused = w.slice()
  move(0, 0.12, 0)
  assert.deepEqual(w, paused)
  for (let i = 0; i < 118; i++) tick(0.12)
  assert.ok(Math.abs(w[0] - still[0]) < 0.001)
  assert.ok(Math.abs(w[2] - paused[2]) > 0.1)
  for (const fps of [30, 120]) {
    const weights = [],
      step = hairBreeze(weights)
    for (let i = 0; i < fps * 2; i++) step(1 / fps, 0, 0)
    weights.forEach((v, i) => assert.ok(Math.abs(v - still[i]) < 0.015))
  }
  move(3, -1, 1, 2)
  assert.ok(w.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.24))
})
