import test from 'node:test'
import assert from 'node:assert/strict'
import { stub, roomy, onward } from '../src/walkways.js'

// the part of actors.js Net that the walkers use
const net = (paths) => {
  const N = { e: [], out: new Map() }
  const add = (q, a, b) => {
    const e = { q, a, b, L: q.L }
    N.e.push(e)
    N.out.has(a) ? N.out.get(a).push(e) : N.out.set(a, [e])
  }
  for (const [a, b, L] of paths) {
    const q = { L }
    add(q, a, b)
    add(q, b, a)
  }
  N.next = (e, r) => {
    const l = (N.out.get(e.b) || []).filter((n) => n.b !== e.a || n.q !== e.q)
    return l.length ? l[Math.floor(r() * l.length)] : null
  }
  return N
}

test('nobody starts on a loose scrap of path', () => {
  const N = net([
    [1, 2, 1.3],
    [3, 4, 30],
    [4, 5, 30],
    [6, 7, 80]
  ])
  assert.equal(roomy(N, N.e[0]), false)
  assert.equal(roomy(N, N.e[2]), true)
  assert.equal(roomy(N, N.e[5]), true, 'against the other end too')
  assert.equal(roomy(N, N.e[6]), true)
})

test('walkers pass the short ends of side paths', () => {
  const N = net([
    [1, 2, 40],
    [2, 3, 2],
    [2, 4, 40]
  ])
  assert.equal(stub(N, N.e[2]), true)
  assert.equal(stub(N, N.e[4]), false)
  let k = 0
  const r = () => [0, 0, 0.9][k++ % 3]
  assert.equal(onward(N, N.e[0], r).b, 4)
})

test('at a dead end one turns round', () => {
  const N = net([[1, 2, 40]])
  assert.equal(
    onward(N, N.e[0], () => 0),
    N.e[1]
  )
})
