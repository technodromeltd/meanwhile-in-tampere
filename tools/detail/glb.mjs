// Reads the head of a GLB file: enough to know what is inside without a 3D library.

const ALLOWED_EXTENSIONS = new Set([
  'EXT_meshopt_compression',
  'KHR_mesh_quantization',
  'EXT_texture_webp',
  'KHR_texture_transform'
])

/** Width and height of a PNG, JPEG or WebP picture, or null. */
export function pictureSize(b) {
  if (b.length < 30) return null
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16)
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21)
      return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) return null
      const m = b[i + 1]
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
        return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
      i += 2 + b.readUInt16BE(i + 2)
    }
  }
  return null
}

/** { triangles, textures: [[w, h]], problems: [text] } of a GLB file. With `below` only triangles under that node count. */
export function readGlb(b, below) {
  const problems = []
  if (b.length < 20 || b.toString('latin1', 0, 4) !== 'glTF' || b.readUInt32LE(4) !== 2)
    return { triangles: 0, textures: [], problems: ['is not a GLB file of version 2'] }
  const jsonLength = b.readUInt32LE(12)
  let g
  try {
    g = JSON.parse(b.toString('utf8', 20, 20 + jsonLength))
  } catch {
    return { triangles: 0, textures: [], problems: ['has a broken head'] }
  }
  const body = b.subarray(20 + jsonLength + 8)
  for (const key of ['animations', 'skins', 'cameras'])
    if (g[key]?.length) problems.push(`has ${key}: remove them, details stand still`)
  for (const e of g.extensionsUsed || [])
    if (!ALLOWED_EXTENSIONS.has(e)) problems.push(`uses ${e}, which the game does not read`)
  if ([...(g.buffers || []), ...(g.images || [])].some((x) => x.uri))
    problems.push('points to other files: put everything into the GLB')

  const meshTriangles = (g.meshes || []).map((m) =>
    m.primitives.reduce((n, p) => {
      if ((p.mode ?? 4) !== 4) problems.push('has lines, points or strips: use plain triangles')
      const a = g.accessors[p.indices ?? p.attributes.POSITION]
      return n + (a?.count || 0) / 3
    }, 0)
  )
  const count = (i) => {
    const node = g.nodes[i]
    return (
      (node.mesh === undefined ? 0 : meshTriangles[node.mesh] || 0) +
      (node.children || []).reduce((n, c) => n + count(c), 0)
    )
  }
  const nodes = g.nodes || []
  const roots = below ? [nodes.findIndex((n) => n.name === below)] : g.scenes?.[g.scene || 0]?.nodes || []
  const triangles = roots.reduce((n, i) => n + count(i), 0)
  const textures = (g.images || []).map((image) => {
    const v = g.bufferViews[image.bufferView]
    return v ? pictureSize(body.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)) : null
  })
  if (textures.includes(null)) problems.push('has a picture that is not PNG, JPEG or WebP')
  return { triangles: Math.round(triangles), textures: textures.filter(Boolean), problems }
}
