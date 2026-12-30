// Starts the game with the detail in it, checks it against the streets, tracks, water and houses that are really there,
// and takes the same picture without and with it: before.jpg and after.jpg.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { toYaw } from '../../src/community/format.js'
import { FOLDER, fingerprint, pictureHash, problemsOf } from './check.mjs'
import { inspect } from './inspect.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SIZE = { width: 1280, height: 720 }
const LOAD = 240e3 // a slow computer may need minutes for the first start

async function openBrowser() {
  const args = [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])
  ]
  for (const channel of [process.env.BROWSER_CHANNEL, 'chrome', 'msedge', 'chromium'].filter(Boolean))
    try {
      return await chromium.launch({ channel, args })
    } catch {}
  throw new Error('no Chrome or Edge found. Install one, or run: npx playwright-core install chromium')
}

export async function pictures(name) {
  const early = problemsOf(name, { pictures: false })
  if (early.length) {
    console.log(`✗ ${name}\n${early.map((p) => '    ' + p).join('\n')}`)
    return false
  }
  const folder = path.join(FOLDER, name)
  const { view, place } = JSON.parse(fs.readFileSync(path.join(folder, 'detail.json'), 'utf8'))
  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { port: 0, host: '127.0.0.1', hmr: false }
  })
  await server.listen()
  let browser
  try {
    browser = await openBrowser()
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const q = new URLSearchParams({
      auto: '',
      fixed: '',
      q: 'high',
      h: '14',
      w: '0',
      x: view.x,
      z: view.z,
      yaw: toYaw(view.look)
    })
    console.log('Starting the game, this can take a minute …')
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?${q}`)
    await page.waitForFunction(
      () => window.G?.community && document.querySelector('#go')?.style.display === 'flex',
      null,
      { timeout: LOAD }
    )
    // everything of the neighbourhood, and the detail itself
    await page.evaluate(({ x, z }) => G.outer.reach(x, z, 60000, true), place)
    await page.waitForFunction(
      (n) => ['shown', 'broken'].includes(G.community.list.find((d) => d.name === n)?.state),
      name,
      { timeout: LOAD }
    )
    // and what the game loads only after its start page is there
    await page.evaluate(async () => (await import('/src/materials.js')).PH.late)
    await page.waitForFunction(
      () => ['landmarks', 'props3d'].every((k) => ['ready', 'none', undefined].includes((G[k] || G.land)?.state)),
      null,
      { timeout: LOAD }
    )
    await page.waitForTimeout(6000) // textures and trees near the camera become sharp

    await page.evaluate(
      ({ view, yaw }) => {
        const { S, W } = G
        S.mode = 'fly'
        S.p.set(view.x, W.ground(view.x, view.z) + (view.height ?? 1.7), view.z)
        S.yaw = yaw
        S.pitch = (view.tilt * Math.PI) / 180
        document.querySelector('#hud').style.display = 'none'
      },
      { view, yaw: toYaw(view.look) }
    )
    await page.waitForTimeout(2500)
    // from here on nothing moves: both pictures show the same moment
    await page.evaluate(() => (window.__hold = true))
    const shot = async (on, file) => {
      await page.evaluate(
        async ([name, on]) => {
          G.community.setVisible(name, on)
          for (let i = 0; i < 3; i++) {
            G.frame(0)
            await new Promise((r) => requestAnimationFrame(r))
          }
        },
        [name, on]
      )
      await page.screenshot({ path: path.join(folder, file), type: 'jpeg', quality: 80 })
    }
    await shot(false, 'before.jpg')
    await shot(true, 'after.jpg')
    const report = await page.evaluate(inspect, name)
    const problems = [...report.problems, ...errors.slice(0, 3).map((e) => 'the game reported an error: ' + e)]
    fs.writeFileSync(
      path.join(folder, 'check.json'),
      JSON.stringify(
        {
          detail: fingerprint(name),
          before: pictureHash(name, 'before.jpg'),
          after: pictureHash(name, 'after.jpg'),
          triangles: report.triangles,
          drawCalls: report.drawCalls,
          problems
        },
        null,
        2
      ) + '\n'
    )
    console.log(`${report.triangles} triangles, ${report.drawCalls} draw calls`)
    for (const n of report.notes) console.log('    note: ' + n)
    console.log(
      problems.length
        ? `✗ ${name}\n${problems.map((p) => '    ' + p).join('\n')}`
        : `✓ ${name}: look at community/${name}/before.jpg and after.jpg`
    )
    return !problems.length
  } finally {
    await browser?.close()
    await server.close()
  }
}
