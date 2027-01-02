// Runs outside the coding sandbox. No report text is sent to GitHub.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

export const repo = 'technodromeltd/tampere-2027'
const api = 'repos/' + repo
export function checkPaths(entries) {
  if (!entries.length) throw Error('Empty patch')
  for (const entry of entries) {
    const [status, file] = entry.split('\t')
    if (
      !['A', 'M', 'D'].includes(status) ||
      !/^(src|public|tests|community)\/[\w./-]+$/.test(file) ||
      file.split('/').some((part) => part.startsWith('.')) ||
      /^(public\/_|src\/feedback\.)/.test(file) ||
      /\.(?:pem|key|p12|pfx|crt|cer|der|env|patch|log)$/i.test(file)
    )
      throw Error('Outside game scope: ' + file)
  }
}
export function ready(pr, sha, base) {
  if (pr.headRefOid !== sha || pr.baseRefName !== 'main' || pr.baseRefOid !== base || pr.state !== 'OPEN')
    throw Error('Branch changed or PR closed')
  if (!pr.labels.some((l) => l.name === 'core-approved')) throw Error('Maintainer label missing')
  const runs = pr.statusCheckRollup
  for (const r of runs) {
    if (r.state && !['SUCCESS', 'PENDING', 'EXPECTED'].includes(r.state)) throw Error('Failed status: ' + r.context)
    if (r.status === 'COMPLETED' && !['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(r.conclusion))
      throw Error('Failed check: ' + r.name)
  }
  return (
    runs.some((r) => r.workflowName === 'check' && r.name === 'check' && r.conclusion === 'SUCCESS') &&
    runs.every((r) => (r.state ? r.state === 'SUCCESS' : r.status === 'COMPLETED')) &&
    pr.mergeStateStatus === 'CLEAN'
  )
}

export async function publish(cwd, dir, base, branch, title, body) {
  const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout: 120000 }).trim()
  const git = (...args) => run('git', ...args)
  const gh = (...args) => run('gh', ...args)
  const sha = git('rev-parse', 'HEAD')
  if (git('rev-parse', 'HEAD^') !== base) throw Error('Expected one commit on current main')
  if (git('remote', 'get-url', 'origin') !== 'https://github.com/' + repo + '.git') throw Error('Unexpected origin')
  if (git('ls-remote', 'origin', 'refs/heads/main').split(/\s/)[0] !== base) throw Error('Main advanced')
  const scope = git('show', base + ':tools/ci/scope.mjs')
  const file = join(dir, 'scope.mjs')
  writeFileSync(file, scope)
  execFileSync(process.execPath, [file, base, sha], {
    cwd,
    env: { ...process.env, PR_LABELS: '["core-approved"]' },
    stdio: 'inherit'
  })
  git('push', 'origin', sha + ':refs/heads/' + branch)
  const request = JSON.parse(
    gh('api', api + '/pulls', '-f', 'base=main', '-f', 'head=' + branch, '-f', 'title=' + title, '-f', 'body=' + body)
  )
  const number = String(request.number)
  const record = { base, sha, branch, number, url: request.html_url }
  const save = () => writeFileSync(join(dir, 'merge.json'), JSON.stringify(record, null, 2))
  save()
  console.log(request.html_url)
  gh('api', api + '/issues/' + number + '/labels', '-f', 'labels[]=core-approved')
  for (let i = 0; i < 120; i++) {
    await wait(12000)
    const pr = JSON.parse(
      gh(
        'pr',
        'view',
        number,
        '--repo',
        repo,
        '--json',
        'headRefOid,baseRefName,baseRefOid,state,labels,statusCheckRollup,mergeStateStatus'
      )
    )
    if (!ready(pr, sha, base)) continue
    const merged = JSON.parse(
      gh('api', api + '/pulls/' + number + '/merge', '--method', 'PUT', '-f', 'merge_method=merge', '-f', 'sha=' + sha)
    )
    if (!merged.merged) throw Error('GitHub refused the merge')
    record.merged = merged.sha
    save()
    console.log('Merged ' + record.merged)
    return record
  }
  throw Error('Timed out waiting for clean GitHub checks')
}
