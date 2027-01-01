import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wallet, reward, prices } from '../src/wallet.js'

test('delivery distance pays full 250 m increments', () => {
  assert.deepEqual([350, 499, 500, 1499, 1500].map(reward), [600, 600, 700, 1000, 1100])
})

test('deliveries and café tickets share one saved balance without overdrafts', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let stored = null,
    refused = 0,
    shown
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (k, v) => {
        assert.equal(k, 'tre-wallet-cents')
        stored = String(v)
      }
    }
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  })
  const open = () =>
    wallet(
      (value) => {
        shown = value
      },
      () => refused++
    )
  const cash = open()
  assert.equal(cash.balance, 500)
  assert.ok(cash.buy('kota'))
  assert.equal(stored, String(500 - prices.kota))
  assert.ok(cash.buy('kota'))
  assert.equal(cash.balance, 0)
  assert.equal(open().buy('kota'), false)
  assert.equal(refused, 1)
  assert.equal(stored, '0')
  cash.earn(700)
  assert.equal(open().balance, 700)
  assert.match(shown, /7[,.]00/)
  const hidden = wallet(null, () => refused++)
  assert.ok(hidden.buy('kota'))
  hidden.earn(250)
  assert.equal(open().balance, 700 - prices.kota + 600)
  stored = 'NaN'
  assert.equal(open().balance, 500)
})
