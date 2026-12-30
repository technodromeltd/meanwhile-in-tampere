// Pictures -> all sizes of a texture, packed for the graphics card. This text runs in two workers (texgpu.js makes them from it) or,
// where a worker cannot draw (Safari before 16.4), on the page itself. Job: { src: [Blob], w, h, fmt: 0 ASTC | 1 BC7 | -1 plain,
//  cover: alpha is cover (colours are weighed by it and spread under it), mix: channels taken from which picture, crop, flip, light,
//  stack: pictures one below the other, grid: [columns, rows] of a sheet (w, h = one of them), max: widest when w is not given,
//  lift: smallest value of the second picture's red, last: last size, skip: leave out the largest sizes }
let X = null,
  MEM = null,
  TOP = 0
const cv = (w, h) => {
  const c =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h })
  const g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  return g
}
const T = 65536,
  LIN = T + 8192,
  HEAP = 131072 // stack below T, tables at T, pictures from HEAP
async function start(mod) {
  MEM = new WebAssembly.Memory({ initial: 4 })
  X = (
    await WebAssembly.instantiate(mod, {
      env: { __linear_memory: MEM, __stack_pointer: new WebAssembly.Global({ value: 'i32', mutable: true }, T) }
    })
  ).exports
  X.init(T)
  const L = new Uint16Array(MEM.buffer, LIN, 256),
    G = new Uint8Array(MEM.buffer, LIN + 512, 4096)
  for (let i = 0; i < 256; i++) {
    const v = i / 255
    L[i] = (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 65520
  }
  for (let i = 0; i < 4096; i++) {
    const v = i / 4095
    G[i] = Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)
  } // smaller sizes averaged as light, not as numbers
}
const room = (n) => {
  const at = TOP
  TOP = (TOP + n + 15) & ~15
  const need = TOP - MEM.buffer.byteLength
  if (need > 0) MEM.grow(Math.ceil(need / 65536))
  return at
}
const open = (s) =>
  s instanceof Blob || s instanceof ImageData
    ? createImageBitmap(s, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    : s
async function pixels(b, w, h, c, flip) {
  // picture (or a part of it, in shares of its size) at the wanted size
  const g = cv(w, h),
    s =
      !c && b.width > w
        ? await createImageBitmap(b, {
            resizeWidth: w,
            resizeHeight: h,
            resizeQuality: 'high',
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none'
          })
        : b // sharper than the canvas
  if (flip) g.setTransform(1, 0, 0, -1, 0, h)
  if (c)
    g.drawImage(
      b,
      Math.round(c[0] * b.width),
      Math.round(c[1] * b.height),
      Math.round(c[2] * b.width),
      Math.round(c[3] * b.height),
      0,
      0,
      w,
      h
    )
  else g.drawImage(s, 0, 0, w, h)
  if (s !== b) s.close()
  return g.getImageData(0, 0, w, h).data
}
const stacked = (b, w, h) => {
  const g = cv(w, h)
  b.forEach((q, i) => g.drawImage(q, 0, (h * i) / b.length, w, h / b.length))
  return g.getImageData(0, 0, w, h).data
}
function halfJS(p, w, h, cover) {
  const W = Math.max(1, w >> 1),
    H = Math.max(1, h >> 1),
    o = new Uint8Array(W * H * 4),
    dx = w > 1 ? 4 : 0,
    dy = h > 1 ? w * 4 : 0
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * (h > 1 ? 2 : 1) * w + x * (w > 1 ? 2 : 1)) * 4,
        j = (y * W + x) * 4,
        a = p[i + 3],
        b = p[i + dx + 3],
        c = p[i + dy + 3],
        d = p[i + dx + dy + 3],
        s = a + b + c + d
      for (let k = 0; k < 3; k++)
        o[j + k] = cover
          ? s
            ? (p[i + k] * a + p[i + dx + k] * b + p[i + dy + k] * c + p[i + dx + dy + k] * d) / s + 0.5
            : 0
          : (p[i + k] + p[i + dx + k] + p[i + dy + k] + p[i + dx + dy + k] + 2) >> 2
      o[j + 3] = (s + (cover ? 3 : 2)) >> 2
    }
  return o
}
// without WebAssembly and SIMD: plain pixels
function plain(px, w, h, j) {
  const lv = [],
    n = w * h
  let p = new Uint8Array(px[0].buffer)
  if (j.mix != null) {
    const o = new Uint8Array(n * 4),
      m = [0, 4, 8, 12].map((s) => (j.mix >> s) & 15)
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 4; c++) o[i * 4 + c] = m[c] > 11 ? (m[c] - 12) * 255 : px[m[c] >> 2][i * 4 + (m[c] & 3)]
    p = o
  }
  for (let W = w, H = h, k = 0; ; k++) {
    lv.push(p)
    if ((W === 1 && H === 1) || k === j.last) break
    p = halfJS(p, W, H, j.cover)
    W = Math.max(1, W >> 1)
    H = Math.max(1, H >> 1)
  }
  if (j.cover)
    for (let k = lv.length - 2; k >= 0; k--) {
      const p = lv[k],
        q = lv[k + 1],
        W = Math.max(1, w >> k),
        H = Math.max(1, h >> k),
        V = Math.max(1, W >> 1)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4,
            a = p[i + 3]
          if (a < 24) {
            const d = ((H > 1 ? y >> 1 : 0) * V + (W > 1 ? x >> 1 : 0)) * 4
            for (let c = 0; c < 3; c++) p[i + c] = (p[i + c] * a + q[d + c] * (24 - a)) / 24
          }
        }
    }
  return lv.map((a) => (a.byteLength === a.buffer.byteLength ? a : a.slice()))
}
// one job can make several textures from the same pictures: j.more = [{ use: [which pictures], w, h, fmt, ... }]
async function work(j) {
  const t = performance.now(),
    b = await Promise.all(j.src.map(open))
  if (!j.w) {
    j.w = Math.max(4, Math.min(j.max || 4096, b[0].width) & ~3)
    j.h = Math.max(4, Math.round((b[0].height * j.w) / b[0].width) & ~3)
  }
  const all = [j, ...(j.more || [])]
  if (!X && all.some((m) => m.fmt >= 0)) throw new Error('no encoder')
  const [lv, ...more] = await Promise.all(all.map((m) => make(m, m.use ? m.use.map((i) => b[i]) : b)))
  for (const q of b) q.close && q.close()
  return { lv, more, w: j.w, h: j.h, ms: performance.now() - t }
}
async function make(j, b) {
  const lv = await sizes(j, b)
  return j.skip ? lv.slice(j.skip) : lv
}
async function sizes(j, b) {
  const { w, h } = j,
    px = j.stack
      ? [stacked(b, w, h)]
      : j.grid
        ? [await pixels(b[0], w * j.grid[0], h * j.grid[1])]
        : await Promise.all(b.map((q, i) => pixels(q, w, h, j.crop && j.crop[i], j.flip))),
    n = w * h
  if (j.lift) for (let i = 0, q = px[1]; i < q.length; i += 4) q[i] = j.lift + (q[i] * (255 - j.lift)) / 255
  if (!X && j.grid) {
    const [gx, gy] = j.grid,
      all = []
    for (let r = 0; r < gy; r++)
      for (let c = 0; c < gx; c++) {
        const o = new Uint8Array(n * 4)
        for (let y = 0; y < h; y++)
          o.set(px[0].subarray(((r * h + y) * w * gx + c * w) * 4, ((r * h + y) * w * gx + c * w + w) * 4), y * w * 4)
        all.push(plain([o], w, h, j))
      }
    return all[0].map((_, k) => {
      const o = new Uint8Array(all[0][k].length * all.length)
      all.forEach((l, i) => o.set(l[k], i * l[k].length))
      return o
    })
  }
  if (!X) return plain(px, w, h, j)
  TOP = HEAP
  const q = px.map((p) => {
    const a = room(p.length)
    new Uint8Array(MEM.buffer, a, p.length).set(p)
    return a
  })
  if (!j.grid) {
    let p = q[0]
    if (j.mix != null) {
      p = room(n * 4)
      X.mix(p, q[0], q[1] || q[0], q[2] || q[0], n, j.mix)
    }
    return chain(p, w, h, j)
  }
  const [gx, gy] = j.grid,
    all = [],
    base = TOP
  for (let r = 0; r < gy; r++)
    for (let c = 0; c < gx; c++) {
      TOP = base
      const p = room(n * 4)
      X.cell(p, q[0], w * gx, c * w, r * h, w, h)
      all.push(chain(p, w, h, j))
    } // a sheet of pictures: every size holds all of them, one after the other
  return all[0].map((_, k) => {
    const o = new Uint8Array(all[0][k].length * all.length)
    all.forEach((l, i) => o.set(l[k], i * l[k].length))
    return o
  })
}
function chain(p, w, h, j) {
  // all sizes of the picture at p
  const at = [],
    lv = [],
    fmt = j.fmt
  for (let W = w, H = h, k = 0; ; k++) {
    at.push([p, W, H])
    if ((W === 1 && H === 1) || k === j.last) break
    const V = Math.max(1, W >> 1),
      U = Math.max(1, H >> 1),
      o = room(V * U * 4)
    if (j.cover) X.halfa(p, W, H, o, LIN)
    else X.half(p, W, H, o, j.light ? LIN : 0)
    p = o
    W = V
    H = U
  }
  if (j.cover) for (let k = at.length - 2; k >= 0; k--) X.bleed(at[k][0], at[k][1], at[k][2], at[k + 1][0])
  for (const [a, W, H] of at) {
    if (fmt < 0) {
      lv.push(new Uint8Array(MEM.buffer.slice(a, a + W * H * 4)))
      continue
    }
    const s = ((W + 3) >> 2) * ((H + 3) >> 2) * 16,
      o = room(s)
    X.enc(a, W, H, o, fmt, T)
    lv.push(new Uint8Array(MEM.buffer.slice(o, o + s)))
  }
  return lv
}
if (typeof document === 'undefined') {
  let ready = null
  onmessage = async (e) => {
    const j = e.data
    if (j.mod !== undefined) {
      ready = j.mod
        ? start(j.mod).catch(() => {
            X = null
          })
        : Promise.resolve()
      return
    }
    await ready
    try {
      const r = await work(j)
      postMessage(
        { id: j.id, ...r },
        [r.lv, ...r.more].flat().map((a) => a.buffer)
      )
    } catch (x) {
      postMessage({ id: j.id, err: String(x) })
    }
  }
}
