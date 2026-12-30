// Says what kind of change a pull request is, and stops it when it touches more than it may.
//
//   detail   only files in one folder community/<name>     anyone, checked by machine and one look
//   docs     only documentation                            anyone
//   core     anything else: game, data, tools, CI          needs the label "core-approved" from a maintainer
//
// CI runs the copy of this file that is on the main branch, so a pull request cannot change its own judge.
// Try it yourself: node tools/ci/scope.mjs origin/main
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

// AGENTS.md, CLAUDE.md and the licences are not here: they steer other people's agents and rights, so they need a maintainer
const DOCS = /^(docs\/[\w./-]+\.(md|jpg|png|webp)|(README|CONTRIBUTING)\.md)$/
const DETAIL = /^community\/([a-z0-9][a-z0-9-]*)\/[\w.-]+$/

/** files: [{ status: 'A' | 'M' | 'D' …, file }], authorOf(name): GitHub name in the detail.json of the main branch, or null */
export function scope(files, { user = null, labels = [], authorOf = () => null } = {}) {
  const problems = []
  const folders = new Set()
  const core = []
  let docs = 0
  for (const { file } of files) {
    const m = DETAIL.exec(file)
    if (m) folders.add(m[1])
    else if (DOCS.test(file)) docs++
    else core.push(file)
  }
  const approved = labels.includes('core-approved')
  const kind = core.length ? 'core' : folders.size ? 'detail' : 'docs'
  if (core.length && !approved)
    problems.push(
      `changes ${core.length} file(s) outside community/ and the documentation: ${core.slice(0, 8).join(', ')}${core.length > 8 ? ' …' : ''}. ` +
        'Details may not change the game. Take these files out, or open an issue first: a maintainer can then add the label "core-approved".'
    )
  if (!approved) {
    if (folders.size > 1)
      problems.push(`changes ${folders.size} details (${[...folders].join(', ')}): open one pull request for each`)
    if (folders.size && docs) problems.push('changes documentation too: open a second pull request for that')
    for (const name of folders) {
      const author = authorOf(name)
      if (author && user && author.toLowerCase() !== user.toLowerCase())
        problems.push(
          `community/${name} belongs to ${author}. Ask there first, then a maintainer can add the label "core-approved"`
        )
    }
  }
  return { kind, folders: [...folders], problems }
}

function main([base, head = 'HEAD']) {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] })
  const fork = git('merge-base', base, head).trim()
  const files = git('diff', '--name-status', '--no-renames', '-z', fork, head)
    .split('\0')
    .filter(Boolean)
    .reduce((out, v, i, all) => (i % 2 ? [...out, { status: all[i - 1], file: v }] : out), [])
  const authorOf = (name) => {
    try {
      return JSON.parse(git('show', `${fork}:community/${name}/detail.json`)).author
    } catch {
      return null
    }
  }
  const { PR_USER: user, PR_LABELS } = process.env
  const r = scope(files, { user, labels: PR_LABELS ? JSON.parse(PR_LABELS) : [], authorOf })
  console.log(`${files.length} changed file(s), kind: ${r.kind}${r.folders.length ? ` (${r.folders.join(', ')})` : ''}`)
  if (process.env.GITHUB_OUTPUT)
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `kind=${r.kind}\nfolders=${r.folders.join(' ')}\n`)
  for (const p of r.problems) console.log((process.env.GITHUB_ACTIONS ? '::error::' : '✗ ') + 'This pull request ' + p)
  process.exitCode = r.problems.length ? 1 : 0
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2))
