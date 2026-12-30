import * as THREE from 'three'

// Pictures of all ground materials, 256 pixels wide: one JSON line, then (size 128) gzipped pixels, two RGBA8 arrays, or (size 256)
// six webp sheets with the same content: colour, roughness, and the four numbers of the relief. The final relief layer also
// drives the road contact model.
export async function generatedSurfaces(renderer, layers, size, aniso, extra = []) {
  const sheets = size === 256,
    response = await fetch(import.meta.env.BASE_URL + `data/generated/surfaces-${size}.${sheets ? 'sheets' : 'bin'}`)
  if (!response.ok) throw Error('Surface bundle HTTP ' + response.status)
  const bytes = sheets
    ? await readSheets(new Uint8Array(await response.arrayBuffer()), decode)
    : new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  return uploadSurfaces(renderer, layers, size, aniso, bytes, extra)
}

async function decode(webp) {
  const b = await createImageBitmap(new Blob([webp], { type: 'image/webp' }), { colorSpaceConversion: 'none' }),
    c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }),
    g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(b, 0, 0)
  b.close()
  return g.getImageData(0, 0, c.width, c.height)
}

// the sheets -> the JSON line and the two arrays, as uploadSurfaces takes them
export async function readSheets(file, decode) {
  const end = file.indexOf(10),
    { sheets, columns, ...head } = JSON.parse(new TextDecoder().decode(file.subarray(0, end))),
    { size, names } = head,
    line = new TextEncoder().encode(JSON.stringify(head) + '\n'),
    stride = size * size * 4,
    out = new Uint8Array(line.length + (2 * names.length + 1) * stride)
  out.set(line)
  let at = end + 1
  const pictures = await Promise.all(sheets.map((n) => decode(file.subarray(at, (at += n)))))
  pictures.forEach(({ data, width }, s) => {
    // sheet 0: the colours of the first array, 1: its alpha, 2 to 5: the channels of the second
    const first = s < 2 ? 0 : names.length,
      count = s < 2 ? names.length : names.length + 1,
      channel = s ? (s + 2) % 4 : 0
    for (let k = 0; k < count; k++)
      for (let y = 0; y < size; y++) {
        let i = (((k / columns) | 0) * size + y) * width * 4 + (k % columns) * size * 4,
          o = line.length + (first + k) * stride + y * size * 4
        for (const e = o + size * 4; o < e; o += 4, i += 4)
          if (s) out[o + channel] = data[i]
          else {
            out[o] = data[i]
            out[o + 1] = data[i + 1]
            out[o + 2] = data[i + 2]
          }
      }
  })
  return out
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
  // the two pictures of one layer: colour and roughness, relief
  const tile = (layer) => [layer, layers.length + layer].map((k) => data.slice(k * stride, (k + 1) * stride))
  return { tD, tN, hollows, tile }
}
