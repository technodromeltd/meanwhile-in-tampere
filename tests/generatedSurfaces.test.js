import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { SRGBColorSpace, NoColorSpace, RepeatWrapping } from 'three'
import { readSheets, uploadSurfaces } from '../src/generatedSurfaces.js'

const catalog = JSON.parse(readFileSync(new URL('../public/photo/materials/materials.json', import.meta.url)))
const base = catalog.layer_order.filter((name) => !['red_brick', 'asphalt'].includes(name))
const extra = ['yellow_brick', 'snow_slush', 'sett_fan', 'moss', 'needles', 'litter']

const file = (name) => readFileSync(new URL('../public/data/generated/' + name, import.meta.url)),
  stored = gunzipSync(file('surfaces-128.bin'))
// the content of a bundle of 256 pixels: another number for every layer and channel
function made(names) {
  const head = Buffer.from(JSON.stringify({ size: 256, names }) + '\n'),
    pixels = new Uint8Array((2 * names.length + 1) * 256 * 256 * 4)
  for (let i = 0; i < pixels.length; i++) pixels[i] = 4 * Math.floor(i / 262144) + (i % 4)
  return new Uint8Array(Buffer.concat([head, pixels]))
}

test('the six sheets become the two arrays again, every layer and channel in its place', async () => {
  const bundle = new Uint8Array(file('surfaces-256.sheets')),
    end = bundle.indexOf(10),
    head = JSON.parse(Buffer.from(bundle.subarray(0, end)))
  assert.equal(
    head.sheets.reduce((s, n) => s + n, end + 1),
    bundle.length
  )
  // instead of the pictures: where they would have pixels of layer k, the number that made() gives it
  let sheet = 0
  const n = head.names.length,
    decode = async (webp) => {
      assert.equal(Buffer.from(webp.subarray(8, 12)).toString(), 'WEBP')
      const s = sheet++,
        count = s < 2 ? n : n + 1,
        width = head.columns * 256,
        height = Math.ceil(count / head.columns) * 256,
        data = new Uint8ClampedArray(width * height * 4)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const k = (y >> 8) * head.columns + (x >> 8) + (s < 2 ? 0 : n)
          for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = 4 * k + (s ? (s === 1 ? 3 : s - 2) : c)
        }
      return { data, width, height }
    }
  assert.deepEqual(await readSheets(bundle, decode), made(head.names))
})

for (const size of [128, 256]) {
  test('generated surface channels, layer order and fallback checks at ' + size, () => {
    const layers = size === 128 ? base : base.concat(extra)
    const bytes = size === 128 ? stored : made(layers)
    const uploads = [],
      renderer = {
        initTexture(t) {
          uploads.push(t)
        }
      }
    assert.throws(() => uploadSurfaces(renderer, layers.slice().reverse(), size, 4, bytes), /catalog mismatch/)
    assert.throws(() => uploadSurfaces(renderer, layers, size, 4, bytes.subarray(0, -4)), /catalog mismatch/)
    assert.equal(uploads.length, 0)
    const { tD, tN } = uploadSurfaces(renderer, layers, size, 4, bytes)
    assert.equal(uploads.length, 2)
    assert.equal(tD.colorSpace, SRGBColorSpace)
    assert.equal(tN.colorSpace, NoColorSpace)
    for (const t of [tD, tN]) {
      assert.equal(t.image.depth, layers.length + Number(t === tN))
      assert.equal(t.image.data.length, size * size * 4 * t.image.depth)
      assert.equal(t.generateMipmaps, true)
      assert.equal(t.wrapS, RepeatWrapping)
      assert.equal(t.wrapT, RepeatWrapping)
    }
    if (size !== 128) return
    const macro = tN.image.data.subarray(-size * size * 4)
    let wet = 0
    for (let i = 2; i < macro.length; i += 4) if (macro[i] < 128) wet++
    assert.ok(Math.abs(wet / (size * size) - 0.5) < 0.02)
  })
}

test('mixed mode preserves the macro layer and appends the three grain tiles in order', () => {
  const size = 256,
    stride = size * size * 4
  const tiles = [17, 61, 93].map((value) => new Uint8Array(stride).fill(value))
  const renderer = { initTexture() {} },
    layers = base.concat(extra),
    bytes = made(layers)
  const { tD, tN } = uploadSurfaces(renderer, layers, size, 4, bytes, tiles)
  assert.equal(tD.image.depth, layers.length)
  assert.equal(tN.image.depth, layers.length + 4)
  const macro = stride * layers.length
  assert.deepEqual(tN.image.data.slice(macro, macro + stride), new Uint8Array(bytes.subarray(-stride)))
  tiles.forEach((tile, index) => {
    const start = macro + (index + 1) * stride
    assert.deepEqual(tN.image.data.slice(start, start + stride), tile)
  })
  assert.throws(() => uploadSurfaces(renderer, layers, size, 4, bytes, [new Uint8Array(4)]), /tile size/)
})
