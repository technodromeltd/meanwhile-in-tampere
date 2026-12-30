// Draws the model of the loading screen (index.js) from data/intro.bin and data/intro.webp, which tools/build_intro.py makes
// from the houses, streets, trees and the aerial photo of the game. Plain WebGL 2: three.js would have to load first.
import '../steady.js'
import { fetchPacked } from '../packed.js'

const { sin, cos, tan, min, max, hypot, exp, PI } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a))
  return v * v * (3 - 2 * v)
}
// what is built when, as parts of the way
const STREETS = [0.04, 0.4],
  HOUSES = [0.16, 0.78],
  TREES = [0.5, 0.86],
  COLOUR = [0.7, 0.98]
// the camera of the start page (main.js) and where it looks
const END = [40 + sin(-0.75) * 330, 178, 60 + cos(-0.75) * 420],
  AIM = [-20, 96, -190],
  FOV = (62 * PI) / 180
const SUN = norm([-0.62, 0.62, 0.48])

function norm(v) {
  const l = hypot(...v)
  return v.map((q) => q / l)
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mul = (a, b) => {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}
const look = (e, t) => {
  const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]),
    x = norm(cross([0, 1, 0], z)),
    y = cross(z, x)
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]
}
const lens = (fov, asp, n, f) => {
  const t = 1 / tan(fov / 2)
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]
}
const box = (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]

// ---------------------------------------------------------------- shaders
const HEAD = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform mat4 uV, uS; uniform vec3 uEye, uSun; uniform float uHouses, uTrees, uStreets, uColour, uMist; uniform vec4 uBox;
const vec3 HAZE = vec3(.655, .79, .875);
`
// wave: 0 before the front of a wave that runs out from the market square has come, 1 when it has passed
const WAVE = `float wave(vec2 p, float t, float jit){ float d = length(p - vec2(-20., -60.)) / 1900. + jit * .1; return clamp((t * 1.22 - d) / .12, 0., 1.); }
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
`
const SHADE = `
uniform sampler2D tPhoto; uniform sampler2DShadow tShade; uniform float uLit;
out vec4 o;
vec3 photo(vec2 p){ vec3 c = texture(tPhoto, (p - uBox.xy) / uBox.zw).rgb; return c * c; }
float shade(vec3 w){ if (uLit < .5) return 1.; vec4 s = uS * vec4(w, 1.); vec3 q = s.xyz * .5 + .5; if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
  float a = 0.; for (int i = 0; i < 4; i++) a += texture(tShade, vec3(q.xy + (vec2(i & 1, i >> 1) - .5) * .0007, q.z - .0012)); return a * .25; }
vec3 light(vec3 c, vec3 n, vec3 w){ float d = max(dot(n, uSun), 0.) * shade(w); return c * (vec3(.40, .47, .56) * (.75 + .25 * n.y) + vec3(1.02, .93, .80) * d); }
void done(vec3 c, vec3 w){ float d = distance(w, uEye), e = length(w.xz - vec2(-20., -60.));
  float m = 1. - exp(-pow(d / 3300., 1.6)); m = max(m, smoothstep(uMist * .55, uMist, e));
  o = vec4(mix(sqrt(clamp(c, 0., 1.)), HAZE, m), 1.); }
`
const PROG = {
  house: [
    `in vec3 aP; in vec3 aH; in vec3 aC; out vec3 vW; out float vG, vUp; out float vR; flat out vec2 vC; flat out vec3 vA;
void main(){ vec2 c = aH.xy; float r = hash(aH.z), g = wave(c, uHouses, r); vG = g; vR = r; vC = c; vA = aC * aC;
  float k = 1. - pow(1. - g, 3.); vec3 p = aP; float base = aH.z; p.y = mix(base - 1., p.y, k); vUp = p.y - base; vW = p; gl_Position = uV * vec4(p, 1.); if (g <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    `in vec3 vW; in float vG, vUp, vR; flat in vec2 vC; flat in vec3 vA;
void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, uEye - vW) < 0.) n = -n;
  float roof = smoothstep(.08, .16, n.y);
  vec3 plaster = mix(vec3(.66, .19, .13), vec3(.86, .89, .91), smoothstep(.35, 1., vG));
  vec3 real = mix(vA * 1.1, photo(vW.xz) * 1.25, roof);
  float floors = step(.5, fract(vUp / 3.3)) * (1. - roof) * smoothstep(1400., 300., distance(vW, uEye)); real *= 1. - .16 * floors;
  float w = wave(vC, uColour, vR); vec3 c = mix(plaster, real, w);
  c *= mix(.72 + .28 * smoothstep(0., 9., vUp), 1., roof); done(light(c, n, vW), vW); }`
  ],
  ground: [
    `in vec3 aP; in vec3 aN; out vec3 vW, vN; void main(){ vW = aP; vN = aN; gl_Position = uV * vec4(aP, 1.); }`,
    `uniform sampler2D tWater; in vec3 vW, vN;
void main(){ vec2 u = (vW.xz - uBox.xy) / uBox.zw; bool off = any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)));
  float wet = off ? 1. : smoothstep(.35, .65, texture(tWater, u).r), w = wave(vW.xz, uColour, 0.);
  vec3 land = light(mix(vec3(.60, .66, .69), off ? vec3(.1) : photo(vW.xz) * 1.15, w), normalize(vN), vW);
  float glow = pow(clamp(1. - normalize(uEye - vW).y, 0., 1.), 5.);
  vec3 lake = mix(mix(vec3(.10, .27, .42), vec3(.028, .075, .12), w), vec3(.40, .58, .72), glow * .8);
  done(mix(land, lake * (.75 + .25 * shade(vW)), wet), vW); }`
  ],
  road: [
    `in vec3 aP; in vec2 aH; out vec3 vW; out float vL; flat out float vK; void main(){ vW = aP; vL = aH.x; vK = aH.y; gl_Position = uV * vec4(aP, 1.); gl_Position.z -= .00035 * gl_Position.w; }`,
    `in vec3 vW; in float vL; flat in float vK;
void main(){ float g = wave(vW.xz, uStreets, 0.); if (g * 1.05 < vL) discard; float w = wave(vW.xz, uColour, 0.); if (w > .98) discard;
  vec3 c = mix(vec3(.30, .39, .46), vec3(.70, .06, .05), vK); o = vec4(0.); done(light(c, vec3(0., 1., 0.), vW), vW); o = vec4(o.rgb, 1. - w); }`
  ],
  tree: [
    `in vec3 aP; in vec4 aT; out vec3 vW, vN; out float vR; flat out vec2 vC;
void main(){ vec2 c = aT.xz; float r = hash(aT.x + aT.z * 1.7), g = wave(c, uTrees, r), k = g * (1. + 1.2 * sin(g * 3.1416) * (1. - g));
  vN = normalize(aP * vec3(1., 1.4, 1.) - vec3(0., .5, 0.)); vR = r; vC = c; vec3 p = aP * aT.w * vec3(4.6, 11.5, 4.6) * (.8 + .4 * r) * k; vW = p + aT.xyz; gl_Position = uV * vec4(vW, 1.); if (g <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    `in vec3 vW, vN; in float vR; flat in vec2 vC;
void main(){ float w = wave(vC, uColour, vR); vec3 c = mix(vec3(.50, .64, .55), mix(vec3(.10, .17, .045), vec3(.17, .23, .06), vR), w); done(light(c, normalize(vN), vW), vW); }`
  ],
  sky: [
    `in vec3 aP; out vec2 vP; void main(){ vP = aP.xy; gl_Position = vec4(aP.xy, .99999, 1.); }`,
    `uniform vec3 uHor; in vec2 vP; void main(){ float h = max(vP.y * uHor.x + uHor.y, 0.); o = vec4(mix(HAZE, vec3(.16, .40, .62), 1. - exp(-h * 3.1)), 1.); }`
  ]
}
const NAMES = ['aP', 'aH', 'aN', 'aT', 'aC']

// ---------------------------------------------------------------- the model
async function load(base) {
  const [bin, photo] = await Promise.all([
    fetchPacked(base + 'intro.bin').then((r) => r.arrayBuffer()),
    fetch(base + 'intro.webp')
      .then((r) => r.blob())
      .then((b) => createImageBitmap(b))
  ])
  const n = new Uint32Array(bin, 0, 1)[0],
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))),
    type = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array },
    A = {}
  for (const [k, [t, at, len]] of Object.entries(head.arrays)) A[k] = new type[t](bin, 4 + n + at, len)
  for (const k of ['ground', 'x', 'z', 'y', 'roadX', 'roadZ'])
    for (let i = 1; i < A[k].length; i++) A[k][i] += A[k][i - 1]
  return { ...head, ...A, photo }
}
function build(M) {
  const { x0, z0, gx, gz, step } = M,
    G = Float32Array.from(M.ground, (v) => v / 20)
  const level = (x, z) => {
    const fx = clamp((x - x0) / step, 0, gx - 1.001),
      fz = clamp((z - z0) / step, 0, gz - 1.001),
      i = fx | 0,
      j = fz | 0,
      a = fx - i,
      b = fz - j,
      k = j * gx + i
    return (G[k] * (1 - a) + G[k + 1] * a) * (1 - b) + (G[k + gx] * (1 - a) + G[k + gx + 1] * a) * b
  }
  // ground, and water out to the horizon
  const gp = [],
    gn = [],
    gi = []
  for (let j = 0; j < gz; j++)
    for (let i = 0; i < gx; i++) {
      const k = j * gx + i,
        a = G[k + (i < gx - 1 ? 1 : 0)] - G[k - (i ? 1 : 0)],
        b = G[k + (j < gz - 1 ? gx : 0)] - G[k - (j ? gx : 0)]
      gp.push(x0 + i * step, G[k], z0 + j * step)
      gn.push(-a, 2 * step, -b)
      if (i < gx - 1 && j < gz - 1) gi.push(k, k + gx, k + 1, k + 1, k + gx, k + gx + 1)
    }
  const f = gp.length / 3
  for (const [x, z] of [
    [-3e4, -3e4],
    [3e4, -3e4],
    [3e4, 3e4],
    [-3e4, 3e4]
  ]) {
    gp.push(x, 74, z)
    gn.push(0, 1, 0)
  }
  gi.push(f, f + 2, f + 1, f, f + 3, f + 2)
  // houses: roof triangles and a wall under every edge of the outline; aH: middle of the house and its foot
  const hp = [],
    hh = [],
    hc = [],
    hi = [],
    when = []
  let v = 0,
    t = 0
  for (let h = 0; h < M.ring.length; h++) {
    const n = M.points[h],
      r = M.ring[h],
      y0 = M.base[h] / 10,
      o = hp.length / 3
    let cx = 0,
      cz = 0
    for (let i = 0; i < r; i++) {
      cx += M.x[v + i] / 10 / r
      cz += M.z[v + i] / 10 / r
    }
    for (let i = 0; i < n; i++) hp.push(M.x[v + i] / 10, M.y[v + i] / 10, M.z[v + i] / 10)
    for (let i = 0; i < r; i++) hp.push(M.x[v + i] / 10, y0, M.z[v + i] / 10)
    for (let i = 0; i < n + r; i++) {
      hh.push(cx, cz, y0)
      hc.push(...[0, 1, 2].map((c) => M.paint[h * 3 + c] / 255))
    }
    for (let i = 0; i < M.tris[h] * 3; i++) hi.push(o + M.index[t + i])
    for (let i = 0; i < r; i++) {
      const j = (i + 1) % r
      hi.push(o + i, o + n + i, o + j, o + j, o + n + i, o + n + j)
    }
    when.push(hypot(cx + 20, cz + 60) / 1900)
    v += n
    t += M.tris[h] * 3
  }
  // streets: a strip for every piece; aH: how far along the street, and whether it is a tram track
  const rp = [],
    rh = [],
    ri = []
  let q = 0,
    metres = 0
  for (let s = 0; s < M.roadPoints.length; s++) {
    const n = M.roadPoints[s],
      w = M.roadWidth[s] / 20,
      P = Array.from({ length: n }, (_, i) => [M.roadX[q + i] / 10, M.roadZ[q + i] / 10])
    q += n
    let all = 0
    for (let i = 1; i < n; i++) all += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])
    if (!M.roadKind[s]) metres += all
    let at = 0
    for (let i = 1; i < n; i++) {
      const [ax, az] = P[i - 1],
        [bx, bz] = P[i],
        l = hypot(bx - ax, bz - az)
      if (l < 0.1) continue
      const dx = (bx - ax) / l,
        dz = (bz - az) / l,
        m = max(1, Math.ceil(l / step))
      for (let k = 0; k <= m; k++) {
        const e = (k / m) * l + (k === 0 ? -w * 0.4 : k === m ? w * 0.4 : 0),
          x = ax + dx * e,
          z = az + dz * e,
          y = level(x, z) + (M.roadKind[s] ? 0.7 : 0.4),
          o = rp.length / 3
        rp.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w)
        const g = clamp((at + e) / all)
        rh.push(g, M.roadKind[s], g, M.roadKind[s])
        if (k < m) ri.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
      }
      at += l
    }
  }
  // trees: one round shape, drawn many times
  const tp = [0, 0.12, 0],
    ti = [],
    S = 7
  for (const [y, r] of [
    [0.38, 1],
    [0.75, 0.72]
  ])
    for (let i = 0; i < S; i++) tp.push(sin((i / S) * 2 * PI) * r, y, cos((i / S) * 2 * PI) * r)
  tp.push(0, 1, 0)
  for (let i = 0; i < S; i++) {
    const a = 1 + i,
      b = 1 + ((i + 1) % S)
    ti.push(0, b, a, a, b, a + S, a + S, b, b + S, a + S, b + S, 1 + 2 * S)
  }
  const n = M.treeX.length,
    tt = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const x = M.treeX[i] / 2,
      z = M.treeZ[i] / 2
    tt.set([x, level(x, z) + 1, z, (M.treeKind[i] & 63) / 20], i * 4)
  }
  const far = Array.from({ length: n }, (_, i) => hypot(tt[i * 4] + 20, tt[i * 4 + 2] + 60) / 1900)
  return {
    ground: { aP: [gp, 3], aN: [gn, 3], index: gi },
    house: { aP: [hp, 3], aH: [hh, 3], aC: [hc, 3], index: hi },
    road: { aP: [rp, 3], aH: [rh, 2], index: ri },
    tree: { aP: [tp, 3], index: ti, aT: [tt, 4], n },
    sky: { aP: [[-1, -1, 0, 3, -1, 0, -1, 3, 0], 3], index: [0, 1, 2] },
    when: when.sort((a, b) => a - b),
    far: far.sort((a, b) => a - b),
    km: metres / 1000
  }
}

// ---------------------------------------------------------------- drawing
let size = [1, 1],
  goal = 0,
  way = 0,
  over = 0,
  still = false
async function run(canvas, base) {
  const g = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
  if (!g) throw new Error('no WebGL')
  const M = await load(base),
    B = build(M)
  const shader = (type, src) => {
    const s = g.createShader(type)
    g.shaderSource(s, src)
    g.compileShader(s)
    return s
  }
  const make = (k) => {
    const [vs, fs] = PROG[k],
      p = g.createProgram()
    g.attachShader(p, shader(g.VERTEX_SHADER, HEAD + WAVE + vs))
    g.attachShader(p, shader(g.FRAGMENT_SHADER, HEAD + WAVE + SHADE + fs))
    NAMES.forEach((n, i) => g.bindAttribLocation(p, i, n))
    g.linkProgram(p)
    if (!g.getProgramParameter(p, g.LINK_STATUS))
      throw new Error(k + ' ' + g.getProgramInfoLog(p) + g.getAttachedShaders(p).map((s) => g.getShaderInfoLog(s)))
    const U = {}
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) {
      const { name } = g.getActiveUniform(p, i)
      U[name] = g.getUniformLocation(p, name)
    }
    const vao = g.createVertexArray()
    g.bindVertexArray(vao)
    for (const [n, a] of Object.entries(B[k])) {
      const i = NAMES.indexOf(n)
      if (i < 0) continue
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(a[0]), g.STATIC_DRAW)
      g.enableVertexAttribArray(i)
      g.vertexAttribPointer(i, a[1], g.FLOAT, false, 0, 0)
      if (n === 'aT') g.vertexAttribDivisor(i, 1)
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(B[k].index), g.STATIC_DRAW)
    return { p, U, vao, count: B[k].index.length, n: B[k].n }
  }
  const P = Object.fromEntries(Object.keys(PROG).map((k) => [k, make(k)]))
  const texture = (unit, set, filter = g.LINEAR) => {
    const t = g.createTexture()
    g.activeTexture(g.TEXTURE0 + unit)
    g.bindTexture(g.TEXTURE_2D, t)
    set()
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filter)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    return t
  }
  texture(
    0,
    () => {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, M.photo)
      g.generateMipmap(g.TEXTURE_2D)
    },
    g.LINEAR_MIPMAP_LINEAR
  )
  texture(
    1,
    () => {
      const w = new Uint8Array(M.wx * M.wz)
      for (let i = 0; i < w.length; i++) w[i] = (M.water[i >> 3] >> (7 - (i & 7))) & 1 ? 255 : 0
      g.pixelStorei(g.UNPACK_ALIGNMENT, 1)
      g.texImage2D(g.TEXTURE_2D, 0, g.R8, M.wx, M.wz, 0, g.RED, g.UNSIGNED_BYTE, w)
      g.generateMipmap(g.TEXTURE_2D)
    },
    g.LINEAR_MIPMAP_LINEAR
  )
  const SIZE = 2048,
    depth = texture(2, () => {
      g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, SIZE, SIZE)
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE)
    }),
    fb = g.createFramebuffer()
  g.bindFramebuffer(g.FRAMEBUFFER, fb)
  g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, depth, 0)
  g.enable(g.DEPTH_TEST)
  g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA)

  // the sun sees 800 m round a point in front of the camera
  const at = [-110, 100, -200],
    sun = mul(
      box(800, 800, 1, 3000),
      look(
        SUN.map((s, i) => at[i] + s * 1500),
        at
      )
    )
  let t0 = performance.now(),
    told = 0
  const draw = (k, view, eye, lit, uni = {}) => {
    const q = P[k],
      { U } = q,
      part = ([a, b]) => clamp((way - a) / (b - a))
    g.useProgram(q.p)
    g.uniformMatrix4fv(U.uV, false, view)
    U.uS && g.uniformMatrix4fv(U.uS, false, sun)
    U.uEye && g.uniform3fv(U.uEye, eye)
    U.uSun && g.uniform3fv(U.uSun, SUN)
    U.uBox && g.uniform4f(U.uBox, M.x0, M.z0, M.wx * 2, M.wz * 2)
    U.uHouses && g.uniform1f(U.uHouses, part(HOUSES))
    U.uTrees && g.uniform1f(U.uTrees, part(TREES))
    U.uStreets && g.uniform1f(U.uStreets, part(STREETS))
    U.uColour && g.uniform1f(U.uColour, part(COLOUR))
    U.uMist && g.uniform1f(U.uMist, 700 + 40000 * smooth(0, 0.6, way) ** 2 + 2600 * smooth(0, 0.2, way))
    U.uLit && g.uniform1f(U.uLit, lit)
    U.tPhoto && g.uniform1i(U.tPhoto, 0)
    U.tWater && g.uniform1i(U.tWater, 1)
    U.tShade && g.uniform1i(U.tShade, lit ? 2 : 3)
    for (const [n, v] of Object.entries(uni)) U[n] && g.uniform3fv(U[n], v)
    g.bindVertexArray(q.vao)
    if (q.n) g.drawElementsInstanced(g.TRIANGLES, q.count, g.UNSIGNED_INT, 0, q.n)
    else g.drawElements(g.TRIANGLES, q.count, g.UNSIGNED_INT, 0)
  }
  // a second, empty shadow picture: the one being drawn must not be read
  texture(3, () => {
    g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, 1, 1)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE)
  })
  const frame = () => {
    const now = performance.now(),
      dt = min(0.05, (now - t0) / 1000)
    t0 = now
    // follow the loader without jumps; while it says nothing go on a little by itself
    if (over) way += (1.0001 - way) * (1 - exp(-dt * 6))
    else way = min(way + dt * clamp((goal - way) * 1.6, 0.012, 0.3), goal + 0.14, 0.985)
    if (still) way = max(way, 0.7)
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size
    const s = still ? 1 : smooth(0, 1, way),
      a = -0.75 + 0.42 * (1 - s),
      far = 1 + 0.55 * (1 - s),
      eye = [
        END[0] + (sin(a) - sin(-0.75)) * 330 + (END[0] - AIM[0]) * (far - 1),
        END[1] + 190 * (1 - s) ** 1.5,
        END[2] + (cos(a) - cos(-0.75)) * 420 + (END[2] - AIM[2]) * (far - 1)
      ],
      asp = size[0] / size[1],
      view = mul(lens(FOV, asp, 4, 40000), look(eye, AIM)),
      down = (eye[1] - AIM[1]) / hypot(eye[0] - AIM[0], eye[1] - AIM[1], eye[2] - AIM[2])
    g.disable(g.BLEND)
    g.bindFramebuffer(g.FRAMEBUFFER, fb)
    g.viewport(0, 0, SIZE, SIZE)
    g.clear(g.DEPTH_BUFFER_BIT)
    g.enable(g.POLYGON_OFFSET_FILL)
    g.polygonOffset(1.5, 2)
    draw('house', sun, eye, 0)
    draw('tree', sun, eye, 0)
    g.disable(g.POLYGON_OFFSET_FILL)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    g.viewport(0, 0, ...size)
    g.clear(g.DEPTH_BUFFER_BIT)
    draw('house', view, eye, 1)
    draw('tree', view, eye, 1)
    draw('ground', view, eye, 1)
    g.enable(g.BLEND)
    draw('road', view, eye, 1)
    g.disable(g.BLEND)
    draw('sky', view, eye, 1, { uHor: [tan(FOV / 2), -down, 0] })
    if (!told) postMessage({ ready: 1 })
    if (now - told > 120) {
      told = now
      const w = ([a, b]) => clamp((way - a) / (b - a)) * 1.22 - 0.08,
        n = (L, t) => {
          let lo = 0,
            hi = L.length
          while (lo < hi) {
            const m = (lo + hi) >> 1
            L[m] < t ? (lo = m + 1) : (hi = m)
          }
          return lo
        }
      postMessage({
        built: [Math.round(B.km * clamp(w(STREETS))), n(B.when, w(HOUSES)), n(B.far, w(TREES))]
      })
    }
    requestAnimationFrame(frame)
  }
  frame()
}
onmessage = ({ data }) => {
  if (data.size) size = data.size
  if (data.progress) goal = max(goal, data.progress)
  if (data.end) over = 1
  if (data.canvas) {
    still = data.still
    run(data.canvas, data.base).catch((e) => {
      console.warn('no model of the city', e)
      postMessage({ fail: 1 })
    })
  }
}
