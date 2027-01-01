import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U } from '../../shared.js'

// Small helpers: painted parts that become one mesh, and materials that are not black under the lamps of the night.
const lit = []
export const night = {
  /** once a picture: a little of their own colour stands for the light of the street lamps on the bank */
  update(exposure = 1) {
    for (const m of lit)
      m.emissiveIntensity =
        m.glow * U.uNight.value + ((m.fill || 0) * (1 - 0.7 * U.uNight.value)) / Math.max(0.05, exposure)
  }
}
export const material = (o = {}, glow, key, edit) =>
  dress(new T.MeshStandardMaterial({ roughness: 0.7, ...o }), glow, key, edit)
/** gives a material that little light of its own */
export function dress(m, glow = 0.16, key = '', edit = null) {
  m.glow = glow
  m.emissive.set(0xffdfb8)
  m.emissiveIntensity = 0
  m.customProgramCacheKey = () => 'trout' + key
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance*=diffuseColor.rgb;'
    )
    edit?.(s)
  }
  lit.push(m)
  return m
}
export const plain = material({ vertexColors: true, roughness: 0.55 })
const C = new T.Color()
/** collects coloured pieces: put(geometry, colour, x, y, z, rx, ry, rz) */
export function pieces() {
  const all = []
  return {
    put(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const q = g.index ? g.toNonIndexed() : g,
        n = q.attributes.position.count,
        c = new Float32Array(n * 3)
      C.set(color)
      for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3)
      q.setAttribute('color', new T.BufferAttribute(c, 3))
      q.deleteAttribute('uv')
      q.applyMatrix4(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
          new T.Vector3(1, 1, 1)
        )
      )
      all.push(q)
    },
    done(mat = plain) {
      const m = new T.Mesh(mergeGeometries(all), mat)
      m.castShadow = m.receiveShadow = true
      return m
    }
  }
}
