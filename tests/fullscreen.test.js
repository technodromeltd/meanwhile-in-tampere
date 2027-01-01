import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initFullscreen } from '../src/fullscreen.js'

function page({ ios = false, installed = false, deny = false } = {}) {
  const button = new EventTarget()
  const tip = { classList: new Set(), querySelector: () => ({}) }
  tip.classList.remove = tip.classList.delete
  const d = new EventTarget()
  let requests = 0
  d.documentElement = ios
    ? {}
    : {
        async requestFullscreen(options) {
          requests++
          assert.equal(options.navigationUI, 'hide')
          if (deny) throw new Error('Permission denied')
          d.fullscreenElement = this
          d.dispatchEvent(new Event('fullscreenchange'))
        }
      }
  d.exitFullscreen = () => {
    d.fullscreenElement = null
    d.dispatchEvent(new Event('fullscreenchange'))
  }
  button.setAttribute = () => {}
  d.querySelectorAll = () => [button]
  d.querySelector = () => tip
  const view = { navigator: { userAgent: ios ? 'iPhone' : 'Android' }, matchMedia: () => ({ matches: installed }) }
  const start = initFullscreen(d, view)
  return { start, d, button, tip, requests: () => requests, click: () => button.dispatchEvent(new Event('click')) }
}
test('Start requests fullscreen synchronously and a manual exit stays respected', async () => {
  const p = page()
  const result = p.start()
  assert.equal(p.requests(), 1)
  await result
  assert.equal(p.d.fullscreenElement, p.d.documentElement)
  assert.equal(p.button.textContent, 'Exit full screen')
  p.click()
  await p.start()
  assert.equal(p.button.textContent, 'Full screen')
  assert.equal(p.requests(), 1)
})
test('a refused request never blocks play or retries until manually requested', async () => {
  const p = page({ deny: true })
  await p.start()
  await p.start()
  assert.equal(p.requests(), 1)
  assert.equal(p.tip.classList.has('on'), false)
  p.click()
  assert.equal(p.requests(), 2)
})
test('installed games and iOS without the API skip automatic requests', async () => {
  const app = page({ installed: true })
  await app.start()
  assert.equal(app.button.hidden, true)
  assert.equal(app.requests(), 0)
  const phone = page({ ios: true })
  await phone.start()
  assert.equal(phone.tip.classList.has('on'), false)
  phone.click()
  assert.ok(phone.tip.classList.has('on'))
})
