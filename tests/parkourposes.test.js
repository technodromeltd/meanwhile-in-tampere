import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DataTexture, DataUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { Parkour } from '../src/parkour.js'
import { Holds, boundPath, contact } from '../src/parkourholds.js'
import {
  barAngle,
  fits,
  scooterFit,
  motorcycleFit,
  pedalPosition,
  rake,
  steeringPivot,
  steeringAxis
} from '../src/cyclefit.js'
import { parkourPoses } from '../src/parkourposes.js'

// Use the shipped bind skeleton, without fetching or decoding meshes and textures.
const read = (file) => readFileSync(new URL('../public/photo/models/people/' + file, import.meta.url))
const glb = read('m07.glb'),
  model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
const { width, bones, clips } = JSON.parse(read('anim.json')),
  nodes = model.nodes
function visit(i, parent) {
  const n = nodes[i]
  const local = n.matrix
    ? new Matrix4().fromArray(n.matrix)
    : new Matrix4().compose(
        new Vector3(...(n.translation || [])),
        new Quaternion(...(n.rotation || [])),
        new Vector3(...(n.scale || [1, 1, 1]))
      )
  n.w = parent.clone().multiply(local)
  n.children?.forEach((b) => visit(b, n.w))
}
model.scenes[0].nodes.forEach((i) => visit(i, new Matrix4()))
const bind = bones.map((name) => new Vector3().setFromMatrixPosition(nodes.find((n) => n.name === name).w))
const stride = width * 4
function rig() {
  const data = new Uint16Array(stride * 3),
    idle = clips.m.idle.row * stride * 2
  const bytes = read('anim.bin')
  data.set(new Uint16Array(bytes.buffer, bytes.byteOffset + idle, stride))
  const tex = new DataTexture(data, width, 3),
    animate = parkourPoses(bones, nodes, tex, 1)
  function sample(k, feet = new Vector3(), dt = 0.1, runner) {
    const gait = [0, 0, 0, 0]
    if (!animate(k, feet, 0, dt, gait, [0], runner)) return null
    assert.deepEqual(gait, [1, 1, 0, 0])
    const pose = {}
    bones.forEach((name, i) => {
      const start = stride + 12 * i
      const rows = Array.from(data.subarray(start, start + 12), DataUtils.fromHalfFloat)
      const m = new Matrix4().set(...rows, 0, 0, 0, 1)
      assert.ok(Math.abs(m.determinant() - 1) < 0.004, name + ' lost its rigid transform')
      pose[name.slice(6)] = bind[i].clone().applyMatrix4(m)
    })
    return pose
  }
  return { sample, tex }
}

test('the rider follows the cranks and both steered grips on each bicycle', () => {
  const axis = new Vector3(0, 1, -rake).normalize()
  for (const fit of Object.values(fits)) {
    const { sample } = rig()
    const b = { kind: 'bike', fit, power: 1, v: 5, plant: 0, step: 0, roll: 0.25, bracing: 0, yawRate: 0.6 }
    const pivot = steeringPivot(fit, new Vector3()),
      [x, y, z] = fit.grip
    for (const steer of [0, -0.28, 0.28, 0.72, -0.72])
      for (let j = 0; j < 12; j++) {
        Object.assign(b, { steer, phase: j / 12 })
        const pose = sample(b)
        for (const [s, id] of [
          [1, 'L_'],
          [-1, 'R_']
        ]) {
          const pedal = pedalPosition(b, s, new Vector3())
          const grip = new Vector3(fit.x + x * s, y, z).sub(pivot).applyAxisAngle(axis, steer).add(pivot)
          const wrist = pose[id + 'Hand'],
            toe = pose[id + 'Toe0']
          assert.ok(wrist.distanceTo(grip) < 0.085 && wrist.y > grip.y)
          assert.ok(toe.distanceTo(pedal) < 0.06 && toe.y > pedal.y)
        }
      }
    const stopped = sample({ ...b, v: 0, plant: 1, power: 0, yawRate: 0, roll: 0, steer: 0 })
    assert.ok(Math.abs(stopped.L_Toe0.y) < 0.012 && stopped.R_Toe0.y > 0.12)
  }
})

test('hands wrap around the turning bars in both views and the torso balances against the bank', () => {
  for (const fit of [...Object.values(fits), scooterFit]) {
    const { sample } = rig()
    const pivot = steeringPivot(fit, new Vector3()),
      axis = steeringAxis(fit, new Vector3())
    const [x, y, z] = fit.grip
    for (const sign of [-1, 1])
      for (const eyeLocal of [null, new Vector3(-sign * 0.08, fit.deck ? 1.71 : 1.55, -0.22)]) {
        const steer = sign * 0.14
        const pose = sample({
          kind: fit.deck ? 'scooter' : 'bike',
          fit,
          steer,
          roll: sign * 0.3,
          yawRate: sign * 0.55,
          phase: 0.5,
          v: 5,
          plant: 0,
          power: 0.6,
          step: 0,
          bracing: 0,
          eyeLocal
        })
        // In vehicle coordinates the head stays a little farther out than the hips.
        const offset = (pose.Pelvis.x - pose.Head.x) * sign
        assert.ok(offset > 0.015 && offset < 0.11)
        for (const [s, id] of [
          [1, 'L_'],
          [-1, 'R_']
        ]) {
          const grip = new Vector3(fit.x + x * s, y, z)
          const atBar = (joint) => pose[id + joint].clone().sub(pivot).applyAxisAngle(axis, -steer).add(pivot).sub(grip)
          const knuckle = atBar('Finger2'),
            tip = atBar('Finger22')
          assert.ok(knuckle.y > 0 && tip.y < 0 && tip.length() < 0.04)
          assert.ok(atBar('Hand').length() < 0.084)
        }
      }
  }
})

test('motorcyclist reaches the turning throttle and brake, holds the pegs and puts a boot down at rest', () => {
  const { sample } = rig()
  const fit = motorcycleFit
  const pivot = steeringPivot(fit, new Vector3()),
    axis = steeringAxis(fit, new Vector3())
  const b = {
    kind: 'motorcycle',
    fit,
    v: 12,
    step: 0,
    phase: 0.21,
    power: 1,
    plant: 0,
    roll: 0,
    yawRate: 0,
    bracing: 0
  }
  for (const eyeLocal of [null, new Vector3(0, 1.48, -0.292)])
    for (const steer of [-0.575, -0.5, -0.14, 0, 0.14, 0.5, 0.575])
      for (const brake of [0, 1]) {
        const rider = {
          ...b,
          steer,
          eyeLocal,
          bracing: brake,
          power: 1 - brake,
          roll: steer * 0.52,
          yawRate: steer * 2.5
        }
        const pose = sample(rider)
        for (const [s, id] of [
          [1, 'L_'],
          [-1, 'R_']
        ]) {
          const wrist = pose[id + 'Hand'].clone().sub(pivot).applyAxisAngle(axis, -barAngle(rider)).add(pivot)
          const grip = new Vector3(s * fit.grip[0], fit.grip[1], fit.grip[2])
          assert.ok(
            wrist.distanceTo(grip) < 0.087,
            id + ' hand lost grip at ' + steer + ' by ' + wrist.distanceTo(grip)
          )
          const toe = pose[id + 'Toe0'],
            peg = new Vector3(s * fit.peg[0], fit.peg[1], fit.peg[2])
          assert.ok(
            toe.distanceTo(peg) < 0.071 && toe.y >= peg.y,
            id + ' toe relative to peg ' + toe.sub(peg).toArray()
          )
        }
      }
  const stop = sample({ ...b, steer: 0, v: 0, plant: 1, power: 0 })
  assert.ok(Math.abs(stop.L_Toe0.y) < 0.016 && stop.R_Toe0.y > 0.3)
})

test('scooter stance keeps the front shoe planted during push-off and flexes both knees on braking', () => {
  const { sample } = rig()
  const b = {
    kind: 'scooter',
    fit: scooterFit,
    v: 0,
    phase: 0,
    plant: 1,
    step: 0,
    steer: 0,
    roll: 0,
    power: 0,
    bracing: 0,
    yawRate: 0
  }
  const idle = sample(b),
    push = sample({ ...b, kick: 0.24, power: 1 })
  const cruise = sample({ ...b, v: 6, plant: 0 }),
    brake = sample({ ...b, v: 4, plant: 0, bracing: 1 })
  assert.ok(Math.abs(idle.R_Toe0.y) < 0.012 && Math.abs(push.R_Toe0.y) < 0.012)
  assert.ok(push.R_Toe0.z < idle.R_Toe0.z - 0.22)
  for (const pose of [idle, push, cruise, brake]) assert.ok(pose.L_Toe0.distanceTo(cruise.L_Toe0) < 0.002)
  for (const id of ['L_', 'R_']) {
    assert.ok(Math.abs(cruise[id + 'Toe0'].y - scooterFit.deck) < 0.01)
    assert.ok(brake[id + 'Toe0'].distanceTo(cruise[id + 'Toe0']) < 0.002)
    assert.ok(brake[id + 'Calf'].z > cruise[id + 'Calf'].z)
  }
  assert.ok(cruise.L_Toe0.z > cruise.R_Toe0.z + 0.2 && brake.Pelvis.y < cruise.Pelvis.y - 0.07)
})

test('hanging on an oblique facade keeps wrists on the edge and toes braced', () => {
  const { sample } = rig(),
    yaw = 1.27,
    feet = new Vector3(172, 12, -86)
  const grip = feet.clone().add(new Vector3(-0.39 * Math.sin(yaw), 1.94, -0.39 * Math.cos(yaw)))
  const pose = sample({ kind: 'hang', phase: 1, yaw, grip }, feet)
  for (const side of ['L_', 'R_']) {
    const wrist = pose[side + 'Hand'],
      knuckle = pose[side + 'Finger2']
    assert.ok(Math.abs(wrist.y - 1.965) < 0.005 && Math.abs(Math.abs(wrist.x) - 0.235) < 0.005)
    assert.ok(wrist.z < 0.39 && knuckle.z > 0.39)
    assert.ok(Math.abs(pose[side + 'Toe0'].z - 0.39) < 0.01)
    assert.ok(pose[side + 'Calf'].z < 0.33)
  }
})

test('bounds release the previous ledge and reach the next with separate hand timing', () => {
  const { sample } = rig(),
    feet = new Vector3()
  for (const style of ['up', 'down', 'across', 'plant', 'catch']) {
    const height = style === 'down' ? -1.6 : style === 'across' ? 0.15 : style === 'catch' ? 0.05 : 1.3
    const wall = { nx: 0, nz: 1 },
      to = new Vector3(style === 'across' ? -2.12 : -0.14, height, 0)
    const source = style === 'plant' || style === 'catch' ? null : new Vector3(0, 1.94, -0.39)
    const grip = { x: to.x, y: to.y + 1.94, z: -0.39, span: 0.16 }
    const m = {
      kind: 'bound',
      style,
      side: -1,
      wall,
      grip,
      yaw: 0,
      source,
      from: new Vector3(),
      duration: style === 'catch' ? 0.19 : 0.68,
      arc: 0.16,
      to
    }
    let prev
    for (let i = 0; i <= 160; i++) {
      m.phase = i / 160
      m.travel = boundPath(m, m.phase, feet)
      const pose = sample(m, feet)
      if (prev)
        for (const bone of ['R_Hand', 'L_Hand', 'L_Calf', 'R_Calf']) {
          assert.ok(prev[bone].distanceTo(pose[bone]) < 0.085, `${style} ${bone} at ${m.phase}`)
        }
      if (source && m.phase < 0.18) assert.ok(Math.abs(feet.y + pose.R_Hand.y - source.y - 0.025) < 0.01)
      if (source && i === 80) {
        if (style === 'up') assert.ok(Math.abs(feet.y + pose.R_Hand.y - source.y - 0.025) < 0.007)
        else assert.ok(feet.z - pose.R_Hand.z > grip.z + 0.25)
      }
      if (style === 'plant' && i === 28) assert.ok(Math.abs(feet.z - pose.L_Toe0.z - grip.z) < 0.015)
      if (m.phase >= 0.94)
        for (const s of [1, -1]) {
          const wrist = s === 1 ? pose.L_Hand : pose.R_Hand
          assert.ok(Math.abs(feet.x - wrist.x - grip.x + s * grip.span) < 0.007)
          assert.ok(Math.abs(feet.y + wrist.y - grip.y - 0.025) < 0.007)
        }
      prev = pose
    }
  }
})

test('pulls lock the wrist and ball of each foot in the world while the hips rise', () => {
  const yaw = 0.73,
    nx = Math.sin(yaw),
    nz = Math.cos(yaw)
  const wall = { x: 5, z: -16, nx, nz, tx: nz, tz: -nx, t: 4 }
  const edges = [0.19, 1.94, 3.74, 5.49, 5.89].map((y, id) => ({
    y,
    id,
    lo: 3.4,
    hi: 4.6,
    depth: id % 2 ? 0.14 : 0.17,
    kind: id % 2 ? 'lintel' : 'sill'
  }))
  const feet = new Vector3(wall.x + nx * 0.53, 0, wall.z + nz * 0.53)
  const game = { S: { p: feet }, lead: 1, clear: () => true }
  const holds = new Holds(game, { near: (b, lo, hi) => edges.filter((f) => f.y >= lo && f.y <= hi) })
  const { sample } = rig()
  let source = contact(wall, edges[1]),
    last
  for (const edge of edges.slice(2)) {
    const m = holds.plan(wall, contact(wall, edge), source, 'up', 0, 1.14)
    Object.assign(m, { kind: 'bound', yaw })
    const world = (v, g) => new Vector3(g.x - nz * v.x - nx * v.z, g.y + v.y, g.z + nx * v.x - nz * v.z)
    const poses = []
    for (let i = 0; i <= 100; i++) {
      m.phase = i / 100
      m.travel = boundPath(m, m.phase, feet)
      const pose = sample(m, feet)
      for (const key of Object.keys(pose)) pose[key] = world(pose[key], feet)
      poses.push(pose)
    }
    if (last)
      for (const name of ['Pelvis', 'L_Hand', 'R_Hand', 'R_Calf', 'L_Calf', 'R_Toe0', 'L_Toe0']) {
        assert.ok(last[name].distanceTo(poses[0][name]) < 0.003, name + ' popped on transfer')
      }
    const fixed = (name, point, from, to) => {
      for (let i = from; i <= to; i++) assert.ok(poses[i][name].distanceTo(point) < 0.007, name + ' slipped at ' + i)
    }
    const power = m.side === 1 ? 'L_' : 'R_',
      opposite = m.side === 1 ? 'R_' : 'L_'
    const wrist = world({ x: m.side * source.span, y: 0.025, z: -0.044 }, source)
    if (m.brace) {
      fixed(power + 'Hand', wrist, 5, 50)
      fixed(power + 'Toe0', world(source.stance.high, source), 5, 31)
      fixed(opposite + 'Toe0', world(m.brace, source), 33, 58)
      assert.ok(m.grip.stance.low.shelf)
      fixed(power + 'Toe0', world(m.grip.stance.low, m.grip), 65, 98)
      const arm = (i) => poses[i][power + 'UpperArm'].distanceTo(poses[i][power + 'Hand'])
      const leg = (i) => poses[i][power + 'Thigh'].distanceTo(poses[i][power + 'Foot'])
      assert.ok(poses[31].Pelvis.y - poses[5].Pelvis.y > 0.35)
      assert.ok(leg(31) - leg(5) > 0.25, 'knee should straighten against the planted toe')
      assert.ok(arm(5) - arm(31) > 0.17 && arm(50) - arm(31) > 0.2, 'pull, then press')
    } else {
      // On a short step the leading hand can catch before the other releases.
      fixed(power + 'Hand', wrist, 70, 73)
      fixed(opposite + 'Hand', world({ x: -m.side * m.grip.span, y: 0.025, z: -0.044 }, m.grip), 70, 73)
    }
    last = poses[100]
    source = m.grip
  }
})

test('a hard catch swings the feet while the palms stay planted', () => {
  const { sample } = rig(),
    grip = { x: 0, y: 1.94, z: -0.39 }
  const m = { kind: 'hang', phase: 0.5, caught: true, impact: 9, grip, yaw: 0 }
  const hit = sample(m, new Vector3(0, -0.06, 0.16)),
    rest = sample({ ...m, phase: 1 })
  assert.ok(hit.R_Foot.z < rest.R_Foot.z - 0.2)
  assert.ok(Math.abs(hit.R_Hand.y - 0.06 - rest.R_Hand.y) < 0.005)
  assert.ok(Math.abs(hit.L_Hand.z - 0.16 - rest.L_Hand.z) < 0.005)
})

test('wall runs mirror correctly', () => {
  const { sample } = rig()
  for (const cycle of [0.07, 0.25, 0.44]) {
    const left = sample({ kind: 'wallrun', cycle, side: -1 })
    const right = sample({ kind: 'wallrun', cycle, side: 1 })
    assert.ok(left.L_Hand.x > 0.33 && right.R_Hand.x < -0.33)
    assert.ok(Math.abs(left.L_Foot.y - right.R_Foot.y) < 0.003)
  }
})

test('vault and mantle use the moving physics anchor without knee or elbow flips', () => {
  const { sample } = rig(),
    S = { p: new Vector3() },
    physics = new Parkour({ S })
  for (const style of ['speed', 'kong', 'step', 'mantle']) {
    const vault = style !== 'mantle',
      kind = vault ? 'vault' : 'mantle'
    const m = {
      kind,
      style,
      yaw: 0,
      from: new Vector3(),
      side: 1,
      near: 1 / 2.65,
      far: 1.6 / 2.65,
      to: vault ? new Vector3(0, 0, -2.65) : new Vector3(0, 1.94, -1.04),
      grip: vault ? new Vector3(0, 1, -1.3) : new Vector3(0, 1.94, -0.39)
    }
    let prev
    for (let i = 0; i < 240; i++) {
      m.phase = i / 240
      physics.cross(m)
      const pose = sample(m, S.p)
      if (prev)
        for (const bone of ['R_Calf', 'L_Calf', 'R_Forearm', 'L_Forearm']) {
          assert.ok(prev[bone].distanceTo(pose[bone]) < 0.09, `${kind} ${bone} at ${m.phase}`)
        }
      if (m.phase >= 0.26 && m.phase <= 0.54) {
        assert.ok(Math.abs(pose.R_Hand.y + S.p.y - m.grip.y - 0.03) < 0.012)
        assert.ok(Math.abs(S.p.z - pose.R_Hand.z - m.grip.z - 0.05) < 0.013)
        if (style === 'kong') assert.ok(Math.abs(pose.L_Hand.y + S.p.y - m.grip.y - 0.03) < 0.012)
        if (style === 'step' && m.phase >= 0.43) {
          assert.ok(Math.abs(pose.L_Foot.y + S.p.y - m.grip.y - 0.104) < 0.006)
          assert.ok(Math.abs(S.p.z - pose.L_Foot.z - m.grip.z + 0.018) < 0.006)
        }
        if (vault) assert.ok(Math.min(pose.L_Toe0.y, pose.R_Toe0.y) + S.p.y > m.grip.y)
        else if (m.phase > 0.43) {
          assert.ok(pose.L_Calf.x - pose.R_Calf.x < 0.48)
          assert.ok(pose.L_Calf.y > pose.R_Calf.y + 0.3)
        }
      }
      prev = pose
    }
  }
})

test('sprint stance follows world distance and a leap preserves its leading leg', () => {
  const { sample } = rig()
  for (const stride of [3.15, 3.95])
    for (let i = 0; i <= 8; i++) {
      const distance = i * 0.072,
        ph = (0.82 + distance / stride) % 1
      const pose = sample(null, undefined, 0.1, { sprint: 1, ph, stride })
      assert.ok(Math.abs(pose.L_Foot.z + distance - 0.312) < 0.012)
    }
  const left = sample({ kind: 'jump', phase: 0.42, speed: 7, side: -1 })
  const right = sample({ kind: 'jump', phase: 0.42, speed: 7, side: 1 })
  assert.ok(left.L_Foot.z > left.R_Foot.z + 0.52 && right.R_Foot.z > right.L_Foot.z + 0.52)
  assert.ok(left.L_Hand.y < left.R_Hand.y && right.L_Hand.y > right.R_Hand.y)
})

test('a running vault returns directly to a moving stride at different renderer frame rates', () => {
  for (const hz of [30, 60, 120]) {
    const { sample } = rig(),
      S = { p: new Vector3() },
      physics = new Parkour({ S })
    const runner = { va: 7.5, sprint: 1, ph: 0.15, fa: 0, stride: 4 }
    const vault = {
      kind: 'vault',
      style: 'speed',
      yaw: 0,
      side: 1,
      duration: 0.6,
      from: new Vector3(),
      to: new Vector3(0, 0, -2.65),
      grip: new Vector3(0, 1, -1.3),
      near: 1 / 2.65,
      far: 1.6 / 2.65
    }
    let prev,
      stride = 0
    for (let frame = -hz / 2; frame <= hz; frame++) {
      const time = frame / hz,
        moving = time >= 0 && time < vault.duration
      if (moving) {
        vault.phase = time / vault.duration
        physics.cross(vault)
      }
      runner.ph = (runner.ph + (runner.va * (moving ? 0.25 : 1)) / (hz * runner.stride)) % 1
      const pose = sample(moving ? vault : null, S.p, 1 / hz, runner)
      if (prev) {
        for (const bone of ['Head', 'L_Hand', 'R_Hand', 'L_Foot', 'R_Foot']) {
          assert.ok(pose[bone].distanceTo(prev[bone]) * hz < 19, `${bone} at ${hz} Hz, t = ${time}`)
        }
        if (time > vault.duration) stride += pose.R_Foot.distanceTo(prev.R_Foot)
      }
      prev = pose
    }
    assert.ok(stride > 1, 'running motion should resume on landing')
  }
})

test('landing compresses with impact, a roll clears the ground and the gait resumes', () => {
  const { sample, tex } = rig()
  assert.equal(sample(null), null)
  const light = sample({ kind: 'land', phase: 0.29, impact: 2 })
  const hard = sample({ kind: 'land', phase: 0.29, impact: 9 })
  assert.ok(hard.Pelvis.y < light.Pelvis.y - 0.19)
  for (let i = 0; i <= 80; i++) {
    const pose = sample({ kind: 'roll', phase: i / 80 })
    assert.ok(pose.Head.y > 0.135 && pose.Pelvis.y > 0.14)
    if (i === 32) assert.ok(pose.Head.y < pose.Pelvis.y && pose.L_Foot.y > pose.Pelvis.y)
  }
  sample({ kind: 'jump', phase: 0.04 }, undefined, 0.02)
  sample({ kind: 'drop', phase: 0.45 }, undefined, 0.02)
  assert.ok(sample(null, undefined, 0.02))
  assert.equal(sample(null, undefined, 0.15), null)
  assert.deepEqual(tex.updateRanges, [{ start: stride, count: stride }])
  assert.ok(tex.image.data.subarray(2 * stride).every((v) => v === 0))
})

test('sprint wrists stay clear of the torso throughout the stride', () => {
  const { sample } = rig()
  for (let i = 0; i < 60; i++) {
    const pose = sample(null, undefined, 0.1, { sprint: 1, ph: i / 60, stride: 3.95 })
    for (const [sign, side] of [
      [1, 'L_'],
      [-1, 'R_']
    ]) {
      const wrist = pose[side + 'Hand']
      assert.ok(sign * wrist.x > 0.165, side + i + ' ' + wrist.x)
    }
  }
})
