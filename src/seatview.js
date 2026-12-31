import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { U } from './shared.js'
import { QUAL } from './quality.js'
import { REAR, RU, rearLook } from './rearview.js'
import { passing } from './nightlight.js'
// The driver's place of everything that has no inside of its own: the wheelhouse of the ships, the helm of the cabin boat, the cabs of train, city bus and truck, the lookout of
// Näsinneula, and the oars of the rowing boats. Built when it is used for the first time, one mesh and one shader for all; light comes in through the windows, the sun lies on the desk.
// Every place is in the space of its vehicle: metres, -z ahead, +x right, y as the vehicle counts it.
const LOW = QUAL.low,
  { sin, cos, abs, min, max, PI, hypot, atan2 } = Math,
  V3 = (...a) => new THREE.Vector3(...a)
const VERT =
  'attribute vec3 aC; attribute float aM; uniform mat4 uInv; varying vec3 vP,vN,vC; varying vec2 vU; varying float vM; void main(){ mat4 m=uInv*modelMatrix; vP=(m*vec4(position,1.)).xyz; vN=mat3(m)*normal; vC=aC; vU=uv; vM=aM; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'
const FRAG = `varying vec3 vP,vN,vC; varying vec2 vU; varying float vM; uniform vec3 uAmb,uSunC,uSun,uB0,uB1,uEyeL,uLamp,uHz; uniform vec4 uWin,uGl; uniform sampler2D tW,tP; uniform float uK;
 ${REAR}
 float sunIn(vec3 p){ if(uSun.y<.02) return 0.; if(uWin.w>.5) return 1.; vec3 d=uSun+vec3(abs(uSun.x)<1e-3?1e-3:0.,0.,abs(uSun.z)<1e-3?1e-3:0.); p=clamp(p,uB0+.02,uB1-.02); vec3 t=max((uB0-p)/d,(uB1-p)/d); float m=min(t.x,min(t.y,t.z)); if(m==t.y) return 0.; vec3 q=p+d*m; if(m==t.z&&d.z>0.) return 0.;
  float u=(m==t.x?q.z-uB0.z:q.x)/uWin.z; return smoothstep(uWin.x-.02,uWin.x+.02,q.y)*smoothstep(uWin.y+.02,uWin.y-.02,q.y)*smoothstep(.02,.05,abs(fract(u+(m==t.x?0.:.5))-.5)*-1.+.5); }
 void main(){ vec3 V=normalize(uEyeL-vP),N=normalize(vN),c=vC; if(dot(N,V)<0.) N=-N; float M=floor(vM+.5);
  if(M==4.){ vec3 s=texture2D(tP,vU).rgb; gl_FragColor=vec4(s*uK+uAmb*(.008+.02*vU.y),1.); return; } if(M==2.){ gl_FragColor=vec4(c*uK,1.); return; }
  if(M==5.){ gl_FragColor=vec4(rearV(normalize(vec3(vC.r*(.05+vU.x*.42),(vU.y-.60)*.62*vC.g,1.)),uHz*1.2,vC.r)*.8,1.); return; }
  vec3 a=abs(N); vec2 q=a.y>max(a.x,a.z)?vP.xz:a.x>a.z?vP.zy:vP.xy; float g=texture2D(tW,q*3.7).a*.5+texture2D(tW,q*13.).a*.5, w=texture2D(tW,q*.9).b;
  if(M==1.){ vec2 k=a.y>max(a.x,a.z)?q:q.yx; float l=texture2D(tW,vec2(k.x*.6,k.y*7.)).a*.6+texture2D(tW,vec2(k.x*1.9,k.y*29.)).a*.4; c*=.62+.76*l; } else c*=(.95+.07*g)*(.92+.16*w);
  float hi=mix(.30,1.,smoothstep(uB0.y,uWin.x+.05,vP.y)), o=uWin.w>.5?.55+.45*N.y:(.26+.42*max(N.y,0.)+.34*max(-N.z,0.)+.20*a.x)*hi, s=sunIn(vP), nl=max(dot(N,uSun),0.); vec3 R=reflect(-V,N); float gl=M==3.?.55:M==1.?.16:.05, f=gl+(1.-gl)*.6*pow(1.-max(dot(N,V),0.),5.);
  vec3 L=c*(uAmb*o*1.5+uSunC*nl*s+uLamp*(.35+.65*max(N.y,0.))); vec3 sk=uAmb*(uWin.w>.5?.55+.45*R.y:smoothstep(-.25,.2,R.y)*smoothstep(.95,.35,R.y)*(.35+.65*max(-R.z,0.)))*hi; if(M==3.) L=L*.45+c*sk*1.2; else L+=sk*f*.38; L+=uSunC*s*pow(max(dot(R,uSun),0.),M==3.?90.:28.)*(M==3.?2.2*c:vec3(M==1.?.14:.05));
  if(uGl.w>0.){ vec3 l=uGl.xyz-vP; float p=dot(l,l)+.02; L+=(c+.006)*vec3(.62,.8,1.)*uGl.w*(.25+.75*max(dot(N,l)/sqrt(p),0.))/p; } // light of the instruments
  gl_FragColor=vec4(max(L,0.),1.); }`
// ---- parts. m: 0 painted or plastic, 1 wood, 2 light, 3 metal, 4 instrument picture, 5 mirror
class Kit {
  constructor() {
    this.l = []
  }
  add(g, c, m = 0, uv = null) {
    if (g.index) g = g.toNonIndexed()
    this.l.push([g, c, m, uv])
    return this
  }
  box(w, h, d, x, y, z, c, m = 0, o = {}) {
    const r = o.r ?? min(0.012, w / 3, h / 3, d / 3),
      g = r > 0.002 && !LOW ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d)
    if (o.rz) g.rotateZ(o.rz)
    if (o.rx) g.rotateX(o.rx)
    if (o.ry) g.rotateY(o.ry)
    return this.add(g.translate(x, y, z), c, m)
  }
  rod(a, b, r, c, m = 0, r2 = r, n = 10) {
    const A = V3(...a),
      d = V3(...b).sub(A),
      l = d.length()
    return this.add(
      new THREE.CylinderGeometry(r2, r, l, n)
        .translate(0, l / 2, 0)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.divideScalar(l)))
        .translate(...a),
      c,
      m
    )
  }
  ball(r, x, y, z, c, m = 0, s = [1, 1, 1]) {
    return this.add(new THREE.SphereGeometry(r, 14, 10).scale(...s).translate(x, y, z), c, m)
  }
  // a picture in a dark frame: r = place in the picture of the instruments [x, y, w, h]
  pane(r, w, h, x, y, z, rx = 0, ry = 0, rim = 0.012) {
    const put = (g) => g.rotateX(rx).rotateY(ry).translate(x, y, z),
      g = new THREE.PlaneGeometry(w, h).translate(0, 0, 0.004),
      q = g.attributes.uv
    for (let i = 0; i < 4; i++) q.setXY(i, (r[0] + q.getX(i) * r[2]) / 1024, 1 - (r[1] + (1 - q.getY(i)) * r[3]) / 512)
    this.add(put(new THREE.BoxGeometry(w + rim * 2, h + rim * 2, 0.024).translate(0, 0, -0.0095)), [0.018, 0.018, 0.02])
    return this.add(put(g), [1, 1, 1], 4, 1)
  }
  // glass of a mirror, side -1 left, 1 right: seen from the seat, its outer edge shows what is farther out
  mirror(side, w, h, x, y, z, ry, rx = 0, zoom = 1) {
    const g = new THREE.PlaneGeometry(w, h)
    if (side < 0) {
      const q = g.attributes.uv
      for (let i = 0; i < 4; i++) q.setX(i, 1 - q.getX(i))
    }
    const put = (g) => g.rotateX(rx).rotateY(ry).translate(x, y, z)
    this.add(
      put(new RoundedBoxGeometry(w + 0.035, h + 0.035, 0.07, 2, 0.025).translate(0, 0, -0.038)),
      [0.02, 0.02, 0.022]
    )
    return this.add(put(g.translate(0, 0, 0.002)), [side, zoom, 0], 5, 1)
  }
  // a wall from a to b (x, z) between two heights
  wall(a, b, y0, y1, t, c, m = 0, r = 0.008) {
    const l = hypot(b[0] - a[0], b[1] - a[1])
    return this.box(l, y1 - y0, t, (a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2, c, m, {
      ry: -atan2(b[1] - a[1], b[0] - a[0]),
      r
    })
  }
  slab(P, y0, y1, c, m = 0) {
    const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))
    return this.add(
      new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-PI / 2).translate(0, y0, 0),
      c,
      m
    )
  }
  done() {
    let n = 0
    for (const [g] of this.l) n += g.attributes.position.count
    const P = new Float32Array(n * 3),
      N = new Float32Array(n * 3),
      C = new Float32Array(n * 3),
      T = new Float32Array(n * 2),
      M = new Float32Array(n)
    let o = 0
    for (const [g, c, m] of this.l) {
      const k = g.attributes.position.count
      P.set(g.attributes.position.array, o * 3)
      N.set(g.attributes.normal.array, o * 3)
      if (g.attributes.uv) T.set(g.attributes.uv.array, o * 2)
      for (let i = 0; i < k; i++) {
        C.set(c, (o + i) * 3)
        M[o + i] = m
      }
      o += k
      g.dispose()
    }
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.BufferAttribute(P, 3))
    q.setAttribute('normal', new THREE.BufferAttribute(N, 3))
    q.setAttribute('uv', new THREE.BufferAttribute(T, 2))
    q.setAttribute('aC', new THREE.BufferAttribute(C, 3))
    q.setAttribute('aM', new THREE.BufferAttribute(M, 1))
    return q
  }
}
const DIAL = [0, 0, 512, 256],
  AUX = [512, 0, 512, 256],
  MAP = [0, 256, 512, 256],
  RAD = [512, 256, 256, 256],
  TXT = [768, 256, 256, 256]
const BLACK = [0.02, 0.02, 0.022],
  GREY = [0.17, 0.175, 0.18],
  LIGHT = [0.42, 0.43, 0.43],
  CREAM = [0.62, 0.6, 0.54],
  WHITE = [0.74, 0.74, 0.72],
  TEAK = [0.27, 0.125, 0.052],
  BRASS = [0.72, 0.5, 0.18],
  STEEL = [0.55, 0.56, 0.58],
  CLOTH = [0.05, 0.07, 0.14]
// a steering wheel round its own axis (z towards the driver); R radius, spokes, thickness of the rim
const wheel = (R, n, t, c, m, hub = BLACK, grips = 0) => {
  const k = new Kit()
  k.add(new THREE.TorusGeometry(R, t, 10, 40), c, m)
  for (let i = 0; i < n; i++) {
    const a = PI / 2 + (i * 2 * PI) / n + (n === 3 ? PI : 0),
      l = grips ? R * 1.3 : R
    k.rod(
      [cos(a) * R * 0.18, sin(a) * R * 0.18, -0.01],
      [cos(a) * (grips ? l - 0.075 : l), sin(a) * (grips ? l - 0.075 : l), 0],
      grips ? 0.011 : 0.014,
      c,
      m
    )
    if (grips) k.rod([cos(a) * (l - 0.08), sin(a) * (l - 0.08), 0], [cos(a) * l, sin(a) * l, 0], 0.012, c, m, 0.016)
  }
  k.add(new THREE.CylinderGeometry(R * 0.24, R * 0.26, 0.05, 24).rotateX(PI / 2), hub, hub === BRASS ? 3 : 0)
  return k.done()
}
const lever = (k, x, y, z, c, h = 0.16) => {
  k.box(0.05, 0.02, 0.12, x, y, z, BLACK)
  k.rod([x, y, z], [x, y + h, z - 0.05], 0.008, STEEL, 3)
  k.ball(0.022, x, y + h + 0.012, z - 0.054, c, 0)
}
// ---- wheelhouse of a passenger ship: rounded front with seven panes, teak below, desk across the front. w width; floor at y = 0, front at z = -1.42, back at 1.2
function wheelhouse(w) {
  const k = new Kit(),
    h = w / 2,
    F = -1.42,
    B = 1.2,
    y0 = 0.98,
    y1 = 1.95,
    P = [
      [-h, B],
      [-h, 0.35],
      [-h, F + 0.72],
      [-h * 0.62, F + 0.14],
      [-h * 0.2, F],
      [h * 0.2, F],
      [h * 0.62, F + 0.14],
      [h, F + 0.72],
      [h, 0.35],
      [h, B]
    ]
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i],
      b = P[i + 1]
    k.wall(a, b, 0, y0 - 0.05, 0.05, TEAK, 1)
    k.wall(a, b, y0 - 0.055, y0 - 0.005, 0.11, TEAK, 1)
    k.wall(a, b, y1, y1 + 0.17, 0.05, CREAM)
    k.wall(a, b, y1 - 0.012, y1 + 0.03, 0.075, TEAK, 1)
    if (i) k.box(0.062, y1 - y0, 0.075, a[0], (y0 + y1) / 2, a[1], CREAM, 0, { ry: atan2(a[0], 1) * 0.5 })
  }
  k.slab([...P], -0.03, 0, [0.12, 0.085, 0.055], 1)
  k.slab(P, y1 + 0.16, y1 + 0.2, WHITE)
  for (const z of [-0.75, -0.05, 0.65]) k.box(w - 0.06, 0.05, 0.06, 0, y1 + 0.145, z, CREAM)
  // the desk: teak front, a sloping black panel, instruments standing on it
  const D = [
    [-h + 0.05, F + 0.74],
    [-h * 0.62, F + 0.2],
    [h * 0.62, F + 0.2],
    [h - 0.05, F + 0.74],
    [h - 0.05, F + 0.86],
    [-h + 0.05, F + 0.86]
  ]
  k.slab(D, 0.9, 0.935, TEAK, 1)
  k.slab(
    D.map(([x, z]) => [x * 0.96, min(z, F + 0.78)]),
    0.02,
    0.9,
    [0.2, 0.095, 0.04],
    1
  )
  k.box(w - 0.12, 0.05, 0.03, 0, 0.925, F + 0.87, TEAK, 1)
  k.box(w * 0.56, 0.02, 0.36, 0, 0.955, F + 0.64, GREY, 0, { rx: 0.16 })
  k.pane(DIAL, 0.3, 0.15, 0.0, 1.05, F + 0.42, -0.75)
  k.pane(MAP, 0.36, 0.2, -0.5, 1.12, F + 0.46, -0.3, 0.32)
  k.pane(RAD, 0.22, 0.22, 0.47, 1.12, F + 0.44, -0.3, -0.32)
  for (let i = 0; i < 8; i++) {
    k.box(0.022, 0.016, 0.03, -0.24 + i * 0.03, 0.975, F + 0.73, i === 2 ? [0.6, 0.05, 0.03] : BLACK)
    if (i < 4) k.ball(0.007, 0.06 + i * 0.03, 0.973, F + 0.73, [0.1 + 0.5 * (i & 1), 0.7, 0.12], 2)
  }
  lever(k, 0.31, 0.955, F + 0.72, [0.02, 0.02, 0.02])
  lever(k, 0.39, 0.955, F + 0.72, [0.6, 0.03, 0.02]) // engine
  k.add(new THREE.CylinderGeometry(0.075, 0.09, 0.09, 24).translate(0, 1.02, F + 0.25), BRASS, 3).ball(
    0.072,
    0,
    1.065,
    F + 0.25,
    BLACK,
    3,
    [1, 0.45, 1]
  ) // compass
  k.box(0.2, 0.06, 0.17, -h * 0.45, y1 + 0.085, F + 0.62, BLACK)
  k.pane(TXT, 0.09, 0.035, -h * 0.45, y1 + 0.085, F + 0.71, 0, 0, 0.003)
  k.box(0.045, 0.1, 0.03, -h * 0.45 + 0.14, y1 + 0.04, F + 0.66, BLACK)
  for (let i = 0; i < 9; i++)
    k.rod(
      [-h * 0.45 + 0.14 + 0.012 * (i & 1), y1 - 0.005 - i * 0.012, F + 0.66],
      [-h * 0.45 + 0.14 + 0.012 * (1 - (i & 1)), y1 - 0.017 - i * 0.012, F + 0.66],
      0.004,
      BLACK
    ) // radio, microphone on its cord
  for (const s of [-1, 1])
    k.rod([s * h * 0.42 - 0.22, y1 - 0.05, F + 0.03], [s * h * 0.42 + 0.06, y0 + 0.16, F + 0.01], 0.008, BLACK).rod(
      [s * h * 0.42 - 0.12, y0 + 0.02, F + 0.005],
      [s * h * 0.42 + 0.16, y0 + 0.36, F + 0.005],
      0.011,
      BLACK
    ) // wipers
  // back wall: a door with a window, a bench, a chart table, a life jacket on its hook, a clock
  k.wall([-h, B], [-0.36, B], 0, 1.0, 0.05, TEAK, 1)
    .wall([0.36, B], [h, B], 0, 1.0, 0.05, TEAK, 1)
    .wall([-h, B], [h, B], 1.86, 2.12, 0.05, CREAM)
  for (const x of [-h, -0.39, 0.39, h]) k.box(0.08, 2.1, 0.07, x, 1.05, B, CREAM)
  k.box(0.7, 0.98, 0.04, 0, 0.5, B, TEAK, 1)
    .box(0.08, 0.88, 0.04, -0.31, 1.42, B, TEAK, 1)
    .box(0.08, 0.88, 0.04, 0.31, 1.42, B, TEAK, 1)
    .ball(0.025, 0.27, 1.0, B - 0.05, BRASS, 3)
  k.box(0.46, 0.09, 0.95, -h + 0.3, 0.47, 0.62, CLOTH, 0, { r: 0.035 })
    .box(0.44, 0.42, 0.93, -h + 0.29, 0.21, 0.62, TEAK, 1)
    .box(0.5, 0.03, 0.8, h - 0.3, 0.92, 0.7, TEAK, 1)
    .box(0.46, 0.88, 0.76, h - 0.28, 0.46, 0.7, [0.2, 0.095, 0.04], 1)
    .box(0.36, 0.004, 0.5, h - 0.3, 0.94, 0.7, [0.66, 0.68, 0.6])
  k.box(0.24, 0.42, 0.1, -0.62, 1.32, B - 0.07, [0.72, 0.13, 0.02], 0, { r: 0.04 }).box(
    0.25,
    0.035,
    0.105,
    -0.62,
    1.35,
    B - 0.07,
    [0.6, 0.6, 0.55]
  )
  k.add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 28).rotateX(PI / 2).translate(0, 2.0, B - 0.05), BRASS, 3).add(
    new THREE.CircleGeometry(0.078, 28).rotateY(PI).translate(0, 2.0, B - 0.068),
    [0.75, 0.74, 0.68]
  )
  k.add(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 20).translate(0, y1 + 0.13, 0.1), [0.8, 0.75, 0.6], 0)
  return {
    g: k.done(),
    wheel: [wheel(0.23, 8, 0.015, TEAK, 1, BRASS, 1), [0, 1.09, F + 0.98], -0.22, 2.2],
    box: [-h, 0, F, h, y1 + 0.16, B],
    win: [y0, y1, 0.9, 0],
    eye: [0, 1.62, 0.02],
    pitch: -0.13
  }
}
// ---- cabin boat: the model has its own helm, seats and roof; it lacks the frame of the windscreen, the floor and lit instruments. y from the keel
function motor() {
  const k = new Kit(),
    fr = [0.09, 0.095, 0.1]
  k.pane(MAP, 0.215, 0.15, -0.555, 1.113, -0.183, 0, 0, 0.006).pane(
    DIAL,
    0.17,
    0.085,
    -0.29,
    1.075,
    -0.2,
    -0.35,
    0,
    0.008
  )
  for (const s of [-1, 1])
    k.rod([s * 0.9, 0.98, -1.16], [s * 0.83, 1.66, -0.5], 0.034, fr)
      .rod([s * 0.83, 1.66, -0.5], [s * 0.95, 1.68, 1.2], 0.03, fr)
      .rod([s * 1.0, 0.98, 0.2], [s * 0.88, 1.68, 0.3], 0.028, fr)
      .rod([s * 0.42 - 0.2, 1.02, -1.18], [s * 0.42 + 0.05, 1.44, -0.76], 0.007, BLACK)
  k.rod([0, 1.0, -1.2], [0, 1.67, -0.52], 0.02, fr).box(1.7, 0.05, 0.06, 0, 1.665, -0.5, fr)
  return {
    g: k.done(),
    box: [-1.05, 0.5, -0.9, 1.05, 1.75, 1.9],
    win: [0.95, 1.7, 1.2, 0],
    eye: [0, 1.38, 1.0],
    pitch: -0.1
  }
}
// its floor: without it the lake showed inside the boat. Seen from outside too
const planks = () => {
  const k = new Kit(),
    W1 = [0.2, 0.115, 0.055]
  k.box(1.9, 0.03, 4.3, 0, 0.57, 1.75, W1, 1).box(1.6, 0.03, 0.9, 0, 0.57, -0.84, W1, 1)
  for (let i = 0; i < 17; i++) k.box(0.008, 0.004, 4.3, -0.88 + i * 0.11, 0.587, 1.75, BLACK, 0, { r: 0 })
  return k.done()
}
// ---- cab of the engine: height over the rail, z from the middle of the engine
function train() {
  const k = new Kit(),
    T = [0.3, 0.32, 0.33],
    W0 = [0.5, 0.52, 0.5],
    z0 = -8.35,
    z1 = -7.86,
    y0 = 2.5,
    y1 = 3.72,
    R = -5.35
  k.box(2.8, 0.04, 3.3, 0, 1.2, -6.9, [0.09, 0.09, 0.095])
    .box(2.7, 0.04, 3, 0, 3.92, -6.6, WHITE)
    .box(2.75, 0.24, 0.1, 0, y1 + 0.1, z1 + 0.02, T)
  const L = hypot(y1 - y0, z1 - z0) + 0.06,
    tl = atan2(z1 - z0, y1 - y0),
    ym = (y0 + y1) / 2,
    zm = (z0 + z1) / 2
  for (const [x, w] of [
    [-1.33, 0.2],
    [0, 0.13],
    [1.33, 0.2]
  ])
    k.box(w, L, 0.09, x * 0.98, ym, zm, T, 0, { rx: tl })
  for (const x of [-1.2, -0.07, 0.07, 1.2]) k.box(0.022, L, 0.05, x, ym, zm + 0.05, BLACK, 0, { rx: tl })
  k.box(2.6, 0.05, 0.08, 0, y0 - 0.01, z0 + 0.05, BLACK)
  for (const x of [-0.95, 0.3])
    k.rod([x, y0 - 0.02, z0 - 0.06], [x + 0.5, y0 + 0.62, z0 + 0.2], 0.008, BLACK).rod(
      [x + 0.32, y0 + 0.1, z0 - 0.03],
      [x + 0.62, y0 + 0.98, z0 + 0.32],
      0.009,
      BLACK
    ) // wipers
  k.box(2.62, 0.05, 1.0, 0, 2.2, -7.78, [0.1, 0.105, 0.11], 0, { rx: 0.1, r: 0.02 })
    .box(2.6, 0.95, 0.75, 0, 1.68, -7.85, LIGHT)
    .box(2.62, 0.2, 0.2, 0, 2.36, -8.12, [0.07, 0.072, 0.076], 0, { r: 0.03 }) // desk
  const ex = 0.44
  k.box(1.18, 0.2, 0.26, ex, 2.36, -7.98, [0.055, 0.057, 0.06], 0, { r: 0.03, rx: -0.25 })
  k.pane(DIAL, 0.34, 0.17, ex, 2.4, -7.83, -0.42)
  k.pane(MAP, 0.27, 0.16, ex - 0.36, 2.4, -7.81, -0.42, 0.16)
  k.pane(AUX, 0.27, 0.16, ex + 0.36, 2.4, -7.81, -0.42, -0.16)
  lever(k, ex - 0.42, 2.27, -7.45, [0.05, 0.05, 0.05], 0.14)
  lever(k, ex + 0.43, 2.27, -7.45, [0.62, 0.04, 0.02], 0.14)
  for (let i = 0; i < 12; i++)
    k.box(
      0.028,
      0.018,
      0.028,
      ex - 0.22 + (i % 6) * 0.045,
      2.262 + 0.004 * (i > 5),
      -7.42 - (i > 5 ? 0.06 : 0),
      i === 4 ? [0.6, 0.05, 0.03] : i === 9 ? [0.55, 0.4, 0.03] : i & 1 ? LIGHT : [0.05, 0.2, 0.08]
    )
  k.box(0.3, 0.012, 0.21, ex + 0.02, 2.262, -7.62, [0.7, 0.7, 0.66], 0, { rx: 0.1 }) // sheet with the timetable
  k.box(0.07, 0.05, 0.22, -0.72, 2.3, -7.6, BLACK).box(0.09, 0.03, 0.24, -0.72, 2.26, -7.6, GREY)
  for (const s of [-1, 1]) {
    k.box(0.05, 1.15, 3.1, s * 1.43, 1.78, -6.85, W0)
      .box(0.05, 0.55, 3, s * 1.36, 3.68, -6.75, W0)
      .box(0.06, 1.2, 0.5, s * 1.42, 2.95, -7.72, T)
      .box(0.06, 1.2, 0.92, s * 1.42, 2.95, -5.8, W0)
      .box(0.07, 0.05, 1.2, s * 1.41, 2.36, -6.85, BLACK)
      .box(0.07, 0.05, 1.2, s * 1.4, 3.42, -6.85, BLACK)
      .box(0.075, 1.05, 0.05, s * 1.405, 2.9, -7.46, BLACK)
      .box(0.075, 1.05, 0.05, s * 1.405, 2.9, -6.27, BLACK)
    k.box(0.62, 0.34, 0.02, s * 0.66, y1 - 0.12, z1 - 0.0, [0.06, 0.065, 0.06], 0, { rx: tl })
  }
  // wall behind the driver with the door to the engine room, a second seat, a fire extinguisher
  k.box(2.85, 2.75, 0.06, 0, 2.55, R, W0)
    .box(0.72, 1.95, 0.05, -0.5, 2.2, R - 0.04, [0.36, 0.38, 0.37])
    .box(0.05, 0.12, 0.06, -0.22, 2.15, R - 0.09, STEEL, 3)
    .box(0.3, 0.4, 0.03, -0.5, 2.75, R - 0.07, BLACK)
    .box(0.5, 0.5, 0.05, 0.6, 2.95, R - 0.05, [0.4, 0.42, 0.41])
  k.rod([1.12, 1.5, R - 0.14], [1.12, 1.95, R - 0.14], 0.075, [0.55, 0.03, 0.02])
    .box(0.48, 0.1, 0.46, -0.72, 1.72, -6.4, CLOTH, 0, { r: 0.04 })
    .box(0.46, 0.62, 0.09, -0.72, 2.08, -6.15, CLOTH, 0, { r: 0.04 })
    .box(0.09, 0.45, 0.09, -0.72, 1.45, -6.4, BLACK)
  for (let i = 0; i < 3; i++) k.box(0.3, 0.1, 0.02, 0.6, 2.8 + i * 0.13, R - 0.085, [0.6, 0.6, 0.56])
  return { g: k.done(), box: [-1.4, 1.2, z0, 1.4, 3.9, R], win: [y0, y1, 1.33, 0], eye: [ex, 3.0, -6.92], pitch: -0.15 }
}
// ---- city bus: the driver's place and the room behind it. y from the road, front of the bus at z = -7
function bus() {
  const k = new Kit(),
    z0 = -6.8,
    D = [0.115, 0.12, 0.128],
    PL = [0.34, 0.35, 0.36],
    x0 = 1.2,
    WB = [0.44, 0.45, 0.46],
    YEL = [0.62, 0.42, 0.02]
  k.box(2.42, 0.04, 13.4, 0, 0.34, -0.2, [0.13, 0.135, 0.14]).box(2.36, 0.05, 13.3, 0, 2.62, -0.1, WHITE)
  for (const x of [-0.62, 0.62])
    for (let z = -3.6; z < 6.4; z += 2) k.box(0.13, 0.02, 1.5, x, 2.59, z, [0.5, 0.49, 0.45], LOW ? 0 : 0)
  for (const s of [-1, 1])
    k.box(0.13, 1.75, 0.13, s * x0, 1.8, z0 + 0.16, D, 0, { r: 0.04 }).box(
      0.03,
      1.7,
      0.05,
      s * (x0 - 0.075),
      1.8,
      z0 + 0.12,
      BLACK
    )
  k.box(2.5, 0.22, 0.24, 0, 2.55, z0 + 0.1, D, 0, { r: 0.04 }).box(
    0.9,
    0.14,
    0.03,
    -0.62,
    2.4,
    z0 + 0.17,
    [0.05, 0.05, 0.052],
    0,
    { rx: 0.2 }
  ) // posts, box of the line number, sun blind
  k.box(2.44, 0.6, 0.12, 0, 0.72, z0 + 0.02, D).box(2.42, 0.05, 0.62, 0, 1.03, z0 + 0.3, D, 0, { rx: 0.06, r: 0.02 }) // under the windscreen
  for (const x of [-0.75, 0.55])
    k.rod([x, 1.02, z0 - 0.05], [x + 0.5, 1.45, z0 - 0.02], 0.012, BLACK).rod(
      [x + 0.25, 1.1, z0 - 0.05],
      [x + 0.78, 1.86, z0 - 0.02],
      0.013,
      BLACK
    )
  k.box(1.12, 0.17, 0.4, -0.62, 1.05, z0 + 0.66, D, 0, { rx: 0.32, r: 0.04 })
    .box(0.66, 0.2, 0.14, -0.62, 1.17, z0 + 0.52, [0.05, 0.052, 0.055], 0, { rx: -0.3, r: 0.035 })
    .pane(DIAL, 0.36, 0.17, -0.62, 1.185, z0 + 0.6, -0.42)
    .box(1.1, 0.6, 0.3, -0.62, 0.68, z0 + 0.5, PL)
  for (const [x, ry] of [
    [-1.03, 0.5],
    [-0.21, -0.5]
  ]) {
    k.box(0.24, 0.13, 0.3, x, 1.08, z0 + 0.82, D, 0, { rx: 0.3, ry, r: 0.03 })
    for (let i = 0; i < 6; i++)
      k.box(
        0.034,
        0.02,
        0.034,
        x - 0.055 + (i % 3) * 0.055,
        1.143 + (i > 2 ? 0.018 : 0),
        z0 + 0.85 - (i > 2 ? 0.06 : 0),
        i === 1 ? [0.6, 0.05, 0.03] : i === 5 ? [0.05, 0.42, 0.1] : LIGHT,
        0,
        { rx: 0.3 }
      )
  }
  k.rod([-0.62, 0.55, z0 + 0.95], [-0.62, 1.03, z0 + 0.86], 0.045, BLACK) // steering column
  // ticket reader, cash tray, half door of the driver's place, glass above it
  k.rod([0.02, 0.36, z0 + 0.95], [0.02, 1.2, z0 + 0.95], 0.022, YEL)
    .box(0.2, 0.27, 0.07, 0.03, 1.3, z0 + 0.96, [0.05, 0.12, 0.3], 0, { ry: -0.5, rx: -0.2 })
    .pane(TXT, 0.13, 0.13, 0.012, 1.325, z0 + 1.0, -0.2, -0.5, 0.004)
  k.box(0.05, 0.86, 1.05, 0.0, 0.79, z0 + 1.62, PL)
    .box(0.07, 0.04, 1.08, 0, 1.23, z0 + 1.62, YEL)
    .box(0.22, 0.03, 0.3, 0.02, 1.26, z0 + 1.3, D)
  k.box(1.2, 1.3, 0.05, -0.62, 1.0, -4.62, PL)
    .box(1.2, 0.04, 0.06, -0.62, 1.66, -4.62, YEL)
    .rod([-0.02, 0.36, -4.62], [-0.02, 2.6, -4.62], 0.018, YEL)
    .box(0.03, 0.95, 0.03, -1.19, 2.1, -4.62, D)
  // sides: panel, windows with posts, band over them; the front door on the right, a second one in the middle
  for (const s of [-1, 1]) {
    k.box(0.05, 0.82, s < 0 ? 13.2 : 0.2, s * 1.22, 0.77, s < 0 ? -0.1 : -6.6, WB)
    if (s > 0)
      for (const [a, b] of [
        [-5.4, -1.05],
        [0.35, 6.5]
      ])
        k.box(0.05, 0.82, b - a, 1.22, 0.77, (a + b) / 2, WB)
    k.box(0.07, 0.05, 13.2, s * 1.2, 1.19, -0.1, D).box(0.07, 0.34, 13.2, s * 1.2, 2.44, -0.1, WB)
    for (const z of s < 0
      ? [-6.2, -4.75, -3.2, -1.6, 0, 1.6, 3.2, 4.8, 6.4]
      : [-6.55, -5.42, -3.9, -2.5, -1.05, 0.35, 1.9, 3.4, 4.9, 6.4])
      k.box(0.075, 1.12, 0.1, s * 1.2, 1.75, z, D)
    k.rod([s * 0.42, 2.2, -4.2], [s * 0.42, 2.2, 6.2], 0.016, YEL)
  }
  for (const z of [-5.98, -0.35]) {
    for (const d of [-0.52, 0, 0.52]) k.box(0.05, 1.95, 0.06, 1.23, 1.35, z + d, BLACK)
    k.rod([1.14, 0.8, z - 0.12], [1.14, 1.7, z - 0.12], 0.016, YEL).rod(
      [1.14, 0.8, z + 0.12],
      [1.14, 1.7, z + 0.12],
      0.016,
      YEL
    )
  }
  k.box(2.42, 1.0, 0.06, 0, 0.86, 6.5, WB).box(2.42, 0.3, 0.06, 0, 2.46, 6.5, WB).box(2.4, 0.5, 1.0, 0, 0.6, 5.9, WB)
  // seats in pairs, blue cloth
  const SE = [
    [-0.76, 3.6],
    [-0.76, 4.4],
    [-0.76, 5.2],
    [0.76, 3.6],
    [0.76, 4.4],
    [0.76, 5.2],
    ...[7.3, 8.1, 8.9, 9.7, 10.5, 11.3].flatMap((d) => [-0.76, 0.76].map((x) => [x, d]))
  ]
  for (const [x, d] of SE)
    if (!(x > 0 && d > 5.7 && d < 7.6))
      for (const o of [-0.22, 0.22])
        k.box(0.41, 0.09, 0.42, x + o, 0.83, d - 7 - 0.03, [0.03, 0.075, 0.2], 0, { r: 0.035 })
          .box(0.41, 0.66, 0.075, x + o, 1.16, d - 7 + 0.22, [0.03, 0.075, 0.2], 0, { rx: 0.12, r: 0.03 })
          .box(0.38, 0.03, 0.03, x + o, 1.5, d - 7 + 0.27, YEL)
  for (const [x, z] of [
    [-0.38, -3.9],
    [0.38, -3.2],
    [-0.38, -1.4],
    [0.38, 0.6],
    [-0.38, 0.9],
    [0.38, 2.4]
  ])
    k.rod([x, 0.36, z], [x, 2.6, z], 0.017, YEL)
  for (const s of [-1, 1]) {
    k.rod([s * 1.2, 2.45, z0], [s * 1.42, 2.36, z0 - 0.42], 0.02, BLACK)
    k.mirror(s, 0.24, 0.42, s * 1.42, 2.1, z0 - 0.4, s < 0 ? 0.22 : -0.62, 0.06)
  }
  return {
    g: k.done(),
    wheel: [wheel(0.235, 3, 0.017, [0.035, 0.035, 0.037], 0, [0.05, 0.05, 0.052]), [-0.62, 1.07, z0 + 0.93], -0.95, 9],
    box: [-1.2, 0.36, z0, 1.2, 2.6, 6.5],
    win: [1.2, 2.3, 1.6, 0],
    eye: [-0.62, 1.74, -5.18],
    pitch: -0.15
  }
}
// ---- light truck with a box: an upright cab with a closed wall behind the seats, big mirrors. y from the road, front at -3.3
function truck() {
  const k = new Kit(),
    z0 = -3.0,
    D = [0.052, 0.054, 0.058],
    P = [0.19, 0.195, 0.2],
    x0 = 1.0,
    zt = -2.62,
    y0 = 1.5,
    y1 = 2.42,
    Y = 0.95,
    R = -1.18
  const L = hypot(y1 - y0, zt - z0) + 0.12,
    tl = atan2(zt - z0, y1 - y0)
  for (const s of [-1, 1])
    k.box(0.11, L, 0.12, s * (x0 - 0.02), (y0 + y1) / 2, (z0 + zt) / 2, P, 0, { rx: tl, r: 0.03 })
  k.box(2.1, 0.12, 0.3, 0, y1 + 0.05, zt + 0.12, P, 0, { r: 0.04 })
    .box(2.1, 0.05, 1.6, 0, 2.52, -1.85, [0.4, 0.4, 0.39])
    .box(2.1, 0.05, 2, 0, Y - 0.03, -2.1, [0.035, 0.035, 0.037])
  for (const x of [-0.52, 0.52]) k.box(0.72, 0.15, 0.02, x, y1 - 0.02, zt + 0.02, [0.1, 0.1, 0.105], 0, { rx: 0.5 })
  k.box(2.0, 0.08, 0.62, 0, 1.44, z0 + 0.28, D, 0, { rx: 0.05, r: 0.03 })
    .box(2.0, 0.42, 0.36, 0, 1.24, z0 + 0.42, D, 0, { r: 0.05 })
    .box(0.7, 0.18, 0.2, -0.5, 1.52, z0 + 0.5, D, 0, { rx: -0.25, r: 0.05 })
    .pane(DIAL, 0.36, 0.165, -0.5, 1.525, z0 + 0.612, -0.32) // dashboard
  k.box(0.52, 0.4, 0.2, 0.1, 1.3, z0 + 0.58, D, 0, { ry: -0.35, r: 0.04 }).pane(
    MAP,
    0.24,
    0.135,
    0.09,
    1.42,
    z0 + 0.71,
    -0.12,
    -0.35
  )
  for (const y of [1.27, 1.2])
    for (let i = 0; i < 5; i++)
      k.box(0.036, 0.03, 0.02, 0.005 + i * 0.045, y, z0 + 0.66 + i * 0.016, i === 2 ? [0.5, 0.05, 0.03] : GREY, 0, {
        ry: -0.35
      })
  for (const x of [-0.9, 0.52, 0.9]) {
    k.box(0.17, 0.09, 0.02, x, 1.36, z0 + 0.605, BLACK)
    for (let i = 0; i < 3; i++) k.box(0.16, 0.008, 0.02, x, 1.335 + i * 0.025, z0 + 0.61, GREY)
  }
  k.box(0.5, 0.16, 0.02, 0.68, 1.19, z0 + 0.605, [0.075, 0.077, 0.08]).box(
    0.3,
    0.01,
    0.2,
    0.62,
    1.49,
    z0 + 0.34,
    [0.68, 0.68, 0.64],
    0,
    { ry: 0.3 }
  )
  k.rod([0.04, Y, z0 + 0.95], [0.0, 1.32, z0 + 0.86], 0.012, BLACK).ball(0.032, 0, 1.33, z0 + 0.86, BLACK) // gear lever
  for (const s of [-1, 1]) {
    k.box(0.07, 0.6, 1.3, s * (x0 + 0.02), 1.18, z0 + 1.1, P)
      .box(0.12, 0.05, 1.25, s * (x0 - 0.02), 1.5, z0 + 1.08, D, 0, { r: 0.02 })
      .box(0.1, 0.09, 0.55, s * (x0 - 0.05), 1.3, z0 + 1.2, D, 0, { r: 0.03 })
      .box(0.07, 0.95, 0.42, s * x0, 1.98, -1.38, P)
      .box(0.07, 0.13, 1.5, s * (x0 - 0.02), 2.44, -1.9, P)
    k.box(0.16, 0.03, 0.03, s * (x0 + 0.1), 2.22, z0 + 0.34, BLACK).box(
      0.16,
      0.03,
      0.03,
      s * (x0 + 0.1),
      1.62,
      z0 + 0.3,
      BLACK
    )
    k.mirror(s, 0.21, 0.4, s * (x0 + 0.21), 1.98, z0 + 0.3, s < 0 ? 0.3 : -0.68, 0.03)
    k.mirror(s, 0.21, 0.15, s * (x0 + 0.21), 1.66, z0 + 0.31, s < 0 ? 0.3 : -0.68, 0.03, 2.2)
  }
  k.box(2.05, 1.75, 0.06, 0, 1.75, R, [0.24, 0.245, 0.25])
    .box(1.9, 0.06, 0.03, 0, 1.62, R - 0.04, P)
    .box(0.3, 0.3, 0.03, -0.62, 2.16, R - 0.045, BLACK, 0, { r: 0.03 })
    .box(0.25, 0.25, 0.034, -0.62, 2.16, R - 0.045, [0.3, 0.36, 0.4])
  for (let i = 0; i < 9; i++) k.box(0.03, 1.5, 0.02, -0.92 + i * 0.23, 1.72, R - 0.035, [0.2, 0.205, 0.21])
  k.box(0.24, 0.42, 0.1, -0.16, 2.0, R - 0.08, [0.75, 0.32, 0.01], 0, { r: 0.04 }).box(
    0.25,
    0.04,
    0.105,
    -0.16,
    1.95,
    R - 0.085,
    [0.62, 0.62, 0.58]
  ) // wall, a safety vest on its hook
  for (const x of [-0.5, 0.32, 0.74])
    k.box(0.42, 0.14, 0.5, x, 1.2, -1.62, [0.06, 0.063, 0.07], 0, { r: 0.045 })
      .box(0.42, 0.66, 0.13, x, 1.55, -1.33, [0.06, 0.063, 0.07], 0, { rx: 0.1, r: 0.045 })
      .box(0.24, 0.16, 0.08, x, 1.95, -1.27, [0.055, 0.058, 0.064], 0, { r: 0.04 })
  return {
    g: k.done(),
    wheel: [wheel(0.215, 3, 0.017, [0.03, 0.03, 0.032], 0, [0.045, 0.045, 0.048]), [-0.5, 1.53, z0 + 0.88], -0.55, 8],
    box: [-x0, Y, z0, x0, 2.5, R],
    win: [1.52, 2.4, 1.4, 0],
    eye: [-0.5, 2.05, -1.66],
    pitch: -0.2
  }
}
// ---- Näsinneula: the ring behind the windows; r = where the eye is, y = 0 the floor
function tower(r) {
  const k = new Kit(),
    n = 56,
    D = [0.055, 0.058, 0.062],
    a = (i, q) => [cos((i / n) * 2 * PI) * q, sin((i / n) * 2 * PI) * q],
    O = r + 1.02
  for (let i = 0; i < n; i++) {
    const A = a(i, O),
      B = a(i + 1, O),
      C = a(i, O - 0.2),
      E = a(i + 1, O - 0.2)
    k.wall(A, B, 0, 0.62, 0.05, [0.3, 0.3, 0.29])
    k.wall(C, E, 0.6, 0.66, 0.34, [0.24, 0.12, 0.055], 1)
    k.wall(A, B, 2.5, 2.78, 0.07, [0.34, 0.34, 0.33])
    const F = a(i, r - 0.15),
      G = a(i + 1, r - 0.15)
    k.rod(
      [...[a(i, O - 0.36)[0], 1.02, a(i, O - 0.36)[1]]],
      [a(i + 1, O - 0.36)[0], 1.02, a(i + 1, O - 0.36)[1]],
      0.021,
      STEEL,
      3,
      0.021,
      8
    )
    if (!(i & 1)) {
      k.rod([A[0], 0.62, A[1]], [A[0], 2.55, A[1]], 0.036, D)
      k.rod(
        [a(i, O - 0.36)[0], 0.6, a(i, O - 0.36)[1]],
        [a(i, O - 0.36)[0], 1.02, a(i, O - 0.36)[1]],
        0.012,
        STEEL,
        3,
        0.012,
        6
      )
    }
    void F
    void G
    const fl = (y, q0, q1, c) => {
      const g = new THREE.BufferGeometry(),
        p = a(i, q0),
        s = a(i + 1, q0),
        t = a(i, q1),
        u = a(i + 1, q1)
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [p[0], y, p[1], t[0], y, t[1], u[0], y, u[1], p[0], y, p[1], u[0], y, u[1], s[0], y, s[1]],
          3
        )
      )
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3))
      k.add(g, c)
    }
    fl(0, r - 0.6, O, [0.12, 0.1, 0.085])
    fl(2.62, r - 0.6, O, [0.4, 0.4, 0.38])
  }
  return { g: k.done(), box: [-O, 0, -O, O, 2.6, O], win: [0.6, 2.5, 1.9, 1], eye: [0, 0, 0], pitch: 0 }
}
// an oar: handle at the origin, blade along +x
const oar = () => {
  const k = new Kit(),
    W1 = [0.34, 0.19, 0.085]
  k.rod([-0.08, 0, 0], [0.1, 0, 0], 0.019, [0.24, 0.13, 0.06], 1)
    .rod([0.1, 0, 0], [1.75, 0, 0], 0.024, W1, 1, 0.018)
    .add(new THREE.SphereGeometry(1, 16, 8).scale(0.36, 0.011, 0.075).translate(2.05, 0, 0), W1, 1)
    .rod([0.6, 0, 0], [0.68, 0, 0], 0.028, [0.06, 0.04, 0.03])
  return k.done()
}
// ---- geometry of a model without a part of it: without the wheelhouse (a box in the space of the model), or without everything that hangs together and reaches far to the side (oars)
const CUT = new WeakMap()
function without(g, key, test) {
  let m = CUT.get(g)
  if (!m) CUT.set(g, (m = {}))
  if (m[key]) return m[key]
  const P = g.attributes.position,
    n = P.count,
    I = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i),
    keep = test(P, I),
    q = new THREE.BufferGeometry()
  for (const a in g.attributes) q.setAttribute(a, g.attributes[a])
  const J = []
  for (let i = 0; i < I.length; i += 3) if (keep(I[i], I[i + 1], I[i + 2])) J.push(I[i], I[i + 1], I[i + 2])
  q.setIndex(J)
  q.boundingSphere = g.boundingSphere
  return (m[key] = q)
}
const noBox =
  ([x, y0, y1, z0, z1]) =>
  (P) => {
    const o = (i) => abs(P.getX(i)) < x && P.getY(i) > y0 && P.getY(i) < y1 && P.getZ(i) > z0 && P.getZ(i) < z1
    return (a, b, c) => !(o(a) && o(b) && o(c))
  }
const noOars = (lim) => (P, I) => {
  const n = P.count,
    w = new Map(),
    up = new Int32Array(n),
    root = (k) => {
      while (up[k] !== k) k = up[k] = up[up[k]]
      return k
    }
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P.getX(i) * 900)},${Math.round(P.getY(i) * 900)},${Math.round(P.getZ(i) * 900)}`
    let j = w.get(k)
    if (j === undefined) w.set(k, (j = i))
    up[i] = j
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = root(I[i])
    up[root(I[i + 1])] = a
    up[root(I[i + 2])] = a
  }
  const far = new Set()
  for (let i = 0; i < n; i++) if (abs(P.getX(i)) > lim) far.add(root(i))
  const big = new Map()
  for (let i = 0; i < n; i++) big.set(root(i), (big.get(root(i)) || 0) + 1)
  return (a) => !far.has(root(a)) || big.get(root(a)) > n * 0.4
}
// wheelhouse of each ship: width, front, floor (from the numbers in places.js)
const SHIP = {
  ship_a: [2.83, 5.97, 6.08],
  ship_b: [2.33, 5.4, 3.78],
  ship_c: [2.99, 6.4, 4.08],
  ship_d: [2.75, 5.52, 6.03]
}
const MAKE = { motor, train, bus, truck },
  GLOW = {
    bus: [-0.62, 1.27, -6.05, 0.03],
    truck: [-0.5, 1.6, -2.28, 0.02],
    train: [0.44, 2.5, -7.7, 0.025],
    motor: [-0.45, 1.2, -0.05, 0.02],
    tower: [0, 0, 0, 0],
    ship: [0, 1.15, -0.85, 0.02]
  } // where the instruments shine and how strongly
export class SeatView {
  constructor(o) {
    Object.assign(this, o)
    this.k = {}
    this.m = new THREE.Matrix4()
    this.kind = null
    this.sw = 0
    this.t = 0
    this.way = 0
    this.sun = 1
    this.g = new THREE.Group()
    this.g.name = 'seat'
    this.g.matrixAutoUpdate = false
    this.g.visible = false
    this.scene.add(this.g)
    this.e = V3()
  }
  // which place the player sits in now, null: none of these
  get at() {
    const S = this.S
    if (!S.play) return null
    if (S.mode === 'lift') return S.lift?.n === 'Näsinneula' ? 'tower' : null
    if (S.cam) return null
    const b = S.mount
    if (b) return b.kind === 'ship' ? b.ref?.k || 'ship_b' : b.kind === 'motor' && !b.seat ? 'motor' : null
    if (this.trains.driver && !S.roof) return 'train'
    if (S.mode !== 'drive') return null
    const t = this.crowd.cars.me?.kt
    return t?.bus ? 'bus' : t?.name === 'truck' ? 'truck' : null
  }
  make(n) {
    if (this.k[n]) return this.k[n]
    if (!this.mat) this.shade()
    const h = SHIP[n],
      q = h ? wheelhouse(h[0]) : n === 'tower' ? tower(this.S.lift.r) : MAKE[n]()
    if (h) {
      const y = h[2],
        z = -(h[1] - 1.42)
      q.off = [0, y, z]
      q.cut = [h[0] / 2 + 0.4, y - 0.03, y + 2.24, h[1] - 3.2, h[1] + 0.45]
    }
    const g = (q.root = new THREE.Group()),
      add = (geo) => {
        const m = new THREE.Mesh(geo, this.mat)
        m.frustumCulled = false
        m.castShadow = m.receiveShadow = false
        g.add(m)
        return m
      }
    add(q.g)
    if (q.wheel) {
      q.w = add(q.wheel[0])
      q.w.position.set(...q.wheel[1])
      q.w.rotation.order = 'XYZ'
    }
    if (q.off) g.position.set(...q.off)
    g.visible = false
    this.g.add(g)
    return (this.k[n] = q)
  }
  shade() {
    const cv = document.createElement('canvas')
    cv.width = 1024
    cv.height = 512
    this.cv = cv.getContext('2d')
    this.tx = new THREE.CanvasTexture(cv)
    this.tx.colorSpace = THREE.SRGBColorSpace
    this.tx.generateMipmaps = false
    this.tx.minFilter = THREE.LinearFilter
    const v = (x = 0) => ({ value: V3(x, x, x) })
    this.u = {
      uAmb: v(1),
      uSunC: v(),
      uSun: { value: V3(0, 1, 0) },
      uB0: v(),
      uB1: v(1),
      uEyeL: v(),
      uLamp: v(),
      uHz: v(1),
      uWin: { value: new THREE.Vector4(1, 2, 1, 0) },
      uK: { value: 1 },
      uGl: { value: new THREE.Vector4() },
      tW: U.tW,
      tP: { value: this.tx },
      uInv: { value: new THREE.Matrix4() },
      ...RU
    }
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide
    })
    this.mat.forceSinglePass = true
  }
  // place of the vehicle, into this.m
  pose(n) {
    const S = this.S,
      b = S.mount,
      g = this.g
    g.rotation.order = 'YXZ'
    if (n === 'tower') {
      g.position.set(S.lift.x, S.lb + S.lift.h, S.lift.z)
      g.rotation.set(0, 0, 0)
    } else if (b) {
      g.position.set(b.x, b.y + b.bob, b.z)
      g.rotation.set(b.pitch, b.a, b.roll)
    } else if (n === 'train') {
      g.position.copy(S.p)
      g.rotation.set(Math.atan(this.trains.grade || 0), this.trains.a, 0)
    } else {
      const c = S.car
      g.position.set(c.x, c.y, c.z)
      g.rotation.set(c.p, c.a, c.r)
    }
    g.updateMatrix()
    this.m.copy(g.matrix)
  }
  // the camera; true when it sits in one of these places
  eye(cp) {
    const n = this.at
    this.S.room = n
    if (!n || n === 'tower') return false
    const q = this.make(n)
    this.pose(n)
    const [x, y, z] = q.eye,
      o = q.off || [0, 0, 0]
    cp.set(x + o[0], y + o[1], z + o[2]).applyMatrix4(this.m)
    return true
  }
  get pitch() {
    return this.k[this.at ?? 0]?.pitch ?? null
  }
  // the vehicle's own model gives way to the inside
  strip(n) {
    const S = this.S,
      b = S.mount,
      q = this.k[n],
      root = n && SHIP[n] ? (b.cruise ? b.vessel.g : this.ride().model?.root) : null
    if (this.sr !== root) {
      if (this.sr) for (const m of this.sr.children) if (m.userData.whole) m.geometry = m.userData.whole
      this.sr = root
      if (root)
        for (const m of root.children)
          if (m.isMesh && m.geometry.attributes.aE) {
            m.userData.whole ||= m.geometry
            m.geometry = without(m.userData.whole, 'house', noBox(q.cut))
          }
    }
    const row = b?.kind === 'row' ? this.ride().model?.root : null
    if (row && !row.userData.oars) {
      row.userData.oars = true
      for (const m of row.children)
        if (m.geometry.index) {
          const s = m.instanceMatrix.array[0]
          m.geometry = without(m.geometry, 'oars', noOars((b.W / 2 + 0.16) / Math.abs(s)))
        }
    }
  }
  floor() {
    const b = this.S.mount,
      on = b?.kind === 'motor' && !b.seat
    if (!on) {
      if (this.fl) this.fl.visible = false
      return false
    }
    if (!this.fl) {
      if (!this.mat) this.shade()
      this.fl = new THREE.Mesh(planks(), this.mat)
      this.fl.name = 'floor of the boat'
      this.fl.frustumCulled = false
      this.fl.rotation.order = 'YXZ'
      this.scene.add(this.fl)
    }
    const f = this.fl
    f.visible = true
    f.position.set(b.x, b.y + b.bob, b.z)
    f.rotation.set(b.pitch, b.a, b.roll)
    f.updateMatrix()
    return true
  }
  oars() {
    // both oars, in the hands of the rower and in the water; from the seat one looks ahead, so there he pushes them
    const b = this.S.mount,
      on = b?.kind === 'row'
    if (!on) {
      if (this.oa) this.oa.visible = false
      return false
    }
    if (!this.oa) {
      if (!this.mat) this.shade()
      this.oa = new THREE.Group()
      this.oa.name = 'oars'
      const g = oar()
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(g, this.mat)
        m.frustumCulled = false
        this.oa.add(m)
      }
      this.scene.add(this.oa)
    }
    const o = this.oa,
      p = min(1, abs(b.power) * 1.2),
      f = b.phase * 2 * PI,
      back = b.power < 0 ? -1 : 1,
      lean = (b.lean = cos(f) * 0.17 * p * back),
      d = this.S.cam ? 1 : -1
    o.visible = true
    o.position.set(b.x, b.y + b.bob, b.z)
    o.rotation.order = 'YXZ'
    o.rotation.set(b.pitch, b.a, b.roll)
    const hz = 0.57 + lean * 0.86 * d,
      hy = 1.07,
      dip = p > 0.05 ? (sin(f) > 0 ? -0.03 : 0.15 * -sin(f) * 1.2) : 0.1
    o.children.forEach((m, i) => {
      const s = i ? 1 : -1,
        H = V3(s * 0.17, hy - dip * 0.35, hz * d),
        L = V3(s * (b.W / 2 - 0.02), 0.72 + dip * 0.12, 0.3 * d),
        q = L.sub(H).normalize()
      m.position.copy(H)
      m.quaternion.setFromUnitVectors(V3(1, 0, 0), q)
      if (p > 0.05) m.rotateX((PI / 2) * (sin(f) > 0 ? 1 : 0.2))
    })
    return true
  }
  light() {
    const u = this.u,
      U_ = U,
      r = this.renderer,
      ex = r.toneMappingExposure || 1,
      n = U_.uNight.value,
      sky = this.sky,
      sun = sky.sun,
      H = U_.uHzC.value,
      E = sky.ph?.Eh || [H.r * 3, H.g * 3, H.b * 3],
      pw = sun?.intensity || 0,
      c = sun?.color || H,
      f = (h, e, p) => min(2.4 / ex, 1.25 * h + 0.7 * (e * 0.3183 * 0.5 + p * 0.03)) + (0.012 * n) / ex,
      d = sky.u?.uSD?.value || sky.dir
    u.uAmb.value.set(f(H.r, E[0], c.r * pw) * 1.03, f(H.g, E[1], c.g * pw), f(H.b, E[2], c.b * pw) * 0.94)
    {
      const a = u.uAmb.value,
        y = (a.x + a.y + a.z) / 3
      a.lerp(this.e.set(y * 1.02, y, y * 0.95), 0.72)
    }
    /* what comes in from the street and the ground is not blue */ u.uHz.value.set(H.r, H.g, H.b)
    u.uLamp.value
      .set(0.055, 0.046, 0.034)
      .multiplyScalar((n / ex) * (this.kind === 'bus' ? 3.4 : 1.5)) /* the lamps of the saloon */
    {
      const q = GLOW[this.kind] || GLOW.ship
      u.uGl.value.set(q[0], q[1], q[2], n > 0.05 ? (q[3] * n) / ex : 0)
    }
    u.uK.value = (0.95 - 0.35 * n) / ex
    u.uSun.value.set(d.x, d.y, d.z).applyMatrix3(new THREE.Matrix3().setFromMatrix4(this.inv)).normalize()
    if (pw < 0.01) u.uSun.value.y = -1
    u.uSunC.value.set(c.r, c.g, c.b).multiplyScalar(pw * 0.3183 * 0.82 * this.sun)
    if (n > 0.5 && (this.kind === 'bus' || this.kind === 'truck'))
      passing(this.m, 1.6, n, ex, u.uSun.value, u.uSunC.value)
    if ((this.st = (this.st || 0) - 1) < 0) {
      this.st = 12
      const e = this.camera.position
      let ok = 1
      for (let q = 4; q < 130 && ok; q += 3 + q * 0.06)
        if (this.W.inside(e.x + d.x * q, e.z + d.z * q, e.y + d.y * q)) ok = 0
      this.want = ok
    }
    this.sun += ((this.want ?? 1) - this.sun) * 0.12 // a house between here and the sun
  }
  update(dt) {
    const n = this.at,
      S = this.S
    S.room = n
    const row = this.oars() ? this.oa : this.floor() ? this.fl : null
    if (S.mount || this.sr) this.strip(n)
    if (n !== this.kind) {
      this.kind = n
      for (const k in this.k) this.k[k].root.visible = false
      if (n) this.make(n).root.visible = true
      this.g.visible = !!n
      document.body.classList.toggle('dash', !!n && n !== 'tower')
    }
    const car = this.crowd.cars.cockpit?.use
    if (car !== this.car) {
      this.car = car
      document.body.classList.toggle('dash', !!car || (!!n && n !== 'tower'))
    }
    const v = this.speed()
    this.way += v * dt
    if (car || n === 'bus' || n === 'truck') {
      const c = S.car
      rearLook(this.W, c.x, c.y, c.z, c.a, this.way, U.uNight.value, n ? 1.9 : 1.2, S.snow ? 1 : 0)
    }
    if (S.mount?.fit?.peg && !S.cam) {
      const b = S.mount
      rearLook(this.W, b.x, b.y, b.z, b.a, this.way, U.uNight.value, 1.26, S.snow ? 1 : 0)
    }
    if (!n && !row) return
    const u = this.u,
      q = n ? this.k[n] : null
    if (q) {
      this.pose(n)
      if (q.off) q.root.updateMatrix()
    } else {
      row.updateMatrix()
      this.m.copy(row.matrix)
    }
    this.inv ||= new THREE.Matrix4()
    this.inv.copy(this.m)
    if (q?.off) this.inv.multiply(new THREE.Matrix4().makeTranslation(...q.off))
    this.inv.invert()
    u.uInv.value.copy(this.inv)
    u.uEyeL.value.copy(this.camera.position).applyMatrix4(this.inv)
    if (q) {
      u.uB0.value.set(q.box[0], q.box[1], q.box[2])
      u.uB1.value.set(q.box[3], q.box[4], q.box[5])
      u.uWin.value.set(...q.win)
    } else {
      u.uWin.value.set(1, 2, 1, 1)
      u.uB0.value.set(-3, -3, -3)
    }
    this.light()
    if (q?.w) {
      const st = S.mount ? S.mount.steer : S.steer || 0
      this.sw += (st * q.wheel[3] - this.sw) * min(1, dt * 6)
      q.w.rotation.set(q.wheel[2], 0, 0)
      q.w.rotateZ(this.sw)
    }
    this.t -= dt
    if (n && n !== 'tower' && this.t < 0) {
      const w = abs(v) * 3.6
      this.t = 0.12
      if (abs(w - (this.v0 ?? -9)) > 0.3 || (this.nt = (this.nt ?? 0) - 1) < 0 || this.n0 !== n) {
        this.nt = 7
        this.v0 = w
        this.n0 = n
        this.draw(n, w)
        this.tx.needsUpdate = true
      }
    }
  }
  draw(n, v) {
    const g = this.cv,
      S = this.S,
      sea = !!SHIP[n] || n === 'motor',
      F = '"Avenir Next","Segoe UI",Roboto,Arial,sans-serif',
      T = (s, x, y, z, w = 600, c = '#fff', al = 'center') => {
        g.font = `${w} ${z}px ${F}`
        g.textAlign = al
        g.fillStyle = c
        g.fillText(s, x, y)
      }
    g.fillStyle = '#07090b'
    g.fillRect(0, 0, 1024, 512)
    const dial = (cx, cy, R, val, top, step, unit, red = 1) => {
      const A = (q) => (0.75 + 1.5 * min(1, max(0, q))) * PI
      g.lineWidth = 3
      g.fillStyle = '#0d1013'
      g.beginPath()
      g.arc(cx, cy, R + 8, 0, 7)
      g.fill()
      g.strokeStyle = '#6b737a'
      g.stroke()
      for (let i = 0; i <= top + 1e-6; i += step / 2) {
        const a = A(i / top),
          big = abs(i / step - Math.round(i / step)) < 1e-6,
          c = cos(a),
          s = sin(a)
        g.strokeStyle = i / top >= red ? '#ff5a3c' : '#eef2f4'
        g.lineWidth = big ? 4 : 2
        g.beginPath()
        g.moveTo(cx + c * R, cy + s * R)
        g.lineTo(cx + c * (R - (big ? 14 : 8)), cy + s * (R - (big ? 14 : 8)))
        g.stroke()
        if (big) T(String(Math.round(i * 10) / 10), cx + c * (R - 29), cy + s * (R - 29) + 7, 19)
      }
      const a = A(val / top)
      g.strokeStyle = '#ff6a2a'
      g.lineWidth = 6
      g.beginPath()
      g.moveTo(cx - cos(a) * 14, cy - sin(a) * 14)
      g.lineTo(cx + cos(a) * (R - 18), cy + sin(a) * (R - 18))
      g.stroke()
      g.fillStyle = '#2a2f34'
      g.beginPath()
      g.arc(cx, cy, 13, 0, 7)
      g.fill()
      T(unit, cx, cy + R * 0.62, 17, 500, '#a9b4bd')
    }
    const hh =
        String(Math.floor(S.hour)).padStart(2, '0') + ':' + String(Math.floor((S.hour % 1) * 60)).padStart(2, '0'),
      pw = abs(S.mount?.power ?? S.thr ?? 0)
    if (sea) {
      dial(130, 132, 104, 7 + pw * 21, 30, 5, 'x100 rpm', 0.85)
      dial(382, 132, 104, v / 1.852, n === 'motor' ? 30 : 15, n === 'motor' ? 5 : 3, 'knots')
      g.strokeStyle = '#33e08a'
      g.fillStyle = '#04130c'
      g.beginPath()
      g.arc(640, 384, 118, 0, 7)
      g.fill()
      g.lineWidth = 1.5
      for (const r of [39, 78, 117]) {
        g.beginPath()
        g.arc(640, 384, r, 0, 7)
        g.stroke()
      }
      const a = (S.time * 2.4) % (2 * PI),
        W = this.W,
        p = S.p,
        q = S.mount?.a || 0
      g.fillStyle = 'rgba(90,255,160,.8)'
      for (let i = 0; i < 72; i++) {
        const b = (i / 72) * 2 * PI
        for (let d = 14; d < 400; d += 8) {
          const x = p.x + sin(b) * d,
            z = p.z - cos(b) * d
          if (W.water(x, z) < W.ground(x, z) - 0.05) {
            const c = b + q
            g.fillRect(640 + sin(c) * d * 0.29 - 3, 384 - cos(c) * d * 0.29 - 2, 6, 5)
            break
          }
        }
      }
      g.strokeStyle = 'rgba(90,255,160,.9)'
      g.beginPath()
      g.moveTo(640, 384)
      g.lineTo(640 + cos(a) * 117, 384 + sin(a) * 117)
      g.stroke()
    } else if (n === 'train') {
      dial(256, 132, 112, v, 220, 40, 'km/h')
      T(String(Math.round(v)), 460, 120, 62, 700)
      T('km/h', 460, 150, 20, 500, '#a9b4bd')
      dial(640, 128, 96, 5 - (this.trains.driver?.v ? 0 : 1.4), 10, 2, 'bar')
      dial(888, 128, 96, pw * 60, 100, 20, '%')
    } else {
      dial(130, 132, 104, 6 + min(18, v * 0.28 + pw * 5), 30, 5, 'x100 rpm', 0.8)
      dial(382, 132, 104, v, 120, 20, 'km/h')
      g.fillStyle = '#2fd16a'
      g.fillRect(238, 220, 36, 10)
    }
    // the way ahead, from the map of the game
    const z = sea ? 0.9 : 1.6,
      a = S.mount?.a ?? (n === 'train' ? this.trains.a : S.car.a),
      k = this.MS
    g.save()
    g.beginPath()
    g.rect(0, 256, 512, 256)
    g.clip()
    g.translate(256, 420)
    g.rotate(a)
    g.scale(z / k, z / k)
    this.map.near(g, S.p.x, S.p.z, k, 310 / z)
    g.restore()
    g.fillStyle = '#ffd23c'
    g.strokeStyle = '#1a1205'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(256, 396)
    g.lineTo(270, 432)
    g.lineTo(256, 424)
    g.lineTo(242, 432)
    g.closePath()
    g.fill()
    g.stroke()
    g.fillStyle = 'rgba(8,11,15,.86)'
    g.fillRect(0, 256, 512, 34)
    if (n !== 'bus') T(hh, 48, 281, 22)
    /* the bus shows the time on the ticket machine */ T(
      sea ? (v / 1.852).toFixed(1) + ' kn' : Math.round(v) + ' km/h',
      450,
      281,
      22
    )
    g.fillStyle = n === 'bus' ? '#0d3f8f' : '#081a10'
    g.fillRect(768, 256, 256, 256)
    if (n === 'bus') {
      g.strokeStyle = '#fff'
      g.lineWidth = 12
      for (const r of [26, 52, 78]) {
        g.beginPath()
        g.arc(850, 410, r, -0.8, 0.8)
        g.stroke()
      }
      T(hh, 896, 310, 44, 700)
    } else T('16', 896, 420, 120, 700, '#6dffa8') // VHF, the calling channel
  }
}
