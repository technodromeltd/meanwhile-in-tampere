import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { SRGBColorSpace, NoColorSpace, RepeatWrapping } from 'three'
import { uploadSurfaces } from '../src/generatedSurfaces.js'

const catalog = JSON.parse(readFileSync(new URL('../public/photo/materials/materials.json', import.meta.url)))
const base = catalog.layer_order.filter((name) => !['red_brick', 'asphalt'].includes(name))
const extra = ['yellow_brick', 'snow_slush', 'sett_fan', 'moss', 'needles', 'litter']

for (const size of [128, 256]) {
  test('generated surface channels, layer order and fallback checks at ' + size, () => {
    const layers = size === 128 ? base : base.concat(extra)
    const bytes = gunzipSync(
      readFileSync(new URL('../public/data/generated/surfaces-' + size + '.bin', import.meta.url))
    )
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
    const macro = tN.image.data.subarray(-size * size * 4)
    let wet = 0
    for (let i = 2; i < macro.length; i += 4) if (macro[i] < 128) wet++
    assert.ok(Math.abs(wet / (size * size) - 0.5) < 0.02)
  })
}

test('mixed mode preserves the macro layer and appends the three grain tiles in order', () => {
  const size = 256,
    stride = size * size * 4
  const bytes = gunzipSync(readFileSync(new URL('../public/data/generated/surfaces-256.bin', import.meta.url)))
  const tiles = [17, 61, 93].map((value) => new Uint8Array(stride).fill(value))
  const renderer = { initTexture() {} },
    layers = base.concat(extra)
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
