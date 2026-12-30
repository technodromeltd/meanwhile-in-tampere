import { AREA } from './outer/chartink.js'

// Only the view travels. In particular, keep test drives, device overrides,
// debug settings and any unrelated parameters out of links.
export function viewLink(base, S, camera, door) {
  const url = new URL(base)
  url.search = url.hash = ''
  const q = url.searchParams
  const p = door || camera.position
  const set = (key, value, places = 4) => q.set(key, String(+value.toFixed(places)))
  set('x', p.x, 3)
  set('z', p.z, 3)
  set('yaw', door ? door.yaw : camera.rotation.y)
  if (!door) {
    q.set('view', '1')
    set('y', p.y, 3)
    set('pitch', camera.rotation.x)
    set('roll', camera.rotation.z)
    set('fov', camera.fov, 2)
  }
  set('h', Math.floor(S.hour * 1e5) / 1e5, 5)
  set('w', S.weather)
  if (S.snow) q.set('winter', '1')
  else if (S.frost) q.set('frost', '1')
  return url.href
}

export function startView(q) {
  const valid = (k, lo, hi) => q.has(k) && q.get(k).trim() !== '' && +q.get(k) >= lo && +q.get(k) <= hi
  if (!valid('h', 0, 23.999999999)) q.delete('h')
  if (!valid('w', 0, 2) || !Number.isInteger(+q.get('w'))) q.delete('w')
  if (!valid('x', AREA.x0, AREA.x1) || !valid('z', AREA.z0, AREA.z1)) {
    q.delete('x')
    q.delete('z')
  }
  if (!valid('yaw', -1e6, 1e6)) q.delete('yaw')
  if (!valid('pitch', -1.571, 1.571)) q.delete('pitch')
  if (!valid('y', 0, 900)) q.delete('y')
  if (!q.has('x') || !q.has('y') || !q.has('view')) return null
  return {
    x: +q.get('x'),
    z: +q.get('z'),
    y: +q.get('y'),
    yaw: +q.get('yaw'),
    pitch: +q.get('pitch'),
    fov: valid('fov', 6, 110) ? +q.get('fov') : 78,
    roll: valid('roll', -3.142, 3.142) ? +q.get('roll') : 0
  }
}

export async function shareView(S, camera, hall, notify) {
  const door = hall.in ? hall.at.doors[0] : null
  const link = viewLink(location.href, S, camera, door)
  const what = door ? 'Entrance link' : 'View link'
  try {
    await navigator.clipboard.writeText(link)
    notify(
      what + ' copied',
      door ? 'Opens outside ' + hall.at.id + '.' : 'Opens here with this camera angle, time, season and weather.'
    )
  } catch {
    // LAN play over HTTP, locked-down clipboard permissions and gamepads.
    document.exitPointerLock?.()
    window.prompt(what + ' — copy this address', link)
  }
}
