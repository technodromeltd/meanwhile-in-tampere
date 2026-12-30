// Checks community/<name> without starting the game. No packages needed, so it also runs first in CI.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AREA, LIMITS, PROPS, SHAPES } from '../../src/community/format.js'
import { pictureSize, readGlb } from './glb.mjs'

export const FOLDER = fileURLToPath(new URL('../../community/', import.meta.url))
export const NAME = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/
export const LICENCES = ['CC0 1.0', 'CC BY 4.0', 'CC BY-SA 4.0']
const SOURCE_LICENCES = [
  ...LICENCES,
  'own work',
  'public domain',
  'ODbL 1.0',
  'CC BY 3.0',
  'CC BY 2.0',
  'CC BY-SA 3.0',
  'CC BY-SA 2.0',
  'MIT'
]
const CLOSED = /google\.|goo\.gl|street ?view|maps\.apple|bing\.com|mapillary\.com\/app|here\.com/i
const FILE = /^(detail\.json|check\.json|before\.jpg|after\.jpg|README\.md|[a-z0-9][a-z0-9_-]*\.glb)$/

const TOP = ['format', 'name', 'about', 'author', 'licence', 'sources', 'place', 'view', 'items', 'solid']
const ITEM = [
  'shape',
  'model',
  'prop',
  'at',
  'turn',
  'tilt',
  'colour',
  'glow',
  'size',
  'radius',
  'top',
  'height',
  'scale',
  'follow'
]

const isNumber = (v, min = -1e5, max = 1e5) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const isList = (v, n, min, max) => Array.isArray(v) && v.length === n && v.every((x) => isNumber(x, min, max))
const isText = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max && !/[<>]/.test(v)

/** The names of all details, without the folders that begin with "_". */
export const names = () =>
  fs
    .readdirSync(FOLDER, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort()

/** Changes when anything that can be seen changes: tells whether the pictures still belong to the detail. */
export function fingerprint(name) {
  const folder = path.join(FOLDER, name)
  const h = crypto.createHash('sha256')
  const { place, view, items, solid } = JSON.parse(fs.readFileSync(path.join(folder, 'detail.json'), 'utf8'))
  h.update(JSON.stringify([place, view, items, solid]))
  for (const f of fs
    .readdirSync(folder)
    .filter((f) => f.endsWith('.glb'))
    .sort())
    h.update(f).update(fs.readFileSync(path.join(folder, f)))
  return h.digest('hex').slice(0, 16)
}
export const pictureHash = (name, file) =>
  crypto
    .createHash('sha256')
    .update(fs.readFileSync(path.join(FOLDER, name, file)))
    .digest('hex')
    .slice(0, 16)

const known = new Map()
function propTriangles(prop) {
  if (!known.has(prop))
    known.set(
      prop,
      readGlb(fs.readFileSync(path.join(FOLDER, `../public/photo/models/props/${prop}.glb`)), 'LOD0').triangles
    )
  return known.get(prop)
}

function checkItem(item, i, bad, models) {
  const at = `items[${i}]`
  for (const k of Object.keys(item)) if (!ITEM.includes(k)) bad(`${at} has the unknown field "${k}"`)
  if (['shape', 'model', 'prop'].filter((k) => item[k]).length !== 1)
    return (bad(`${at} needs exactly one of "shape", "prop" and "model"`), 0)
  if (!isList(item.at, 3, -200, 200)) return (bad(`${at}.at must be [right, up, back] in metres`), 0)
  if (Math.hypot(item.at[0], item.at[2]) > LIMITS.reach) bad(`${at} is more than ${LIMITS.reach} m from the place`)
  if (item.at[1] < -3 || item.at[1] > LIMITS.height)
    bad(`${at} must be between 3 m below and ${LIMITS.height} m above the ground`)
  if (item.turn !== undefined && !isNumber(item.turn, -360, 360)) bad(`${at}.turn must be degrees`)
  if (item.tilt !== undefined && !isList(item.tilt, 2, -180, 180)) bad(`${at}.tilt must be two angles in degrees`)
  if (item.glow !== undefined && !isNumber(item.glow, 0, 1)) bad(`${at}.glow must be 0 to 1`)
  if (item.follow !== undefined && typeof item.follow !== 'boolean') bad(`${at}.follow must be true or false`)
  if (item.scale !== undefined && !isNumber(item.scale, 0.001, 1000)) bad(`${at}.scale must be a number above 0`)
  if (item.prop) {
    if (!PROPS.includes(item.prop)) return (bad(`${at}.prop must be one of ${PROPS.join(', ')}`), 0)
    return propTriangles(item.prop)
  }
  if (item.model) {
    if (!models.has(item.model)) bad(`${at}: ${item.model} is not in the folder`)
    return models.get(item.model)?.triangles || 0
  }
  const shape = Object.hasOwn(SHAPES, item.shape) ? SHAPES[item.shape] : null
  if (!shape) return (bad(`${at}.shape must be one of ${Object.keys(SHAPES).join(', ')}`), 0)
  for (const k of shape.need) {
    const ok = k === 'size' ? isList(item.size, 3, 0.005, 100) : isNumber(item[k], 0.005, 100)
    if (!ok)
      bad(
        `${at} (${item.shape}) needs "${k}"${k === 'size' ? ' as [width, height, depth]' : ''} between 0.005 and 100 m`
      )
  }
  if (item.top !== undefined && !isNumber(item.top, 0, 100)) bad(`${at}.top must be a radius`)
  if (item.colour !== undefined && !/^#[0-9a-f]{6}$/i.test(item.colour)) bad(`${at}.colour must look like "#8a5a34"`)
  return shape.triangles()
}

/** All problems of one detail as a list of sentences. `pictures: false` leaves out what only a finished detail has. */
export function problemsOf(name, { pictures = true } = {}) {
  const list = []
  const bad = (text) => void list.push(text)
  if (!NAME.test(name)) return ['the folder name may have small letters, numbers and hyphens, 3 to 60 long']
  const folder = path.join(FOLDER, name)
  if (!fs.existsSync(path.join(folder, 'detail.json'))) return ['there is no detail.json']

  let bytes = 0
  const models = new Map()
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isFile() || !FILE.test(entry.name)) {
      bad(
        `${entry.name} does not belong here: only detail.json, .glb models, README.md and the files that the tool makes`
      )
      continue
    }
    const file = path.join(folder, entry.name)
    const size = fs.statSync(file).size
    bytes += size
    if (!entry.name.endsWith('.glb')) continue
    if (size > LIMITS.modelBytes)
      bad(`${entry.name} is ${(size / 1e6).toFixed(1)} MB, at most ${LIMITS.modelBytes / 1e6} MB`)
    const glb = readGlb(fs.readFileSync(file))
    for (const p of glb.problems) bad(`${entry.name} ${p}`)
    for (const [w, h] of glb.textures)
      if (Math.max(w, h) > LIMITS.texture) bad(`${entry.name} has a ${w} x ${h} picture, at most ${LIMITS.texture}`)
    models.set(entry.name, glb)
  }
  if (bytes > LIMITS.folderBytes)
    bad(`the folder is ${(bytes / 1e6).toFixed(1)} MB, at most ${LIMITS.folderBytes / 1e6} MB`)

  let d
  try {
    d = JSON.parse(fs.readFileSync(path.join(folder, 'detail.json'), 'utf8'))
  } catch (e) {
    return [...list, 'detail.json is not valid JSON: ' + e.message]
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return [...list, 'detail.json must be an object']
  for (const k of Object.keys(d)) if (!TOP.includes(k)) bad(`the unknown field "${k}"`)
  if (d.format !== 1) bad('"format" must be 1')
  if (!isText(d.name, 3, 80)) bad('"name" must be a short text')
  if (!isText(d.about, 15, 600)) bad('"about" must say in a sentence or two what it is')
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(d.author || '') || d.author === 'your-github-name')
    bad('"author" must be your GitHub name')
  if (!LICENCES.includes(d.licence)) bad(`"licence" must be one of ${LICENCES.join(', ')}`)
  if (!Array.isArray(d.sources) || !d.sources.length)
    bad('"sources" must say where shape, place and pictures come from')
  else
    d.sources.forEach((s, i) => {
      if (!isText(s?.what, 5, 300)) bad(`sources[${i}].what is missing`)
      if (/^REPLACE/.test(s?.what)) bad(`sources[${i}].what is still the one of the template`)
      if (!SOURCE_LICENCES.includes(s?.licence))
        bad(`sources[${i}].licence must be one of ${SOURCE_LICENCES.join(', ')}`)
      if (/^(CC BY|ODbL)/.test(s?.licence) && !(isText(s.author, 2, 200) && s.url))
        bad(`sources[${i}] needs "author" and "url": its licence asks for both`)
      if (s?.url !== undefined && !/^https:\/\/\S+$/.test(s.url)) bad(`sources[${i}].url must begin with https://`)
      if (CLOSED.test(`${s?.url} ${s?.what}`))
        bad(`sources[${i}] is a closed map or picture service. Use your own photos or open data`)
    })

  const { place: p, view: v } = d
  if (!p || !isNumber(p.x, AREA.x0, AREA.x1) || !isNumber(p.z, AREA.z0, AREA.z1))
    bad('"place" must have x and z on the map')
  else if (p.x === 0 && p.z === 0) bad('"place" is still the one of the template')
  if (p?.turn !== undefined && !isNumber(p.turn, -360, 360)) bad('place.turn must be degrees')
  if (!v || !['x', 'z', 'look', 'tilt'].every((k) => isNumber(v[k])) || !isNumber(v.height ?? 1.7, 0.3, 150))
    bad('"view" must have x, z, look, tilt and height')
  else if (p && Math.hypot(v.x - p.x, v.z - p.z) > 200) bad('"view" is more than 200 m from the place')

  if (!Array.isArray(d.items) || !d.items.length) bad('"items" is empty')
  else {
    if (d.items.length > LIMITS.items) bad(`${d.items.length} items, at most ${LIMITS.items}`)
    const triangles = d.items.reduce(
      (n, item, i) =>
        n +
        (item && typeof item === 'object'
          ? checkItem(item, i, bad, models)
          : (bad(`items[${i}] must be an object`), 0)),
      0
    )
    if (triangles > LIMITS.triangles) bad(`${triangles} triangles, at most ${LIMITS.triangles}`)
    for (const m of models.keys()) if (!d.items.some((i) => i?.model === m)) bad(`${m} is not used`)
  }
  if (d.solid !== undefined) {
    if (!Array.isArray(d.solid) || d.solid.length > LIMITS.solids)
      bad(`"solid" must be a list of at most ${LIMITS.solids} boxes`)
    else
      d.solid.forEach((s, i) => {
        if (!isList(s?.at, 2, -LIMITS.reach, LIMITS.reach) || !isList(s?.size, 3, 0.05, 60))
          bad(`solid[${i}] needs at [right, back] and size [width, height, depth]`)
        if (s?.up !== undefined && !isNumber(s.up, -3, 80)) bad(`solid[${i}].up must be metres`)
        if (s?.turn !== undefined && !isNumber(s.turn, -360, 360)) bad(`solid[${i}].turn must be degrees`)
        for (const k of Object.keys(s || {}))
          if (!['at', 'size', 'up', 'turn'].includes(k)) bad(`solid[${i}] has the unknown field "${k}"`)
      })
  }
  if (pictures && !list.length) checkPictures(name, bad)
  return list
}

function checkPictures(name, bad) {
  const again = `run: npm run detail -- pictures ${name}`
  const file = (f) => path.join(FOLDER, name, f)
  if (!['before.jpg', 'after.jpg', 'check.json'].every((f) => fs.existsSync(file(f))))
    return bad('the before and after pictures are missing, ' + again)
  let c
  try {
    c = JSON.parse(fs.readFileSync(file('check.json'), 'utf8'))
  } catch {
    return bad('check.json is broken, ' + again)
  }
  if (c.detail !== fingerprint(name)) return bad('the detail has changed since the pictures were taken, ' + again)
  for (const f of ['before', 'after']) {
    const b = fs.readFileSync(file(f + '.jpg'))
    if (!pictureSize(b)) bad(f + '.jpg is not a JPEG picture')
    if (b.length > LIMITS.pictureBytes) bad(`${f}.jpg is larger than ${LIMITS.pictureBytes / 1e3} KB`)
    if (c[f] !== pictureHash(name, f + '.jpg')) bad(`${f}.jpg is not the picture that the tool took, ` + again)
  }
  if (c.before === c.after) bad('before.jpg and after.jpg are the same: point "view" at the detail')
  if (c.problems?.length) for (const p of c.problems) bad('in the game: ' + p)
}

/** Prints the result for one detail or for all. True when everything is fine. */
export function check(name) {
  const list = name ? [name] : names()
  let ok = true
  for (const n of list) {
    const problems = problemsOf(n)
    if (problems.length) ok = false
    console.log(problems.length ? `✗ ${n}\n${problems.map((p) => '    ' + p).join('\n')}` : `✓ ${n}`)
  }
  console.log(ok ? `${list.length} checked, all fine` : 'Fix the lines above and run the check again.')
  return ok
}
