// Distance boards beside the streets that leave the old centre: which districts lie ahead and how far by road. One mesh, one draw, the material of the street name plates (marks.js).
import * as THREE from 'three'
import { patch } from '../shared.js'
import { PLATE } from './plate.js'
const RH = 0.3,
  BW = 2.05,
  PX = 64 // metres a row, metres wide, pixels a row
export async function signposts(scene, W) {
  let L
  try {
    const r = await fetch(import.meta.env.BASE_URL + 'map/signs.json')
    L = await r.json()
  } catch (e) {
    console.warn('no distance boards', e)
    return null
  }
  const rows = L.reduce((a, s) => a + s[4].length, 0) + 1,
    c = document.createElement('canvas'),
    cw = Math.round((PX * BW) / RH)
  c.width = cw
  c.height = rows * PX
  const g = c.getContext('2d')
  g.fillStyle = '#0b3f86'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#8b8e90'
  g.fillRect(0, 0, cw, PX)
  g.fillStyle = '#f4f6f6'
  g.textBaseline = 'middle'
  const P = [],
    N = [],
    T = [],
    I = [],
    quad = (a, b, h0, h1, n, uv) => {
      const o = P.length / 3
      P.push(a[0], h0, a[1], b[0], h0, b[1], b[0], h1, b[1], a[0], h1, a[1])
      for (let i = 0; i < 4; i++) N.push(...n)
      T.push(uv[0], uv[3], uv[2], uv[3], uv[2], uv[1], uv[0], uv[1])
      I.push(o, o + 1, o + 2, o, o + 2, o + 3)
    },
    grey = [0.3, 0.2 / rows, 0.4, 0.6 / rows]
  let r = 1
  for (const [x, z, dx, dz, names] of L) {
    const n = names.length,
      r0 = r
    for (const [t, km] of names) {
      const y = (r + 0.53) * PX
      g.font = `600 ${PX * 0.6}px "Helvetica Neue",Arial,sans-serif`
      g.textAlign = 'left'
      g.fillText(t, PX * 0.45, y, cw - PX * 1.8)
      g.textAlign = 'right'
      g.fillText(km, cw - PX * 0.45, y)
      r++
    }
    g.strokeStyle = '#f4f6f6'
    g.lineWidth = 3
    g.strokeRect(6, r0 * PX + 6, cw - 12, n * PX - 12)
    // one reads it on the way out: the face looks back at the driver; t is the driver's right
    const t = [-dz, dx],
      y = Math.min(W.ground(x, z), W.ground(x + t[0] * 0.8, z + t[1] * 0.8), W.ground(x - t[0] * 0.8, z - t[1] * 0.8)),
      h0 = y + 2.2,
      h1 = h0 + n * RH,
      at = (s, f) => [x + t[0] * s + dx * f, z + t[1] * s + dz * f],
      uv = [0, r0 / rows, 1, (r0 + n) / rows],
      b = BW / 2,
      e = 0.022
    quad(at(-b, -e), at(b, -e), h0, h1, [-dx, 0, -dz], uv)
    quad(at(b, e), at(-b, e), h0, h1, [dx, 0, dz], grey)
    quad(at(-b, e), at(-b, -e), h0, h1, [-t[0], 0, -t[1]], grey)
    quad(at(b, -e), at(b, e), h0, h1, [t[0], 0, t[1]], grey)
    for (const s of [-0.62, 0.62])
      for (let k = 0; k < 6; k++) {
        const u = (k / 6) * 6.2832,
          v = ((k + 1) / 6) * 6.2832,
          m = (u + v) / 2,
          q = 0.038,
          o = at(s, 0.065)
        quad(
          [o[0] + Math.cos(v) * q, o[1] + Math.sin(v) * q],
          [o[0] + Math.cos(u) * q, o[1] + Math.sin(u) * q],
          y - 0.3,
          h1 - 0.03,
          [Math.cos(m), 0, Math.sin(m)],
          grey
        )
      }
    for (const s of [-0.62, 0.62]) W.addPost?.(...at(s, 0.065))
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false
  t.anisotropy = 8
  const G = new THREE.BufferGeometry()
  for (const [k, v, n] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['uv', T, 2]
  ])
    G.setAttribute(k, new THREE.Float32BufferAttribute(v, n))
  G.setIndex(I)
  const m = new THREE.Mesh(
    G,
    patch(
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, side: THREE.DoubleSide }),
      { fm: PLATE },
      'nameplates'
    )
  )
  m.matrixAutoUpdate = false
  m.receiveShadow = true
  m.name = 'distance boards'
  scene.add(m)
  return m
}
