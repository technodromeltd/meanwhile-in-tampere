import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { english } from './language.js'
import { BOX } from './solids.js'

const X = -107,
  Z = 38
export function kiosk(scene, camera, W, solids, S, folk, speech, money, sound) {
  const y = W.ground(X, Z)
  const shop = new T.Group(),
    meal = new T.Group(),
    arm = new T.Group()
  scene.add(shop, meal)
  shop.position.set(X, y, Z)
  shop.rotation.y = Math.PI
  solids.add(BOX, X, Z, 0, 1.58, 1.06, 0.04, y - 0.35, y + 2.9)
  const vendor = { x: X, y: y + 0.12, z: Z + 0.12, a: 0, still: true, clip: 'idle', ph0: 0, vendor: true, free: true }
  let registered,
    pieces = []
  function part(g, color, x, y, z, rx = 0, rz = 0) {
    const c = new T.Color(color)
    g.rotateX(rx).rotateZ(rz).translate(x, y, z)
    g.setAttribute(
      'color',
      new T.Float32BufferAttribute(Array(g.attributes.position.count).fill(c.toArray()).flat(), 3)
    )
    pieces.push(g)
  }
  const box = (c, x, y, z, w, h, d, r = 0) => part(new T.BoxGeometry(w, h, d), c, x, y, z, r)
  const tube = (c, x, y, z, r, h, a = 0) => part(new T.CylinderGeometry(r, r, h, 16), c, x, y, z, a)
  function finish(group) {
    const mesh = new T.Mesh(mergeGeometries(pieces), new T.MeshStandardMaterial({ vertexColors: true }))
    mesh.receiveShadow = true
    mesh.castShadow = group === shop
    group.add(mesh)
    pieces = []
  }
  const wine = 0x791827,
    cream = 0xffe6b3,
    oak = 0xbc7240
  // The collision box keeps visitors outside. Leave a hollow work area behind the serving ledge.
  box(0x664332, 0, -0.02, 0, 3.1, 0.28, 2)
  box(wine, 0, 0.5, 0.94, 3.1, 1, 0.12)
  box(wine, 0, 0.5, -0.96, 3.1, 1, 0.1)
  box(wine, 0, 1.68, -0.96, 3.1, 1.7, 0.1)
  for (const i of [-1, 1]) {
    box(wine, i * 1.49, 1.225, 0, 0.12, 2.45, 2)
    box(cream, i * 1.49, 1.65, 1, 0.12, 1.6, 0.06)
  }
  for (let i = -11; i <= 11; i++) box(0x9b2932, i * 0.13, 0.47, 1, 0.113, 0.92, 0.032)
  box(oak, 0, 1, 0.85, 3.32, 0.1, 0.78)
  box(0x443336, 0, 2.48, 0, 3.46, 0.16, 2.34)
  for (let i = -8; i <= 8; i++) {
    const c = i % 2 ? wine : cream
    box(c, i * 0.2, 2.36, 1.27, 0.201, 0.06, 0.86, 0.27)
    box(c, i * 0.2, 2.16, 1.67, 0.201, 0.18, 0.04)
    tube(0xffd484, i * 0.19, 2.18, 1.38, 0.034, 0.07)
  }
  box(0x35302c, -0.76, 1.085, 0.84, 1.06, 0.07, 0.61)
  for (let i = 0; i < 8; i++) tube(0x39211f + i * 0x010000, -1.2 + i * 0.125, 1.17, 0.85, 0.047, 0.44, 1.57)
  for (let i = 0; i < 3; i++) {
    tube(0xb32137, 0.38 + i * 0.19, 1.16, 0.78, 0.079, 0.22)
    tube(cream, 0.38 + i * 0.19, 1.28, 0.78, 0.082, 0.03)
  }
  function sign(title, sub, x, h, z, w, d) {
    const cv = document.createElement('canvas')
    cv.width = 1024
    cv.height = Math.round((1024 * d) / w)
    const ctx = cv.getContext('2d')
    ctx.fillStyle = '#54131e'
    ctx.fillRect(0, 0, 1024, cv.height)
    ctx.strokeStyle = ctx.fillStyle = '#ffe2a1'
    ctx.lineWidth = 7
    ctx.strokeRect(10, 10, 1004, cv.height - 20)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + (sub ? 148 : 89) + 'px Georgia'
    ctx.fillText(title, 512, cv.height * (sub ? 0.32 : 0.53), 930)
    if (sub) {
      ctx.font = 'bold 225px Georgia'
      ctx.fillText(sub, 512, cv.height * 0.69, 900)
    }
    const map = new T.CanvasTexture(cv)
    map.colorSpace = T.SRGBColorSpace
    const panel = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map }))
    panel.position.set(x, h, z)
    shop.add(panel)
  }
  sign('MUSTAMAKKARA', '', 0, 2.76, 0.98, 3.36, 0.51)
  sign('PUOLUKALLA', '3,50 €', 0.85, 0.54, 1.04, 0.98, 0.71)
  finish(shop)
  // Folded paper around the base, with a separate cut end that follows each bite.
  tube(cream, 0, 0.015, 0, 0.047, 0.119)
  for (let i = -2; i <= 2; i++) box(0xfff1d6, i * 0.015, 0.052, 0.034, 0.018, 0.071, 0.007, i * 0.12)
  finish(meal)
  // Preserve the casing below each cut. Only the exposed end and draw range move.
  const sides = 48,
    rows = 80,
    ring = sides + 1
  const skin = new T.CylinderGeometry(0.032, 0.032, 0.18, sides, rows, true)
  const pos = skin.attributes.position,
    colors = []
  const center = (t) => 0.029 * t * t
  const rim = (angle, t) =>
    0.0315 + 0.0013 * Math.sin(13 * t) + 0.00085 * Math.sin(angle * 5 + t * 22) + 0.0005 * Math.cos(angle * 11 - t * 58)
  const edge = (angle, t) => (t < 1 ? 0.003 * Math.cos(5 * angle) + 0.0017 * Math.sin(11 * angle) : 0)
  // CylinderGeometry starts at the top. Flip the axis with a half turn.
  skin.rotateX(Math.PI)
  // Three builds columns first. Reindex by horizontal ring so shortening the draw range removes whole slices.
  const triangles = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < sides; x++) {
      const a = y * ring + x,
        b = a + ring
      triangles.push(a, b, a + 1, b, b + 1, a + 1)
    }
  skin.setIndex(triangles)
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / ring) / rows,
      a = ((i % ring) * 2 * Math.PI) / sides
    const radius = rim(a, t)
    pos.setXYZ(i, center(t) + Math.sin(a) * radius, 0.062 + 0.18 * t + edge(a, t), -Math.cos(a) * radius)
    const shade =
      0.8 +
      0.24 * Math.sin(a * 7 + t * 34) +
      0.18 * Math.cos(a * 16 - t * 19) +
      0.19 * Math.sin(a * 17 + t * 181) * Math.cos(a * 11 - t * 235)
    colors.push(...new T.Color(0x512d23).multiplyScalar(shade).toArray())
  }
  skin.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  skin.computeVertexNormals()
  meal.add(new T.Mesh(skin, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43 })))
  const end = new T.Group()
  meal.add(end, arm)
  const cut = new T.CircleGeometry(0.032, sides)
  cut.rotateX(-Math.PI / 2)
  end.add(new T.Mesh(cut, new T.MeshStandardMaterial({ color: 0x50211f })))
  // Rye grains and small pieces of fat in the filling.
  for (let i = 0; i < 92; i++) {
    const a = 2.4 * i,
      r = 0.028 * Math.sqrt(i / 92)
    part(
      new T.SphereGeometry(0.0011 + 0.0008 * (1 + Math.sin(i * 41)), 6, 4).scale(1, 0.55, 1.42),
      [0x291716, 0x793933, 0x9c6a51, 0xd4ae85, 0x532a21][i % 5],
      Math.sin(a) * r,
      0.0006,
      Math.cos(a) * r,
      0,
      a
    )
  }
  // Crushed lingonberries cling to one edge of the serving.
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      r = 0.016 * Math.sqrt(i / 18)
    part(
      new T.SphereGeometry(0.006 + 0.0015 * Math.sin(i), 9, 7),
      i % 3 ? 0xa80924 : 0xd12635,
      0.014 + Math.sin(a) * r,
      0.004 + 0.003 * Math.cos(i),
      Math.cos(a) * r
    )
  }
  finish(end)
  let shown = -1
  function portion(count) {
    if (count === shown) return
    shown = count
    skin.setDrawRange(0, (sides * 6 * rows * count) / 5)
    end.visible = count > 0
    const t = count / 5
    end.position.set(center(t), 0.062 + 0.18 * t, 0)
    const p = cut.attributes.position
    for (let i = 0; i <= sides; i++) {
      const a = (i * Math.PI * 2) / sides,
        r = rim(a, t)
      p.setXYZ(i + 1, Math.sin(a) * r, edge(a, t), -Math.cos(a) * r)
    }
    p.needsUpdate = true
  }
  tube(0x293848, 0.042, -0.13, 0.061, 0.056, 0.25, -0.68)
  for (let i = 0; i < 4; i++)
    part(new T.SphereGeometry(0.022, 10, 7).scale(1.7, 0.68, 1), 0xbc815e, 0.018, 0.032 - i * 0.023, 0.042)
  finish(arm)
  meal.visible = false
  function offer() {
    if (S.snack) return { t: 'bite', s: (english ? 'take a bite' : 'haukkaa pala') + ' · ' + S.snack.remaining + '/5' }
    if (Math.abs(S.p.x - X) < 1.94 && Math.abs(S.p.y - y) < 1 && S.p.z < Z - 0.9 && S.p.z > Z - 3.7)
      return { t: 'buy', s: english ? 'buy black sausage · €3.50' : 'osta mustaamakkaraa · 3,50 €' }
  }
  function use() {
    if (!S.snack) {
      if (!money.buy('sausage')) return
      if (sound.x) sound.buf('bite')
      S.snack = { kind: 'snack', remaining: 5, bite: 0, start: null }
      speech.vendor(vendor.av ? vendor : { ...vendor, av: { f: true, i: 1 } })
    } else if (S.snack.start === null) {
      S.snack.start = S.time
      if (sound.x) sound.shot('bite', 0.46, { rate: 0.94 + Math.random() * 0.13 })
    }
  }
  function update() {
    if (folk.still && folk.still !== registered) {
      registered = folk.still
      registered.unshift(vendor)
    }
    const n = S.snack
    meal.visible = !!(n && !S.concertSeat && S.play && S.mode === 'walk' && !S.parkour && !S.down && !S.climb)
    if (!n) return
    const t = n.start === null ? 0 : Math.min(1, (S.time - n.start) / 0.82)
    n.bite = Math.sin(t * Math.PI) ** 2
    if (t === 1) {
      n.start = null
      if (!--n.remaining) {
        S.snack = null
        meal.visible = false
        return
      }
    }
    if (!meal.visible) return
    portion(n.remaining - (t > 0.5 ? 1 : 0))
    arm.visible = !S.cam
    if (!S.cam) {
      meal.quaternion.copy(camera.quaternion)
      meal.position
        .set(0.215 - 0.155 * n.bite, -0.225 + 0.108 * n.bite + 0.006 * Math.sin(S.time * 6), -0.46 + 0.22 * n.bite)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
      meal.rotateZ(0.24)
      meal.rotateX(0.08 + n.bite * 0.95)
    } else {
      const hand = folk.parkour?.contacts.palms[1]
      if (!hand || !folk.me) {
        meal.visible = false
        return
      }
      meal.rotation.set(0, folk.me.fa + Math.PI, 0)
      meal.position.copy(hand).applyQuaternion(meal.quaternion).add(S.p)
      meal.rotateX(-0.2 - n.bite * 0.58)
    }
  }
  return { offer, use, update }
}
