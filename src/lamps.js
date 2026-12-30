import * as THREE from 'three'
import { U, WASHL } from './shared.js'
import { QUAL } from './quality.js'
// Night light of the town. Every lamp that can be seen (street lamps, tram masts, globes, shelters), the shop windows and the
// floodlit houses are baked once into the lower half of the lamp map: rgb = square root of a quarter of the light, a = how high it reaches (24 m).
// The nearest lamps also go to the water and wet street shaders as points, which gives the long streaks under them.
const LED = [1, 0.88, 0.68],
  WHITE = [1, 0.95, 0.84],
  SOD = [1, 0.58, 0.22],
  NL = QUAL.low ? 8 : 18,
  NG = QUAL.low ? 6 : 16,
  NW = QUAL.low ? 5 : 9
// kind: height of the light, reach on the ground, strength, colour, steps forward from the pole
const KIND = {
  mast: [8.1, 0.9, 1, LED, 0],
  lamp_street: [8.2, 0.9, 0.82, LED, 1.4],
  lamp_park: [4.3, 1.3, 0.55, WHITE, 0],
  lamp_globe: [4.9, 1.5, 0.95, LED, 0],
  lamp_heritage: [3.9, 1.6, 0.42, LED, 0],
  shelter: [2.4, 1.2, 0.4, WHITE, 0],
  tshelter: [2.4, 1.2, 0.4, WHITE, 0]
}
// light that floodlit houses throw on the ground beside them: a point inside, colour, strength, height the light reaches
const FLOOD = [
  [133, -273, [1, 0.62, 0.16], 0.5, 1],
  [-1, 36, [1, 0.8, 0.46], 0.3, 1],
  [36, -210, [1, 0.2, 0.12], 0.25, 1],
  [-162, 54, [1, 0.8, 0.5], 0.5, 2],
  [0.4, -97.2, [1, 0.6, 0.2], 0.6, 1]
]
// Wall washers: rows of lamps at the foot of one house, grazing its walls from below, so stone and brick throw shadows upwards.
// [x, z, half length, half width, angle, height of the lamps, metres until the light has faded to a third, colour, strength, metres between the lamps (0: even)]
const WASH = [
  [0.8, -97.2, 5.2, 5.2, 0, 82, 30, [1, 0.6, 0.12], 3, 0], // chimney of Frenckell, amber from the foot
  [35.85, -210.1, 21.6, 17.6, -0.51, 84.2, 14, [1, 0.075, 0.045], 0.6, -17.4], // power station: red walls, blue foot
  [35.85, -210.1, 22.6, 18.6, -0.51, 81.2, 1.7, [0.16, 0.26, 1], 2.2, 5],
  [134.5, -273.6, 16.2, 19.2, 1.42, 93, 22, [1, 0.56, 0.1], 0.85, 6], // Hotel Tammer
  [-2.6, 31.1, 27, 30.4, 1.42, 88, 9, [1, 0.72, 0.36], 1.6, 5],
  [-89.5, -295.8, 34, 27, -0.16, 93, 5, [1, 0.8, 0.56], 1.7, 6.5], // Finlayson by the bridge
  [-65.3, -221.1, 27.4, 11.6, -2.14, 88, 5, [1, 0.66, 0.32], 1.7, 5.5], // Frenckell front on the river
  [-27.4, -174.2, 34.2, 7.2, 1.01, 85, 5, [1, 0.66, 0.32], 1.7, 5.5],
  [59.1, -260.1, 15.8, 18, 1.41, 93, 5, [1, 0.8, 0.56], 1.3, 6.5]
]
if (QUAL.low) WASH.push([-14.3, -275.2, 58.5, 8.4, -0.151, 88.5, 3.4, [1, 0.74, 0.44], 1.5, 0]) // the simple bridge of phones has no points between water and deck to carry its own floodlight
const V4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) })
Object.assign(U, {
  uWa: V4(NW),
  uWb: V4(NW),
  uWc: V4(NW),
  uGp: V4(NG),
  uGc: { value: Array.from({ length: NG }, () => new THREE.Vector3()) }
})
export { WASH }
export function setWash(p) {
  WASH.map((w) => [Math.hypot(w[0] - p.x, w[1] - p.z) - w[2], w])
    .sort((a, b) => a[0] - b[0])
    .slice(0, NW)
    .forEach(([, [x, z, a, b, r, y, H, c, s, d]], i) => {
      U.uWa.value[i].set(x, z, a, b)
      U.uWb.value[i].set(Math.cos(r), Math.sin(r), y, 1 / H)
      U.uWc.value[i].set(c[0] * s, c[1] * s, c[2] * s, d)
    })
}
// p: place, N: normal with relief, G: normal of the wall
WASHL.v = `uniform vec4 uWa[${NW}],uWb[${NW}],uWc[${NW}];
vec3 washL(vec3 p,vec3 N,vec3 G){ vec3 o=vec3(0.); if(uNight<.01||G.y>.6) return o; for(int i=0;i<${NW};i++){ vec4 a=uWa[i],b=uWb[i]; vec2 q=p.xz-a.xy; q=abs(vec2(q.x*b.x+q.y*b.y,q.y*b.x-q.x*b.y)); float h=p.y-b.z; if(q.x>a.z||q.y>a.w||h<0.) continue;
 vec4 c=uWc[i]; float k=h*b.w; vec3 g=normalize(vec3(G.x,min(G.y,0.),G.z)+1e-5),L=normalize(vec3(g.x,-(.7+min(h*.3,1.9)),g.z)); float r=clamp(dot(N,L)/max(dot(g,L),.2),0.,2.);
 if(c.w>0.) r*=mix(1.,.62+.62*cos(dot(p.xz,vec2(-g.z,g.x))*6.2832/c.w),.92*exp(-h*.13)); else if(c.w<0.){ float u=q.x+c.w; r*=.5+1.7*exp(-(u*u+(h-5.6)*(h-5.6))*.035); } o+=c.rgb*exp(-k*k*.45-k*.65)*r*smoothstep(0.,.8,h)*smoothstep(.6,.1,G.y); } return o*uNight; }\n`
WASHL.e = ' if(uNight>.01) totalEmissiveRadiance+=diffuseColor.rgb*washL(vW,gN,normalize(vWN));'
U.uLp = { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -1e4, 0, 0)) }
U.uLc = { value: Array.from({ length: NL }, () => new THREE.Vector3()) }
export const LAMPS = { list: [], grid: new Map(), glow: new Map(), ph: 0, last: new THREE.Vector3(1e9, 0, 0), near: 0 }
// the market square is lit from the roofs around it
const SQUARE = [
  [-64, 58],
  [-96, 44],
  [-118, 64],
  [-132, 36],
  [-88, 74]
]
const hit = (p, x, z) => {
  let c = false
  for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}
// the sums are made off the page (lamps() in world.worker.js); r: { d: the texture, list: [x, z, height, colour, strength], mean, m, n }
export const TOWN = { KIND, FLOOD, SQUARE, LED, WHITE, SOD }
export const floodlit = (coll) => coll.filter((p) => FLOOD.some(([x, z]) => hit(p, x, z)))
export function takeLamps(W, { list, mean, m, n, glow }) {
  const { x0, z0 } = W.meta
  LAMPS.list = list
  LAMPS.mean = (x, z) => {
    const i = Math.max(0, Math.min(m - 1, ((x - x0) / 32) | 0)),
      j = Math.max(0, Math.min(n - 1, ((z - z0) / 32) | 0))
    return mean[j * m + i]
  }
  LAMPS.grid.clear()
  for (const l of list) {
    const k = Math.floor(l[0] / 64) * 4096 + Math.floor(l[1] / 64)
    LAMPS.grid.has(k) ? LAMPS.grid.get(k).push(l) : LAMPS.grid.set(k, [l])
  }
  for (const l of glow || []) put(LAMPS.glow, l)
  for (const [x, z, a] of W.meta?.signals || [])
    put(LAMPS.glow, [x + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3, 0, Math.abs(Math.sin(a)) > Math.abs(Math.cos(a)), 5])
  if (QUAL.low)
    for (const [x, z, h, c, s] of [
      [32.2, -187.9, 9, [1, 0.03, 0.02], 34],
      [44.4, -194.7, 9, [1, 0.03, 0.02], 34],
      [56.6, -201.6, 9, [1, 0.03, 0.02], 34],
      [126, -255, 14, [1, 0.5, 0.08], 60]
    ])
      put(LAMPS.grid, [x, z, h, c, s]) // floodlit walls in the river: phones trace no reflections
  LAMPS.W = W
  LAMPS.last.set(1e9, 0, 0)
  for (let i = 0; i < 9; i++) put(LAMPS.grid, BRIDGE(i)) // the lit deck of Laukonsilta, golden in the water
}
const LK = [
    [-117.2, 478],
    [-114.7, 497.7],
    [-111.5, 514.6],
    [-107.7, 532.7],
    [-103.6, 550],
    [-98, 569.5],
    [-93.3, 585.3],
    [-90.1, 596.1],
    [-83.5, 614]
  ],
  BRIDGE = (i) => [...LK[i], 1, [1, 0.72, 0.34], 30]
const put = (g, l) => {
  const k = Math.floor(l[0] / 64) * 4096 + Math.floor(l[1] / 64)
  g.has(k) ? g.get(k).push(l) : g.set(k, [l])
}
// the lamps nearest to a point (a little ahead of the camera); the last one has faded out before another takes its place
export function pickLamps(p) {
  const { grid, W, last } = LAMPS
  if (W?.ground && U.uNight.value * U.uWet.value > 0.03) pickGlow(p)
  const lake = p.z > 250 && W?.ground && W.water(p.x, p.z) > 0 ? window.G?.camera : null,
    yw = lake ? lake.rotation.y : 0
  if (
    !W?.ground ||
    U.uNight.value < 0.01 ||
    (Math.hypot(p.x - last.x, p.z - last.z) < 1.5 && Math.abs(yw - (LAMPS.yw || 0)) < 0.1)
  )
    return
  LAMPS.yw = yw
  last.set(p.x, 0, p.z)
  setWash(p)
  const a = Math.floor(p.x / 64),
    b = Math.floor(p.z / 64),
    c = []
  if (lake) {
    const sx = -Math.sin(yw),
      cz = -Math.cos(yw),
      q = []
    for (let j = -8; j < 9; j++)
      for (let i = -8; i < 9; i++)
        for (const l of grid.get((a + i) * 4096 + b + j) || []) {
          const dx = l[0] - p.x,
            dz = l[1] - p.z,
            d = Math.hypot(dx, dz) || 1,
            o = (dx * sx + dz * cz) / d
          if (d < 500 && o > 0.55) q.push([d * (1.6 - 0.6 * o), l, Math.atan2(dx, dz), d])
        } // across the water: spread over the view, so that every part of the shore has its columns
    q.sort((x, y) => x[0] - y[0])
    for (const e of q) if (c.length < NL && !c.some((o) => Math.abs(o[2] - e[2]) < (QUAL.low ? 0.06 : 0.035))) c.push(e)
    for (let i = 0; i < NL; i++) {
      const v = U.uLp.value[i],
        e = c[i]
      if (!e) {
        v.set(0, -1e4, 0, 0)
        continue
      }
      const l = e[1]
      l[5] ??= W.ground(l[0], l[1]) + l[2]
      v.set(l[0], l[5], l[1], l[4] * Math.max(1, (e[3] / 110) ** 2))
      U.uLc.value[i].set(...l[3])
    }
    return
  }
  for (let j = -3; j < 4; j++)
    for (let i = -3; i < 4; i++)
      for (const l of grid.get((a + i) * 4096 + b + j) || []) {
        const d = Math.hypot(l[0] - p.x, l[1] - p.z)
        if (d < 200) c.push([d, l])
      }
  c.sort((x, y) => x[0] - y[0])
  const D = c.length > NL ? c[NL][0] : 200
  for (let i = 0; i < NL; i++) {
    const v = U.uLp.value[i]
    if (i >= c.length) {
      v.set(0, -1e4, 0, 0)
      continue
    }
    const [d, l] = c[i],
      t = Math.min(1, (1 - d / D) * 4)
    l[5] ??= W.ground(l[0], l[1]) + l[2]
    v.set(l[0], l[5], l[1], l[4] * t)
    U.uLc.value[i].set(...l[3])
  }
}
// What else shines on a wet street: shop windows and signs, signals, tail lights and head lights. Nearest first, those ahead of the eye before the others.
const RED = [1, 0.045, 0.02],
  GREEN = [0.05, 1, 0.42],
  HEAD = [1, 0.95, 0.84],
  cand = []
function pickGlow(p) {
  const G = window.G,
    cam = G?.camera,
    W = LAMPS.W,
    a = Math.floor(p.x / 64),
    b = Math.floor(p.z / 64)
  if (!cam) return
  const e = cam.matrixWorld.elements,
    fx = -e[8],
    fz = -e[10],
    cx = cam.position.x,
    cz = cam.position.z
  cand.length = 0
  const add = (x, y, z, c, s, R) => {
    const dx = x - cx,
      dz = z - cz,
      d = Math.hypot(dx, dz),
      o = dx * fx + dz * fz
    if (d < R && o > -4) cand.push([d + (o < d * 0.6 ? 25 : 0), x, y, z, c, s * Math.min(1, (R - d) / 20)])
  }
  for (let j = -2; j < 3; j++)
    for (let i = -2; i < 3; i++)
      for (const l of LAMPS.glow.get((a + i) * 4096 + b + j) || []) {
        l[5] ??= W.ground(l[0], l[1])
        if (l[3] === true || l[3] === false) {
          const red = l[3] === !!LAMPS.ph
          add(l[0], l[5] + (red ? 3.13 : 2.57), l[1], red ? RED : GREEN, 9, 130)
        } else add(l[0], l[5] + l[2], l[1], l[3], l[4], 70)
      }
  for (const c of G.traffic?.cars || []) {
    const dx = c.x - cx,
      dz = c.z - cz
    if (dx * dx + dz * dz > 14400) continue
    const s = Math.sin(c.a),
      k = Math.cos(c.a),
      t = dx * s + dz * k > 0
    add(c.x + s * (t ? -2.2 : 2.2), c.y + 0.75, c.z + k * (t ? -2.2 : 2.2), t ? RED : HEAD, t ? 3.2 : 9, 120)
  }
  cand.sort((x, y) => x[0] - y[0])
  for (let i = 0; i < NG; i++) {
    const q = cand[i],
      v = U.uGp.value[i]
    if (!q) {
      v.w = 0
      continue
    }
    v.set(q[1], q[2], q[3], q[5] * Math.min(1, cand.length > NG ? (1 - q[0] / cand[NG][0]) * 5 : 1))
    U.uGc.value[i].set(...q[4])
  }
}
// streaks: mirror image of the lamps on a rough level surface. V: camera to point, N: normal, a: roughness squared, m: brightest point
const lobe = (P, C, n) =>
  `for(int i=0;i<${n};i++){ vec4 q=${P}[i]; if(q.w<=0.) continue; vec3 l=q.xyz-p; float d2=dot(l,l); l*=inversesqrt(d2); float nl=dot(N,l); if(nl<=0.) continue; vec3 H=normalize(l-V); float nh=max(dot(N,H),0.),lh=max(dot(l,H),0.),k=nh*nh*(a2-1.)+1.; o+=${C}[i]*(q.w/d2*min(a2/(k*k),m)*(.02+.98*pow(1.-lh,5.))*.5*nl/(nl*(nv*(1.-a)+a)+nv*(nl*(1.-a)+a))); }`
export const lampFD = `uniform vec4 uLp[${NL}]; uniform vec3 uLc[${NL}]; uniform vec4 uGp[${NG}]; uniform vec3 uGc[${NG}];
vec3 lampS(vec3 p,vec3 V,vec3 N,float a,float m){ vec3 o=vec3(0.); float a2=a*a,nv=max(dot(N,-V),.02); ${lobe('uLp', 'uLc', NL)} return o/(1.+max(o.r,max(o.g,o.b))*.6)*uNight; }
vec3 glowS(vec3 p,vec3 V,vec3 N,float a,float m){ vec3 o=vec3(0.); float a2=a*a,nv=max(dot(N,-V),.02); ${lobe('uGp', 'uGc', NG)} return o*uNight; }`
// wet streets, on every device: the traced reflections of reflect.js cannot see lamps outside the picture. Wet ground is dark: it mirrors the lamps instead of scattering them
export const lampWet = `if(uWet*uNight>.03&&uSnow<.5){ float up_=uWet*smoothstep(.75,.95,vWN.y); outgoingLight-=totalEmissiveRadiance*.62*up_; if(gR<.62){ vec3 V_=normalize(vW-cameraPosition),N_=normalize(vec3(gN.x*.85,1.,gN.z*.85)); float r_=min(gR,.36),a_=mix(.028,.062,smoothstep(.1,.35,r_)); vec3 s_=lampS(vW,V_,N_,a_,260.)*.22+glowS(vW,V_,N_,a_*1.15,220.)*.5; outgoingLight+=s_/(1.+max(s_.r,max(s_.g,s_.b))*.75)*smoothstep(.62,.5,gR)*up_; } }`
