// A separate launchd job also catches merges made outside the worker.
// Only move local main forward. Never stash, reset or switch branches.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { repo } from './feedback-merge.mjs'

export function syncMain(root, remote = 'https://github.com/' + repo + '.git') {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      timeout: 45000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    }).trim()
  if (git('remote', 'get-url', 'origin') !== remote) throw Error('Unexpected game repository')
  git('fetch', '-q', 'origin', 'refs/heads/main:refs/remotes/origin/main')
  const target = git('rev-parse', 'origin/main')
  if (git('branch', '--show-current') !== 'main') return 'another branch is checked out'
  if (git('rev-parse', 'HEAD') === target) return ''
  if (git('diff', '--cached', '--name-only')) return 'staged local edits'
  const incoming = new Set(git('diff', '--no-renames', '--name-only', 'HEAD', target).split('\n'))
  if (
    git('diff', '--name-only')
      .split('\n')
      .some((name) => name && incoming.has(name))
  )
    return 'local edits'
  for (const name of ['MERGE_HEAD', 'REBASE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge']) {
    if (existsSync(resolve(root, git('rev-parse', '--git-path', name)))) return 'Git operation in progress'
  }
  if (git('merge-base', 'HEAD', target) !== git('rev-parse', 'HEAD')) return 'local commits'
  git('merge', '--ff-only', '--no-overwrite-ignore', target)
  return ''
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = join(process.cwd(), '.feedback')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'sync.json')
  let reason
  try {
    reason = syncMain(process.cwd())
  } catch (err) {
    console.error(err.message)
    reason = 'sync failed, retrying'
  }
  const status = JSON.stringify({ reason })
  if (!existsSync(file) || readFileSync(file, 'utf8') !== status) {
    writeFileSync(file + '.tmp', status)
    renameSync(file + '.tmp', file)
  }
}
