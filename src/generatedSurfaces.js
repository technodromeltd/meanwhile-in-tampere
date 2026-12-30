import * as THREE from 'three'

// tools/bake_all_surfaces.py stores one JSON line, then two tightly packed
// RGBA8 arrays. The final relief layer also drives the road contact model.
export async function generatedSurfaces(renderer, layers, size, aniso, extra = []) {
  const response = await fetch(import.meta.env.BASE_URL + 'data/generated/surfaces-' + size + '.bin')
  if (!response.ok) throw Error('Surface bundle HTTP ' + response.status)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return uploadSurfaces(renderer, layers, size, aniso, bytes, extra)
}

export function uploadSurfaces(renderer, layers, size, aniso, bytes, extra = []) {
  const end = bytes.indexOf(10)
  if (end < 0 || end > 4096) throw Error('Invalid surface header')
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)))
  const data = bytes.subarray(end + 1),
    stride = size * size * 4
  if (
    header.size !== size ||
    JSON.stringify(header.names) !== JSON.stringify(layers) ||
    data.length !== (2 * layers.length + 1) * stride
  )
    throw Error('Surface catalog mismatch')

  function array(pixels, srgb) {
    const t = new THREE.DataArrayTexture(pixels, size, size, pixels.length / stride)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.anisotropy = aniso
    t.generateMipmaps = true
    t.needsUpdate = true
    return t
  }
  const split = stride * layers.length
  let relief = data.subarray(split)
  if (extra.length) {
    if (extra.some((tile) => tile.length !== stride)) throw Error('Wrong detail tile size')
    const joined = new Uint8Array(relief.length + extra.length * stride)
    joined.set(relief)
    extra.forEach((tile, i) => joined.set(tile, relief.length + stride * i))
    relief = joined
  }
  const tD = array(data.subarray(0, split), true),
    tN = array(relief, false)
  try {
    renderer.initTexture(tD)
    renderer.initTexture(tN)
  } catch (error) {
    tD.dispose()
    tN.dispose()
    throw error
  }
  const hollows = () => {
    const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset + data.length - stride, stride)
    return createImageBitmap(new ImageData(pixels, size, size), { imageOrientation: 'flipY' })
  }
  return { tD, tN, hollows }
}
