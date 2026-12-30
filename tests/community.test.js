import assert from 'node:assert/strict'
import test from 'node:test'
import { LIMITS, onMap, toBearing, toLatLon, toMap, toYaw } from '../src/community/format.js'
import { problemsOf } from '../tools/detail/check.mjs'
import { scope } from '../tools/ci/scope.mjs'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)
const files = (...names) => names.map((file) => ({ status: 'M', file }))

test('places go from latitude and longitude to the map and back', () => {
  const p = toMap(61.4978, 23.761)
  const q = toLatLon(p.x, p.z)
  near(q.lat, 61.4978)
  near(q.lon, 23.761)
  assert.ok(p.x < 0 && p.z > 0, 'west and south of the middle')
})

test('turn 90 looks east: "back" points west', () => {
  const p = onMap({ x: 10, z: 20, turn: 90 }, 0, 1)
  near(p.x, 9)
  near(p.z, 20)
  near(toBearing(toYaw(230)), 230)
})

test('the example is complete', () => assert.deepEqual(problemsOf('example-picnic-table'), []))
test('a detail that does not exist is refused', () => assert.ok(problemsOf('no-such-detail').length))
test('limits stay small enough for laptops', () => assert.ok(LIMITS.triangles <= 60000))

test('one folder in community is a detail', () => {
  const r = scope(files('community/my-bench/detail.json', 'community/my-bench/after.jpg'))
  assert.equal(r.kind, 'detail')
  assert.deepEqual(r.problems, [])
})
test('a detail may not bring game code, data, tools or packages', () => {
  for (const f of [
    'src/main.js',
    'public/data/meta.json',
    'tools/detail/check.mjs',
    'package.json',
    'AGENTS.md',
    '.github/workflows/check.yml',
    'community/x',
    'community/a/b/c.js'
  ])
    assert.equal(scope(files('community/my-bench/detail.json', f)).problems.length, 1, f)
})
test('a maintainer can let a change of the game through', () =>
  assert.deepEqual(scope(files('src/main.js'), { labels: ['core-approved'] }).problems, []))
test('two details need two pull requests', () =>
  assert.equal(scope(files('community/aaa/detail.json', 'community/bbb/detail.json')).problems.length, 1))
test('only the author changes a detail', () => {
  const authorOf = () => 'Anna'
  assert.equal(scope(files('community/aaa/detail.json'), { user: 'bob', authorOf }).problems.length, 1)
  assert.deepEqual(scope(files('community/aaa/detail.json'), { user: 'anna', authorOf }).problems, [])
})
