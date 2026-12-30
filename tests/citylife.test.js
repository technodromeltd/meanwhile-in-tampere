import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DataUtils, Matrix4, Quaternion, Vector3 } from 'three'
import { matchRoutes, matchPhase, supporterColours } from '../src/matchday.js'
import { greet, greetingOffer, noticeDrone, respond } from '../src/greetings.js'
import { moreClips, MORE } from '../src/crowdclips.js'

const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url))

test('fans can get to the arena plaza on foot from both the tram and train stops', () => {
  const edges = []
  for (const q of JSON.parse(read('data/meta.json')).walk) {
    const p = []
    let L = 0
    for (let i = 0; i < q.p.length; i += 2) {
      if (i) L += Math.hypot(q.p[i] - q.p[i - 2], q.p[i + 1] - q.p[i - 1])
      p.push(q.p.slice(i, i + 2))
    }
    if (L < 0.5) continue
    if (!(q.o < 0)) edges.push({ q, a: q.a, b: q.b, L, p })
    if (!(q.o > 0)) edges.push({ q, a: q.b, b: q.a, L, p: [...p].reverse() })
  }
  const routes = matchRoutes(edges)
  const sorin = [370.85, 373.98],
    station = [660.5, 19.1],
    plaza = [659.7, 532.4] // footpath by the arena entrance
  const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b)
  function walk(route, from) {
    let edge = route.starts.find((e) => distance(e.p[0], from) < 10)
    assert.ok(edge)
    let L = 0
    while (route.get(edge)) {
      const next = route.get(edge)
      assert.equal(next.a, edge.b)
      L += edge.L
      assert.ok(L < 850, 'no path cycles')
      edge = next
    }
    return edge.p.at(-1)
  }
  for (const start of [sorin, station]) assert.ok(distance(walk(routes[1], start), plaza) < 26)
  const out = walk(routes[-1], plaza)
  assert.ok(Math.min(distance(out, sorin), distance(out, station)) < 26)
  assert.deepEqual([15, 16.5, 18.99, 19, 21, 22.5].map(matchPhase), [0, 1, 1, 0, -1, 0])
})

test('winter team coats use independent colours without altering the shared clothing palette', () => {
  const orig = [0.3, 0.4, 0.5]
  function coat(club) {
    const c = { coat: true, club, X: [{ e: [0, 0, orig, orig] }], e_: [0, 0, new Float32Array(3)] }
    supporterColours(c)
    return c.X[0].e[2]
  }
  assert.notDeepEqual(coat(1), coat(2))
  assert.deepEqual(orig, [0.3, 0.4, 0.5])
})

function market() {
  const S = { p: { x: 0, y: 80, z: 0 }, time: 12, mode: 'walk', speed: 0, on: true, yaw: 0, play: true }
  const passer = { x: 0, z: -2, y: 80, a: 0, D0: 2, ph0: 0.17, e: {} }
  const folk = { live: [passer], W: { inside: () => false }, roadsAt: () => [false, false] }
  return { S, passer, folk }
}

test('a group responds in sequence and returns to its original direction', () => {
  const { S, passer, folk } = market()
  const friend = { ...passer, x: 0.7, lead: passer }
  passer.pals = [friend]
  const offer = greetingOffer(folk, S)
  assert.equal(offer.s, 'wave hello')
  greet(offer, S)
  assert.ok(friend.hello.start > passer.hello.start)
  assert.equal(greetingOffer(folk, S), null)
  S.time += 1
  assert.ok(Math.abs(Math.cos(respond(passer, S)) + 1) < 1e-6)
  S.time += 2
  assert.equal(respond(passer, S), passer.a)
  assert.equal(passer.hello, null)
})

test('greetings respect walls, sight lines, seated people, busy hands and road crossings', () => {
  const { S, passer, folk } = market()
  for (const patch of [{ z: 2 }, { y: 85 }, { cr: true }, { w4: [[], [32768]] }]) {
    folk.live = [{ ...passer, ...patch }]
    assert.equal(greetingOffer(folk, S), null)
  }
  folk.live = []
  const local = { ...passer, still: true, e: null, clip: 'sit' }
  folk.act = [local]
  assert.equal(greetingOffer(folk, S), null)
  local.clip = 'chat'
  assert.equal(greetingOffer(folk, S)?.c, local)
  folk.W.inside = () => true
  assert.equal(greetingOffer(folk, S), null)
  folk.W.inside = () => false
  folk.roadsAt = () => [false, true]
  assert.equal(greetingOffer(folk, S), null)
})

test('a leashed dog has its own response and people notice slow low drones sparingly', () => {
  const { S, passer, folk } = market()
  passer.w4 = [[], [1 << 20]]
  const offer = greetingOffer(folk, S)
  assert.equal(offer.dog, true)
  greet(offer, S)
  assert.ok(passer.hello.dog)
  const other = { ...passer, hello: null }
  S.mode = 'fly'
  S.p.y = 95
  noticeDrone(other, S, folk)
  assert.equal(other.hello, null)
  S.p.y = 84
  S.speed = 22
  noticeDrone(other, S, folk)
  assert.equal(other.hello, null)
  S.speed = 1
  noticeDrone(other, S, folk)
  assert.ok(other.hello.drone)
  const third = { ...other, hello: null }
  noticeDrone(third, S, folk)
  assert.equal(third.hello, null)
})

// Exercise both shipped skeletons and the half-float animation texture.
test('a wave raises an open hand to eye level and brings it down smoothly', async () => {
  const model = (file) => read('photo/models/people/' + file)
  const an = JSON.parse(model('anim.json')),
    raw = model('anim.bin')
  const half = new Uint16Array((an.height + 23 + MORE) * an.width * 4)
  half.set(new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2))
  const F = { an, half, clip: an.clips, rows0: 0 }
  for (const sex of ['m', 'f']) {
    const bytes = model(sex + '07.glb')
    const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    function visit(i, world) {
      const n = g.nodes[i]
      const local = n.matrix
        ? new Matrix4().fromArray(n.matrix)
        : new Matrix4().compose(
            new Vector3(...(n.translation || [])),
            new Quaternion(...(n.rotation || [])),
            new Vector3(...(n.scale || [1, 1, 1]))
          )
      n.w = world.clone().multiply(local)
      n.children?.forEach((j) => visit(j, n.w))
    }
    g.scenes[0].nodes.forEach((i) => visit(i, new Matrix4()))
    await moreClips(F, { N: g.nodes }, sex, async () => {})
    const wave = F.clip[sex].wave
    function point(name, i) {
      const joint = 'Bip01_R_' + name
      const start = (wave.row + i) * an.width * 4 + an.bones.indexOf(joint) * 12
      const m = new Matrix4().set(...Array.from(half.subarray(start, start + 12), DataUtils.fromHalfFloat), 0, 0, 0, 1)
      return new Vector3().setFromMatrixPosition(g.nodes.find((n) => n.name === joint).w).applyMatrix4(m)
    }
    const hands = Array.from({ length: wave.frames }, (_, i) => point('Hand', i))
    assert.ok(hands[0].y < 1.1 && hands.at(-1).y < 1.1)
    assert.ok(hands[18].y > 1.5 && point('Finger2', 18).y > hands[18].y)
    for (let i = 1; i < hands.length; i++) assert.ok(hands[i].distanceTo(hands[i - 1]) < 0.25)
  }
})
