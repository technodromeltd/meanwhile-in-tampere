// Run with a local Vite server. Only removes reports created by this check.
import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const base = 'http://127.0.0.1:' + (process.env.PORT || 5199)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
page.setDefaultTimeout(120000)
page.on('pageerror', (err) => console.error(err.message))
const dialog = page.locator('#feedback')
const note = dialog.locator('input')
const message = 'Feedback check ' + crypto.randomUUID()
const load = async (link) => {
  await page.goto(link, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.G?.S.play)
  await page.waitForTimeout(3000)
}
try {
  await load(base + '/?auto&feedback&view=1&x=30&z=198&y=188&yaw=.04&pitch=-.42&roll=0&fov=60&h=13&w=0')
  await page.keyboard.press('F8')
  await dialog.waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.keyboard.press('F8')
  await dialog.waitFor()
  const time = await page.evaluate(() => G.S.time)
  await dialog.locator('canvas').click()
  console.log(await dialog.locator('output').innerText())
  await note.fill(message)
  assert.equal(await page.evaluate(() => G.S.time), time)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  await page.route('**/__feedback', (r) => r.fulfill({ status: 500 }), { times: 1 })
  await page.keyboard.press('Enter')
  await page.getByText(/Could not save locally/).waitFor()
  assert.equal(await note.inputValue(), message)
  const saved = page.waitForResponse(base + '/__feedback')
  await page.keyboard.press('Enter')
  const response = await saved
  assert.equal(response.status(), 201)
  const id = await response.text()
  assert.match(id, /^[\dTZ.a-f-]+$/)
  const dir = '.feedback/inbox/' + id
  const report = JSON.parse(await readFile(dir + '/report.json', 'utf8'))
  assert.equal(report.note, message)
  try {
    await dialog.waitFor({ state: 'hidden' })
    await page.waitForFunction((t) => G.S.time > t, time)
    assert.ok((await readFile(dir + '/screenshot.jpg')).length > 10000)
    assert.ok(report.mark.target && Math.abs(report.mark.u - 0.5) < 0.01)
    console.log('Target', report.mark.target)
    assert.ok(report.mark.target.y < 140 && report.mark.target.y > 65)
    assert.equal(report.player.x, 30)
    assert.equal(report.camera.z, 198)
    assert.ok(!(await page.request.get(base + '/' + dir + '/report.json')).ok())
    console.log('Reopening', report.link)
    await load(report.link)
    const pose = await page.evaluate(() => [
      ...G.camera.position.toArray(),
      G.camera.rotation.y,
      G.camera.rotation.x,
      G.camera.fov
    ])
    ;[30, 188, 198, 0.04, -0.42, 60].forEach((value, i) => assert.ok(Math.abs(value - pose[i]) < 0.001, pose.join()))
    console.log('Replay verified', pose)
  } finally {
    await rm(dir, { recursive: true })
  }
} finally {
  await browser.close()
}
