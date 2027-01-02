import test from 'node:test'
import assert from 'node:assert/strict'
import { checkPaths, ready } from '../tools/feedback-merge.mjs'

const check = { workflowName: 'check', name: 'check', status: 'COMPLETED', conclusion: 'SUCCESS' }
const pr = {
  headRefOid: 'verified',
  baseRefName: 'main',
  baseRefOid: 'base',
  state: 'OPEN',
  labels: [{ name: 'core-approved' }],
  statusCheckRollup: [check],
  mergeStateStatus: 'CLEAN'
}
const allowed = (overrides) => ready({ ...pr, ...overrides }, 'verified', 'base')
test('feedback needs a clean PR and a successful build on the expected head and base', () => {
  assert.ok(allowed({}))
  for (const stale of [
    { headRefOid: 'other' },
    { baseRefOid: 'new' },
    { baseRefName: 'other' },
    { state: 'CLOSED' },
    { labels: [] }
  ])
    assert.throws(() => allowed(stale))
  assert.ok(!allowed({ mergeStateStatus: 'BLOCKED' }))
  assert.ok(!allowed({ statusCheckRollup: [] }))
  assert.ok(!allowed({ statusCheckRollup: [{ ...check, conclusion: 'SKIPPED' }] }))
  assert.ok(!allowed({ statusCheckRollup: [check, { status: 'QUEUED' }] }))
  assert.throws(() => allowed({ statusCheckRollup: [check, { ...check, name: 'scope', conclusion: 'FAILURE' }] }))
})
test('automatic feedback excludes tooling, control files and private reports', () => {
  checkPaths(['M\tsrc/outer/cars.js', 'A\ttests/parking.test.js'])
  for (const file of [
    '.github/workflows/check.yml',
    'tools/ci/scope.mjs',
    'src/feedback.js',
    'src/.env',
    'public/_headers',
    '.feedback/report.json',
    'package.json',
    'AGENTS.md'
  ])
    assert.throws(() => checkPaths(['M\t' + file]))
})
