import * as T from 'three'
import { surface } from './trail.js'
import timber from './materials/rough_wood.webp'
import timberN from './materials/rough_wood_n.webp'
import top from './materials/wood_table_worn.webp'
import topN from './materials/wood_table_worn_n.webp'
import wool from './materials/wool_boucle.webp'
import woolN from './materials/wool_boucle_n.webp'
import linen from './materials/rough_linen.webp'
import linenN from './materials/rough_linen_n.webp'

let seed = 41
export const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const loader = new T.TextureLoader()
const files = new Map()
// The visitors and the small items by the hearth occupy only a few
// hundred pixels. Drop their unused top mip level before uploading.
export function fitMap(texture, limit) {
  const img = texture?.image
  if (!img || img.width <= limit) return
  const dst = document.createElement('canvas')
  dst.width = limit
  dst.height = Math.round((img.height * limit) / img.width)
  const ctx = dst.getContext('2d')
  if (!ctx) return
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, dst.width, dst.height)
  texture.image = dst
  texture.needsUpdate = true
}
function load(url, color, limit) {
  if (!files.has(url)) {
    const map = loader.load(url, limit ? (t) => fitMap(t, limit) : undefined)
    map.anisotropy = 4
    map.wrapS = map.wrapT = T.RepeatWrapping
    if (color) map.colorSpace = T.SRGBColorSpace
    files.set(url, map)
  }
  return files.get(url)
}
function scan(c, base, normal, strength, extra = {}, limit) {
  return surface(c, {
    map: load(base, true, limit),
    normalMap: load(normal, false, limit),
    normalScale: new T.Vector2(strength, strength),
    ...extra
  })
}
function local(c, asset, n, extra, limit = 512) {
  const prefix = import.meta.env.BASE_URL + 'photo/materials/' + asset
  return scan(c, prefix + '_color.webp', prefix + '_normal.webp', n, extra, limit)
}
export const beam = scan('#ae9472', timber, timberN, 0.72)
export const wood = scan('#efd4b1', timber, timberN, 0.48)
export const tableWood = scan('#fff6e2', top, topN, 0.35, { roughness: 0.65 })
export const blanket = scan('#aa9180', wool, woolN, 0.36, { side: T.DoubleSide })
export const canvas = scan('#8b8055', linen, linenN, 0.22, { side: T.DoubleSide, vertexColors: true })
export const snow = local('#ebeef2', '17_snow_trampled', 0.39, { vertexColors: true }, 1024)
export const bark = local('#bca68d', '32_bark_spruce', 0.56)
export const metal = local('#817f74', '31_rusty_steel', 0.51, { roughness: 0.65, metalness: 0.18 })
export const stone = local('#a5a198', '10_bedrock', 0.88)
export const sack = scan('#292d2e', linen, linenN, 0.46)
export const rust = scan('#893e2d', linen, linenN, 0.4)
export const hide = surface('#c2b9a2', { side: T.DoubleSide, vertexColors: true, roughness: 1 })

// Ink on the actual timber. Vary the width of strokes and let flecks
// of the grain show through the brushwork.
export function lettering(lines, light = false) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = g.strokeStyle = '#fff'
  for (const [line, y, size] of lines) {
    g.font = (light ? '500 ' : '600 ') + size + 'px "Chalkboard SE","Segoe Print",sans-serif'
    const step = Math.min(925 / line.length, size * 0.77)
    for (let i = 0; i < line.length; i++) {
      g.save()
      g.translate(512 + (i - (line.length - 1) / 2) * step, y + random() * 9 - 4)
      g.rotate((random() - 0.5) * 0.084)
      g.scale(0.94, 0.946 + random() * 0.09)
      g.fillText(line[i], 0, 0, step * 1.04)
      g.restore()
    }
  }
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 9400; i++) g.fillRect(random() * 1024, random() * 512, random() * 6, random() * 3)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return surface(light ? '#e1d3b6' : '#191a19', {
    map,
    alphaTest: 0.47,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  })
}
