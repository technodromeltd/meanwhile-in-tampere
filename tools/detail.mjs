#!/usr/bin/env node
// Everything a contributor needs to add a detail to the map. See AGENTS.md.
import { check } from './detail/check.mjs'
import { create, where } from './detail/create.mjs'

const HELP = `Add a detail to the map of Tampere:

  npm run detail -- new <name> [--at <lat>,<lon> | --xz <x>,<z>]   make community/<name> from the template
  npm run detail -- where <lat> <lon>                              latitude and longitude as x and z of the map
  npm run detail -- check [<name>]                                 check the files of one detail, or of all
  npm run detail -- pictures <name>                                check it in the running game, take before.jpg and after.jpg
  npm run detail -- pr <name>                                      print the title and text for the pull request

A name has small letters, numbers and hyphens, such as sorsapuisto-picnic-table.`

const [command, ...args] = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf('--' + name)
  return i < 0 ? null : args[i + 1]
}

try {
  if (command === 'new') create(args[0], { at: option('at'), xz: option('xz') })
  else if (command === 'where') where(args[0], args[1])
  else if (command === 'check') process.exitCode = check(args[0]) ? 0 : 1
  else if (command === 'pictures')
    process.exitCode = (await (await import('./detail/pictures.mjs')).pictures(args[0])) ? 0 : 1
  else if (command === 'pr') (await import('./detail/pr.mjs')).pullRequest(args[0])
  else console.log(HELP)
} catch (e) {
  console.error('Stopped: ' + e.message)
  process.exitCode = 1
}
