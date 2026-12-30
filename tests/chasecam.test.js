import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ChaseCam } from '../src/chasecam.js'

// A house fills x > wall (its outline is the line x = wall). The player walks north along it, 0.35 m from the wall.
const world = (wall, behind = 1e9) => ({
  ground: () => 0,
  house: (x, z, y = -1e9) => (y < 9 && (x > wall || z > behind) ? [9] : null),
  inside(x, z, y) {
    return this.house(x, z, y)
  },
  segs: () => [
    [wall, -50, wall, 50, 9],
    [-50, behind, 50, behind, 9]
  ]
})
const shot = (W, S, frames = 1, hides = () => false) => {
  const cam = new ChaseCam({ S, W, solids: { hides } }),
    cp = {
      set(x, y, z) {
        Object.assign(this, { x, y, z })
      }
    }
  for (let i = 0; i < frames; i++) {
    cp.set(S.p.x, S.p.y + 1.68, S.p.z)
    cam.update(cp, 1 / 60, 3.4, 1.62, 0.45)
  }
  return cp
}
const player = (o = {}) => ({ p: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: -0.1, ...o })

test('beside a wall the camera on foot stays outside the house and behind the player', () => {
  const S = player(),
    c = shot(world(0.35), S)
  assert.ok(c.x < 0.35 - 0.2, `x ${c.x}`)
  assert.ok(S.td > 3.3 && !S.close)
})

test('with his back to a wall one looks through the eyes of the player, and a step away over his shoulder again', () => {
  const S = player(),
    W = world(9, 0.4)
  let c = shot(W, S)
  assert.ok(S.close)
  assert.deepEqual([c.x, c.z], [0, 0])
  S.p.z = -2
  c = shot(W, S, 60)
  assert.ok(!S.close && c.z < 0.2 && S.td > 1.4)
})

test('a fence behind the player holds the camera, open ground does not', () => {
  const S = player()
  assert.ok(shot(world(9), S, 60, (x, z) => z > 2).z < 2)
  assert.ok(shot(world(9), S, 60).z > 3.2)
})

test('the camera moves back at the same speed at every frame rate', () => {
  const far = (hz) => {
    const S = player({ td: 1 }),
      cam = new ChaseCam({ S, W: world(9), solids: { hides: () => false } })
    for (let i = 0; i < hz / 5; i++) cam.update({ set() {} }, 1 / hz, 3.4, 1.62, 0.45)
    return S.td
  }
  assert.ok(Math.abs(far(30) - far(120)) < 1e-6)
})
