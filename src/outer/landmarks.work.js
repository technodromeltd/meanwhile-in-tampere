// Landmarks of the outer world, worker part: unpacks one mesh of tools/acquire/landmarks/lmc.py (gzip; numbers as planes of bytes, places and indices as differences) into the vertex
// layout of src/landmarks.js. layers: name of a surface -> its layer in the texture arrays.
export async function open(url, layers) {
  const r = await fetch(url)
  if (!r.ok || /html/.test(r.headers.get('content-type') || '')) throw new Error(url + ' ' + r.status)
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    hl = new DataView(b.buffer).getUint32(0, true),
    h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))),
    { nv, ni, lo, sc, mats, fl } = h
  let at = 4 + hl
  const plane = (n) => {
      const p = b.subarray(at, at + n)
      at += n
      return p
    },
    F = new Float32Array(nv * 5),
    N = new Int8Array(nv * 4),
    B = new Uint8Array(nv * 12),
    I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  for (let k = 0; k < 3; k++) {
    const p = plane(nv),
      q = plane(nv)
    let v = 0
    for (let i = 0; i < nv; i++) {
      v = (v + p[i] + q[i] * 256) & 65535
      F[i * 5 + k] = lo[k] + v * sc[k]
    }
  }
  for (let k = 0; k < 2; k++) {
    const p = [0, 1, 2, 3].map(() => plane(nv))
    let v = 0
    for (let i = 0; i < nv; i++) {
      v = (v + (p[0][i] | (p[1][i] << 8) | (p[2][i] << 16) | (p[3][i] << 24))) | 0
      F[i * 5 + 3 + k] = v / 1024
    }
  }
  for (let k = 0; k < 3; k++) {
    const p = plane(nv)
    for (let i = 0; i < nv; i++) N[i * 4 + k] = p[i]
  }
  const a = plane(nv),
    w = plane(nv),
    m = plane(nv),
    T = mats.map(([n, ...v]) => [...v.slice(0, 4), n ? (layers[n] ?? 0) : 0, ...v.slice(4)])
  for (let i = 0; i < nv; i++) {
    const o = i * 12,
      t = T[m[i]]
    B[o] = a[i]
    B[o + 1] = w[i]
    if (fl) {
      B[o + 2] = fl[1]
      B[o + 3] = fl[0]
    }
    for (let k = 0; k < 8; k++) B[o + 4 + k] = t[k]
  }
  {
    const p = plane(ni),
      q = plane(ni),
      s = plane(ni)
    let v = 0
    for (let i = 0; i < ni; i++) {
      v = (v + p[i] + q[i] * 256 + s[i] * 65536) & 16777215
      I[i] = v
    }
  }
  const hi = [0, 1, 2].map((k) => lo[k] + 65535 * sc[k]),
    c = lo.map((v, k) => (v + hi[k]) / 2)
  return { F, N, B, I, s: [...c, Math.hypot(...hi.map((v, k) => v - c[k]))] }
}
