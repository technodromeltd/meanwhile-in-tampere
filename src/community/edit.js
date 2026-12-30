// ?edit in the address: a small panel for people who add details. It shows where you stand and what you point at,
// and copies both in the form that detail.json wants. Nothing here runs in the normal game.
import { toBearing, toLatLon } from './format.js'

const round = (v, n = 2) => +v.toFixed(n)

/** The first point of ground in the middle of the picture, at most 200 m away. */
function pointAt(camera, W) {
  const e = camera.matrixWorld.elements
  const p = camera.position
  for (let d = 0.5; d < 200; d += d < 20 ? 0.1 : 0.5) {
    const x = p.x - e[8] * d
    const y = p.y - e[9] * d
    const z = p.z - e[10] * d
    if (y <= W.ground(x, z, y + 0.5)) return { x, z }
  }
  return null
}

export function openEditor({ camera, S, W, community, toast }) {
  const box = document.createElement('div')
  box.style.cssText =
    'position:fixed;left:12px;top:50%;translate:0 -50%;z-index:4;padding:10px 12px;border-radius:8px;background:#12171ce6;color:#f3f1ec;font:12px/1.6 ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none'
  const dot = document.createElement('div')
  dot.style.cssText =
    'position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #000;z-index:4;pointer-events:none'
  document.body.append(box, dot)
  let aim = null

  const read = () => {
    const p = camera.position
    return {
      place: aim && { x: round(aim.x), z: round(aim.z), turn: 0 },
      view: {
        x: round(p.x),
        z: round(p.z),
        height: round(p.y - W.ground(p.x, p.z, p.y)),
        look: round(toBearing(S.yaw), 1),
        tilt: round((S.pitch * 180) / Math.PI, 1)
      }
    }
  }

  setInterval(() => {
    aim = pointAt(camera, W)
    const { place, view } = read()
    const ll = toLatLon(aim?.x ?? view.x, aim?.z ?? view.z)
    const near = community.list.filter((d) => d.state === 'shown' && d.distance(camera.position) < 60)
    box.textContent = [
      'EDIT  press I to copy',
      place ? `point  x ${place.x}  z ${place.z}` : 'point  look at the ground',
      `lat, lon  ${ll.lat.toFixed(6)}, ${ll.lon.toFixed(6)}`,
      `you    x ${view.x}  z ${view.z}`,
      `look   ${view.look}°  tilt ${view.tilt}°`,
      ...near.map((d) => 'near   ' + d.name),
      ...community.errors.slice(-3).map((e) => 'ERROR  ' + e)
    ].join('\n')
  }, 150)

  addEventListener('keydown', async (e) => {
    if (e.code !== 'KeyI' || e.repeat || e.metaKey || e.ctrlKey) return
    const { place, view } = read()
    const text = `"place": ${JSON.stringify(place)},\n"view": ${JSON.stringify(view)}`
    console.log(text)
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied', 'Paste place and view into your detail.json.')
    } catch {
      toast('Not copied', 'The text is in the browser console instead.')
    }
  })
}
