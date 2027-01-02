import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { syncMain } from '../tools/feedback-sync.mjs'
test('feedback sync fast-forwards clean main without overwriting local work', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'feedback-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const remote = join(dir, 'upstream'),
    local = join(dir, 'local')
  const git = (cwd, ...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.org',
        '-c',
        'commit.gpgSign=false',
        '-c',
        'core.hooksPath=/dev/null',
        ...args
      ],
      { cwd, encoding: 'utf8' }
    ).trim()
  const commit = (where, name, value) => {
    writeFileSync(join(where, name), value)
    git(where, 'add', name)
    git(where, 'commit', '-qm', value)
  }
  git(dir, 'init', '-qb', 'main', remote)
  commit(remote, 'bus', 'original')
  commit(remote, 'game', 'first')
  git(dir, 'clone', '-q', remote, local)
  const sync = () => syncMain(local, remote)
  assert.throws(() => syncMain(local, 'other'), /Unexpected/)
  commit(remote, 'game', 'second')
  git(local, 'switch', '-qc', 'other')
  assert.match(sync(), /branch/)
  git(local, 'switch', '-q', 'main')
  writeFileSync(join(local, 'game'), 'editing')
  assert.match(sync(), /edits/)
  git(local, 'add', 'game')
  assert.match(sync(), /edits/)
  assert.equal(readFileSync(join(local, 'game'), 'utf8'), 'editing')
  git(local, 'restore', '--source=HEAD', '--staged', '--worktree', 'game')
  writeFileSync(join(local, 'bus'), 'in progress')
  writeFileSync(join(local, 'personal'), 'untouched')
  assert.equal(sync(), '')
  assert.equal(readFileSync(join(local, 'game'), 'utf8'), 'second')
  assert.equal(readFileSync(join(local, 'personal'), 'utf8'), 'untouched')
  assert.equal(readFileSync(join(local, 'bus'), 'utf8'), 'in progress')
  commit(local, 'game', 'local commit')
  commit(remote, 'game', 'third')
  assert.match(sync(), /commits/)
  assert.equal(readFileSync(join(local, 'game'), 'utf8'), 'local commit')
})
