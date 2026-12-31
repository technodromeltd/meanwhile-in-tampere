import * as THREE from 'three'
import { U } from './shared.js'
import { DISTANCE, QUAL } from './quality.js'
import { GLB, Layers, Pool, View, slice, warm } from './crowdgpu.js'
import { CABL } from './people3d.js'
import { gripClips } from './gripclips.js'
import { CARS, PLAN, FLOOR, JOIN, toWorld } from './cabinlayout.js'
// The inside of the trams near the player: walls, seats, lamps, screens, doors that slide, people. The room is one mesh per part with its light
// baked into it (tools/acquire/models/cabin.mjs): r = ceiling lamps, g / b = daylight through the windows at -x / +x, a = near occlusion.
// Reflections are worked out from the shape of the room, so steel and floor show the lamps and the windows. Without the files the old tram stays.
// Reads from every tram: t.door = [left, right] 0..1, t.load 0..1, t.free (door buttons lit green), t.info (see screen()).
const URL_ = import.meta.env.BASE_URL + 'photo/tramride/',
  LOWQ = QUAL.low,
  SEE = LOWQ ? 39 : 62 * DISTANCE.tram,
  FULL = 7.5,
  MAXP = LOWQ ? 8 : 25,
  FOLKR = 40,
  PI = Math.PI,
  Z2 = [0, 0]
const KIND = {
    flat: 0,
    steel: 1,
    fab: 2,
    wood: 3,
    floor: 4,
    lamp: 5,
    scr: 6,
    sign: 7,
    scrn: 8,
    adv: 9,
    ceil: 10,
    strap: 11,
    led: 12,
    sill: 13,
    step: 0,
    leafA: 0,
    leafB: 0,
    leafC: 0,
    leafD: 0
  },
  GLASS = { pane: 0, paneA: 0, paneB: 0, paneC: 0, paneD: 0, tint: 1, cabw: 2 },
  CODE = { leafA: 1, leafB: 2, leafC: 3, leafD: 4, paneA: 1, paneB: 2, paneC: 3, paneD: 4, step: 5 } // A, B: leaves of a double door towards -z, +z; C, D: a single leaf
const EX = [
  ['iD', 4],
  ['iL', 4]
] // doors at -x and +x, picture on the screens, button light | brightness of lamps, daylight at -x and +x, speed
const VERT = `uniform vec2 uSwg; uniform float uTime; attribute vec4 aK,aL,iD,iL; varying vec2 vU; varying vec3 vO,vC; varying vec4 vL; flat varying vec4 vD,vI; flat varying float vK; varying vec3 vNo;`
const MOVE = `vec3 q=position; if(aK.x>10.5&&aK.x<11.5){ vec3 e=(cameraPosition-instanceMatrix[3].xyz)*mat3(instanceMatrix); vec2 a=vec2(sign(q.x)*.557,aK.y/15.-11.)-e.xz; float l=length(a); q.xz+=a/max(l,.02)*max(0.,.38-l)*smoothstep(2.26,2.05,q.y)*step(abs(e.y-2.),.6); float dn=max(0.,2.16-q.y),h=aK.y*1.7; q.z-=dn*(uSwg.x*(.8+.4*fract(h*.37))+uSwg.y*sin(uTime*2.3+h)); q.x+=dn*uSwg.y*sin(uTime*1.9+h*1.3); } else { float c=floor(aK.y+.5),o=q.x>0.?iD.y:iD.x; if(c>4.5) q.x+=sign(q.x)*.17*smoothstep(.45,.95,o); else if(c>.5){ q.x+=sign(q.x)*.075*smoothstep(0.,.22,o); q.z+=(mod(c,2.)<.5?1.:-1.)*(c>2.5?.94:.69)*smoothstep(.14,1.,o); } }
 vU=uv; vO=q; vL=aL*aL; vD=iD; vI=iL; vK=floor(aK.x+.5); vNo=normal; vC=(cameraPosition-instanceMatrix[3].xyz)*mat3(instanceMatrix);`
// what a ray sees that leaves point p of the room in direction r; w = how blurred
const ROOM = `uniform vec3 uLa,uDn,uDp; uniform float uNight,uWet,uSnow,uTime;
 vec3 room(vec3 p,vec3 r,float w){ vec3 a=max(abs(r),1e-3)*sign(r+1e-6); float tx=(sign(a.x)*1.27-p.x)/a.x,ty=((a.y>0.?2.66:.37)-p.y)/a.y; vec3 day=a.x>0.?uDp:uDn;
  if(ty<tx){ vec3 h=p+a*ty; float x=abs(h.x); if(a.y<0.) return mix(vec3(.055,.053,.05),vec3(.1,.095,.085),smoothstep(.42+w,.42-w,x))*uLa*.3; float b=smoothstep(.05+w,.02,abs(x-.402))+smoothstep(.062+w,.03,abs(x-.868)); return uLa*(.075+b*(.95/(1.+w*7.))); }
  vec3 h=p+a*tx; float g=smoothstep(1.24-w,1.24+w,h.y)*smoothstep(2.4+w,2.4-w,h.y); float z=abs(fract(h.z*.72)-.5); vec3 low=mix(vec3(.075,.07,.062),vec3(.09,.022,.02),smoothstep(.05-w*.3,.12+w*.3,z-.2)*step(.75,h.y))*uLa; return mix(low+day*.03,day*mix(1.,.62,smoothstep(.40-w,.47+w,z)*(1.-min(w*5.,1.))),g); }`
const FRAG =
  `uniform highp sampler2DArray tC; uniform sampler2D tS,tW; varying vec2 vU; varying vec3 vO,vC; varying vec4 vL; flat varying vec4 vD,vI; flat varying float vK; varying vec3 vNo; vec3 gE;` +
  ROOM
const BODY = `gE=vec3(0.); { float k=vK; vec3 N=normalize(vNo),V=normalize(vC-vO),R=reflect(-V,N); float nv=max(dot(N,V),0.),f5=pow(1.-nv,5.); vec3 col=texture(tC,vec3(vU,0.)).rgb; vec4 L=vL; vec3 E=.6*(L.r*uLa*vI.x*(1.5+2.7*uNight)+L.g*uDn+L.b*uDp)+.034*uLa+.13*(uDp*max(N.x,0.)+uDn*max(-N.x,0.))*(k<4.5?1.:0.); float occ=.35+.65*L.a; if(k<4.5){ if(k>3.5) col*=vec3(1.05,.98,.87); else if(k>2.5) col*=vec3(.90,.83,.78); else { float l=dot(col,vec3(.3,.55,.15)),q=clamp((col.r-max(col.g,col.b)*2.)*4.,0.,1.); col=mix(col,mix(vec3(l),col,.86)*vec3(.80,.95,1.),q)*(k<.5?mix(vec3(.90,.875,.835),vec3(1.),q):vec3(1.)); } } diffuseColor.rgb=col*.85;
 if(k<.5) gE=col*E+room(vO,R,.22)*(.022+.22*f5)*occ;
 else if(k<1.5){ gE=vec3(.62,.60,.57)*(room(vO,R,.16)*.6+E*.6)*occ; diffuseColor.rgb=vec3(.22); }
 else if(k<2.5){ float n=texture2D(tW,vec2(vO.z,vO.y+vO.x)*2.3).a; gE=col*E*(.86+.28*n)+col*E*.8*pow(1.-nv,3.); }
 else if(k<3.5) gE=col*E+room(vO,R,.12)*(.03+.35*f5)*occ;
 else if(k<4.5){ float n=texture2D(tW,vO.xz*.37).a,m=texture2D(tW,vO.xz*1.9+.3).a,wet=max(uWet,uSnow*.75)*smoothstep(.34,.6,n*.7+m*.3+.12*smoothstep(.9,0.,abs(vO.x))),dirt=smoothstep(.4,.9,texture2D(tW,vO.xz*.21+.6).a); col*=mix(1.03,.93,dirt)*mix(1.,.66,wet); diffuseColor.rgb=col; gE=col*E+room(vO,R,mix(.28,.05,wet))*(mix(.03,.05,wet)+mix(.30,.85,wet)*f5)*occ; }
 else if(k<5.5){ gE=uLa*vec3(1.,.985,.95)*(.42+.14*nv)*vI.x; diffuseColor.rgb=vec3(.3); }
 else if(k<7.5){ vec2 u=k<6.5?vU*vec2(.7226,.40625):vec2(vU.x*.46875,.4082+vU.y*.0908); u.y+=.5*vD.z; vec3 s=texture2D(tS,u).rgb; gE=s*uLa*.21+room(vO,R,.03)*(.03+.5*f5); diffuseColor.rgb=vec3(.02); }
 else if(k<9.5){ gE=col*uLa*.2+room(vO,R,.03)*(.03+.5*f5); diffuseColor.rgb=vec3(.02); }
 else if(k<10.5) gE=col*E+room(vO,R,.09)*(.075+.55*f5)*occ;
 else if(k<11.5) gE=col*E*(.82+.7*pow(1.-nv,2.))+room(vO,R,.2)*(.02+.10*f5)*occ;
 else if(k<12.5) gE=mix(vec3(.10,.012,.01),vec3(.05,.9,.22),vD.w)*uLa*.3;
 else { float o=vO.x>0.?vD.y:vD.x; gE=uLa*vec3(.92,1.,.95)*(.05+.5*smoothstep(.02,.3,o)); }
 }`
const material = (T) => {
  const m = new THREE.MeshLambertMaterial()
  m.customProgramCacheKey = () => 'cabin'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, T)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <begin_vertex>', MOVE + '\nvec3 transformed=q;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <map_fragment>', BODY)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
  }
  return m
}
// window panes seen from inside, screens beside the doors, glass of the driver's cab: only what lies on the glass is drawn, over the finished picture
const glassMat = (T) =>
  new THREE.ShaderMaterial({
    uniforms: T,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    vertexShader: VERT + `void main(){ ${MOVE} gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(q,1.); }`,
    fragmentShader:
      `uniform sampler2D tW; varying vec2 vU; varying vec3 vO,vC; varying vec4 vL; flat varying vec4 vD,vI; flat varying float vK; varying vec3 vNo;` +
      ROOM +
      `
  float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  void main(){ vec3 N=normalize(vNo),V=normalize(vC-vO),R=reflect(-V,N); float nv=abs(dot(N,V)),F=.045+.955*pow(1.-nv,5.); vec3 c=room(vO,R,.012)*F; float a=.05+.7*pow(1.-nv,5.);
   if(vK<.5){ vec3 day=vO.x>0.?uDp:uDn; float rain=uWet*(1.-uSnow);
    if(rain>.02){ float v=clamp(vI.w,-16.,16.); for(int i=0;i<2;i++){ float s=i==0?34.:15.; vec2 u=vec2(vO.z,vO.y)*s,g=floor(u),q=fract(u)-.5; float r=h2(g+float(i)*17.); vec2 o=vec2(h2(g+3.1),h2(g+7.7))-.5; float rr=mix(.10,.30,h2(g+11.))*step(r,.62*rain); vec2 e=q-o*.4; float d=length(e*vec2(1.,.86)); float m=smoothstep(rr,rr*.72,d); c+=day*m*(.5*smoothstep(.1,-.9,e.y/max(rr,.01))-.05); a=max(a,m*.38*smoothstep(-.4,.8,e.y/max(rr,.01))); }
     float x=vO.z*21.+vO.y*(1.2+.28*v),id=floor(x),w=abs(fract(x)-.5),t=fract(vO.y*.55+uTime*(.10+.16*h2(vec2(id,2.)))+h2(vec2(id,5.))); float st=smoothstep(.13,.04,w)*step(h2(vec2(id,9.)),.34*rain)*smoothstep(0.,.05,t)*smoothstep(.5,.06,t); c+=day*st*.22; a=max(a,st*.16); }
    if(uSnow>.02){ float n=texture2D(tW,vO.zy*1.7).a*.4+texture2D(tW,vO.zy*7.1).a*.35+texture2D(tW,vO.zy*23.).a*.25,e=min(min(vU.x,1.-vU.x)*1.3,min(1.-vU.y,vU.y*2.6)*1.1),f=smoothstep(.13,-.02,e-(n-.5)*.17)*(.55+.45*n)*uSnow; c=mix(c,day*vec3(.6,.64,.7)+uLa*.04,f*.62); a=max(a,f*.62); } }
   else if(vK<1.5){ float s=smoothstep(.0,.012,abs(fract((vO.y*.55+abs(vO.x)*1.1)*1.35)-.5)-.18); vec3 E=.6*(.32*uLa+.35*uDn+.35*uDp); vec3 t=mix(vec3(.10,.17,.25),vec3(.30,.38,.44),s); c+=t*E*.36; a=max(a,mix(.20,.34,s)); }
   else { c+=vec3(.002)*uLa; a=max(a,.42); }
   gl_FragColor=vec4(min(c,uLa*.9),a); }`
  })
// ---- pictures on the screens: line, destination, next stops and the time. ride writes t.info = { line, dest, stops: [[name, minutes], ...], time, sign } and calls screen(t)
export function screen(t, info) {
  if (info) t.info = info
  mine(t).shown = ''
}
const mine = (t) =>
    (t.cab ||= {
      e: [0, 1, 2, 3, 4].map(() => ({ m: new Float32Array(16), e: [new Float32Array(4), new Float32Array(4)] })),
      shown: '',
      acc: 0,
      v: 0,
      crew: null,
      d: 0,
      t,
      mid: [null, null, null, null, null]
    }),
  nearest = (a, b) => a.d - b.d,
  SIDES = [
    ['uDn', -1],
    ['uDp', 1]
  ],
  ANY = { info: {} } // all this file keeps about one tram
function paint(g, W, slot, I) {
  const k = W / 1024,
    y0 = (slot * W) / 2,
    X = (v) => v * k,
    Y = (v) => y0 + v * k,
    F = '"Avenir Next","Segoe UI",Roboto,Arial,sans-serif',
    T = (s, x, y, z, w = 600, al = 'left', max) => {
      g.font = `${w} ${z * k}px ${F}`
      g.textAlign = al
      g.fillText(s, X(x), Y(y), max ? X(max) : undefined)
    }
  g.save()
  g.beginPath()
  g.rect(0, y0, W, W / 2)
  g.clip()
  g.fillStyle = '#0a4fae'
  g.fillRect(0, y0, W, W / 2)
  g.fillStyle = '#0b5cc4'
  g.beginPath()
  g.moveTo(X(0), Y(0))
  g.lineTo(X(330), Y(0))
  g.bezierCurveTo(X(300), Y(120), X(150), Y(120), X(120), Y(230))
  g.bezierCurveTo(X(90), Y(300), X(30), Y(300), X(0), Y(330))
  g.fill()
  g.fillStyle = '#fff'
  const st = I.stops || []
  if (st.length) {
    g.strokeStyle = '#fff'
    g.lineWidth = X(4)
    g.beginPath()
    g.moveTo(X(52), Y(62))
    g.lineTo(X(52), Y(62 + 72 * (Math.min(4, st.length) - 1)))
    g.stroke()
    st.slice(0, 4).forEach(([n, m], i) => {
      const y = 62 + i * 72
      g.fillStyle = '#0a4fae'
      g.beginPath()
      g.arc(X(52), Y(y), X(i ? 12 : 16), 0, 7)
      g.fill()
      g.stroke()
      g.fillStyle = '#fff'
      T(n, 92, y + (i ? 14 : 18), i ? 42 : 54, i ? 500 : 700, 'left', 520)
      if (m !== undefined && m !== null && m !== '') T(String(m), 706, y + 14, 42, 500, 'right')
    })
  } else {
    T(I.msg || 'Hetkinen…', 370, 180, 60, 700, 'center')
    g.font = 'italic'
    T(I.sub || 'One moment…', 370, 232, 34, 500, 'center')
  }
  g.fillRect(X(30), Y(338), X(680), X(3))
  T(I.line || '3', 34, 392, 44, 700)
  T(I.dest || '', 110, 392, 42, 600, 'left', 420)
  T(I.time || '', 706, 392, 42, 600, 'right')
  g.fillStyle = '#083f92'
  g.fillRect(0, Y(417), W / 2, X(95))
  g.fillStyle = '#fff'
  T(I.sign || st[0]?.[0] || I.dest || 'Tervetuloa', 236, 483, 58, 700, 'center', 440)
  g.restore()
}
// ---- the outside model gets doors that move: leaves are cut out of the side, split in the middle, and marked for the shader; the old inside goes
const WC = [
    [0, 1.27],
    [0.22, 1.288],
    [0.6, 1.312],
    [1, 1.324],
    [1.5, 1.325],
    [2, 1.32],
    [2.5, 1.31],
    [2.8, 1.298]
  ],
  wc = (y) => {
    let i = 0
    while (i < 6 && y > WC[i + 1][0]) i++
    const a = WC[i],
      b = WC[i + 1]
    return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0])
  }
async function cutDoors(P, car, drop, step) {
  const G = P.geo,
    I = G.index.array,
    nv = G.attributes.position.count,
    F = packed(G),
    b0 = F.buffer,
    D = CARS[car].doors.filter((d) => d.side > 0),
    keep = [],
    old = new Uint8Array(b0, 0, nv * 32),
    out = []
  const at = (i) => [F[i * 8], F[i * 8 + 1], F[i * 8 + 2]],
    rec = (i) => old.slice(i * 32, i * 32 + 32),
    lerp = (a, b, k) => {
      const r = a.slice(),
        f = new Float32Array(r.buffer),
        p = new Float32Array(a.buffer),
        q = new Float32Array(b.buffer)
      for (let j = 0; j < 5; j++) f[j] = p[j] + (q[j] - p[j]) * k
      const h = new Int16Array(r.buffer),
        u = new Int16Array(a.buffer),
        v = new Int16Array(b.buffer)
      for (let j = 10; j < 13; j++) h[j] = u[j] + (v[j] - u[j]) * k
      r[28] = a[28] + (b[28] - a[28]) * k
      return r
    }
  const push = (t, code) => {
    for (const r of t) {
      const c = r.slice()
      c[30] = code
      out.push(c)
    }
  }
  for (let i = 0; i < I.length; i += 3) {
    if (drop && i >= drop[0] && i < drop[0] + drop[1]) continue
    const p = [at(I[i]), at(I[i + 1]), at(I[i + 2])]
    let d = null
    for (const q of D)
      if (
        p.every(
          ([x, y, z]) =>
            Math.abs(z - q.z) < q.w / 2 + 0.003 &&
            y > 0.3 &&
            y < 2.51 &&
            wc(y) - Math.abs(x) > 0.02 &&
            wc(y) - Math.abs(x) < 0.056
        )
      )
        d = q
    if (!d) {
      keep.push(I[i], I[i + 1], I[i + 2])
      continue
    }
    const t = [rec(I[i]), rec(I[i + 1]), rec(I[i + 2])]
    if (d.w < 1.2) {
      push(t, car === 2 ? 62 : 63)
      continue
    }
    const s = p.map((q) => q[2] - d.z)
    if (s.every((v) => v <= 1e-4)) push(t, 60)
    else if (s.every((v) => v >= -1e-4)) push(t, 61)
    else
      for (const [sg, code] of [
        [-1, 60],
        [1, 61]
      ]) {
        const poly = []
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3,
            a = s[j] * sg,
            b = s[k] * sg
          if (a >= 0) poly.push(t[j])
          if (a * b < 0) poly.push(lerp(t[j], t[k], a / (a - b)))
        }
        for (let j = 1; j + 1 < poly.length; j++) push([poly[0], poly[j], poly[j + 1]], code)
      }
    if (!(i % 768)) await step?.()
  }
  const n = nv + out.length,
    buf = new ArrayBuffer(n * 32),
    B = new Uint8Array(buf)
  B.set(old)
  out.forEach((r, i) => B.set(r, (nv + i) * 32))
  const ix = n > 65535 ? new Uint32Array(keep.length + out.length) : new Uint16Array(keep.length + out.length)
  ix.set(keep)
  for (let i = 0; i < out.length; i++) ix[keep.length + i] = nv + i
  return {
    buf,
    ix,
    n: out.length / 3,
    setTo: (P) => {
      attrs(P.geo, buf, [['aK', B, 32, 4, 28, false]])
      P.geo.setIndex(new THREE.BufferAttribute(ix, 1))
      P.m.geometry.setIndex(P.geo.index)
    }
  }
}
// 32 bytes a corner in memory (position 3f, uv 2f, normal 3s, 6 bytes), but a buffer for each kind of number on the graphics card: views of the same bytes would all be uploaded whole
function attrs(g, buf, extra) {
  const F = new Float32Array(buf),
    H = new Int16Array(buf),
    B = new Uint8Array(buf),
    c = F.length >> 3,
    P = new Float32Array(c * 5),
    N = new Int16Array(c * 4)
  for (let i = 0; i < c; i++) {
    const o = i * 8,
      p = i * 5
    P[p] = F[o]
    P[p + 1] = F[o + 1]
    P[p + 2] = F[o + 2]
    P[p + 3] = F[o + 3]
    P[p + 4] = F[o + 4]
    N[i * 4] = H[o * 2 + 10]
    N[i * 4 + 1] = H[o * 2 + 11]
    N[i * 4 + 2] = H[o * 2 + 12]
  }
  const f = new THREE.InterleavedBuffer(P, 5)
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0))
  g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
  for (const [k, , , n, o, norm] of extra) {
    const A = new Uint8Array(c * 4)
    for (let i = 0; i < c; i++) for (let j = 0; j < n; j++) A[i * 4 + j] = B[i * 32 + o + j]
    g.setAttribute(k, new THREE.BufferAttribute(A, 4, norm))
  }
  return g
}
// the corners of a vehicle in those 32 bytes, whichever way vehicles3d.js keeps them
function packed(g) {
  const n = g.attributes.position.count,
    F = new Float32Array(n * 8),
    H = new Int16Array(F.buffer),
    B = new Uint8Array(F.buffer),
    get = (k, T, w, at, st) => {
      const a = g.attributes[k],
        s = a.isInterleavedBufferAttribute ? a.data.array : a.array,
        d = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize,
        o = a.offset || 0
      for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) T[i * st + at + j] = s[i * d + o + j]
    }
  get('position', F, 3, 0, 8)
  get('uv', F, 2, 3, 8)
  get('normal', H, 3, 10, 16)
  get('aK', B, 4, 28, 32)
  return F
}
// the picture goes to the graphics card in strips, one per frame: 2048 x 2048 at once would hold up the game
async function strips(r, L, blob, jobs) {
  if (!L.h_) return L.put(0, blob, null, jobs) // the newer Layers do it themselves
  const o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
  let B = await createImageBitmap(blob, o)
  for (let k = 0; k < L.lv; k++) {
    const w = L.w >> k,
      h = L.h >> k,
      n = Math.max(1, h >> 8)
    if (B.width !== w) {
      const b = await createImageBitmap(B, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' })
      B.close()
      B = b
    }
    for (let i = 0; i < n; i++) {
      const b = n > 1 ? await createImageBitmap(B, 0, (i * h) / n, w, h / n, o) : B
      await jobs.add(() => {
        const gl = r.getContext(),
          S = r.state
        S.activeTexture(gl.TEXTURE0)
        S.bindTexture(gl.TEXTURE_2D_ARRAY, L.h_)
        for (const [q, v] of [
          [gl.UNPACK_FLIP_Y_WEBGL, false],
          [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
          [gl.UNPACK_ALIGNMENT, 4],
          [gl.UNPACK_ROW_LENGTH, 0],
          [gl.UNPACK_IMAGE_HEIGHT, 0],
          [gl.UNPACK_SKIP_ROWS, 0],
          [gl.UNPACK_SKIP_PIXELS, 0],
          [gl.UNPACK_SKIP_IMAGES, 0],
          [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]
        ])
          S.pixelStorei(q, v)
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, k, 0, (i * h) / n, 0, w, b.height, 1, L.f, gl.UNSIGNED_BYTE, b)
      })
      if (b !== B) b.close()
    }
  }
  B.close()
}
// parts of the model file into one buffer: position 3f, uv 2f, normal 3s, kind + movement 2b (as aK.xy), light 4b
async function join(list, kinds, step, hold) {
  // hold: the straps of this part; each vertex of a strap knows where its strap hangs, so that it can give way to a head
  let nv = 0,
    ni = 0
  for (const p of list) {
    nv += p.p.n
    ni += p.i.n
  }
  if (!nv) return null
  const buf = new ArrayBuffer(nv * 32),
    F = new Float32Array(buf),
    H = new Int16Array(buf),
    B = new Uint8Array(buf),
    I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  let v = 0,
    q = 0
  for (const { p, n, t, c, i: ix, m, mat } of list) {
    const e = m.elements,
      sc = 32767 / Math.hypot(e[0], e[1], e[2]),
      kd = kinds[mat],
      co = CODE[mat] || 0
    for (let i = 0; i < p.n; i++) {
      const o = (v + i) * 8,
        a = p.o + i * p.s,
        x = p.a[a] * p.k,
        y = p.a[a + 1] * p.k,
        z = p.a[a + 2] * p.k,
        b = n.o + i * n.s,
        X = n.a[b] * n.k,
        Y = n.a[b + 1] * n.k,
        Z = n.a[b + 2] * n.k
      for (let j = 0; j < 3; j++) {
        F[o + j] = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]
        H[o * 2 + 10 + j] = (e[j] * X + e[4 + j] * Y + e[8 + j] * Z) * sc
      }
      const d = t.o + i * t.s,
        l = c.o + i * c.s
      F[o + 3] = t.a[d] * t.k
      F[o + 4] = t.a[d + 1] * t.k
      B[o * 4 + 26] = kd
      B[o * 4 + 27] =
        kd === 11 && hold
          ? Math.round(
              (hold.reduce((a, b) => (Math.abs(b.z - F[o + 2]) < Math.abs(a.z - F[o + 2]) ? b : a)).z + 11) * 15
            )
          : co
      for (let j = 0; j < 4; j++) B[o * 4 + 28 + j] = Math.min(255, c.a[l + j] * c.k * 255 + 0.5)
      if (!(i & 1023)) await step()
    }
    for (let i = 0; i < ix.n; i++) I[q + i] = ix.a[ix.o + i] + v
    v += p.n
    q += ix.n
    await step()
  }
  const g = attrs(new THREE.BufferGeometry(), buf, [
    ['aK', B, 32, 2, 26, false],
    ['aL', B, 32, 4, 28, true]
  ])
  g.setIndex(new THREE.BufferAttribute(I, 1))
  return g
}
// where hands can hold on: poles from floor to ceiling and the straps by the doors, as the builder of the model places them
const holds = [0, 1, 0].map((k, i) => {
  const g = i === 2 ? -1 : 1,
    l = []
  for (const [s, z] of PLAN[k].panels) l.push({ c: 'hold', x: s * 0.56, z })
  for (const [z, w] of PLAN[k].doors) {
    if (w > 1) l.push({ c: 'hold', x: -0.56, z: z - w / 2 - 0.2 }, { c: 'hold', x: 0.56, z: z + w / 2 + 0.2 })
    const h = w > 1 ? 1.03 : 0.28,
      n = w > 1 ? 6 : 2
    for (const s of [-1, 1])
      for (let j = 0; j < n; j++) l.push({ c: 'strap', x: s * 0.56, z: z - h + (2 * h * j) / (n - 1) + (j % 2) * 0.03 })
  }
  return l.map((q) => ({ c: q.c, x: q.x * g, z: q.z * g }))
})
const grip = (i, s, k, used, G) => {
  let b = null,
    bd = 0.62
  for (const h of holds[i]) {
    if (used.has(h)) continue
    const [ox, , oz] = G[h.c]
    for (let j = -8; j <= 8; j++) {
      const a = s.a + j * 0.16,
        c = Math.cos(a),
        n = Math.sin(a),
        x = h.x - (c * -ox - n * oz) * k,
        z = h.z - (-n * -ox - c * oz) * k,
        d = Math.hypot(x - s.x, z - s.z) + Math.abs(j) * 0.03 + (h.c === 'strap' ? 0.06 : 0)
      if (d < bd) {
        bd = d
        b = { h, x, z, a }
      }
    }
  }
  if (b) used.add(b.h)
  return b
}
const rnd = (s) => () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  },
  V3 = () => new THREE.Vector3()
export class Cabin {
  constructor(o) {
    Object.assign(this, {
      r: o.renderer,
      scene: o.scene,
      camera: o.camera,
      W: o.W,
      S: o.S,
      T: o.traffic,
      cars: o.cars,
      folk: o.folk,
      jobs: o.jobs,
      state: 'waiting',
      on: false,
      inside: null,
      list: [],
      v: V3(),
      q: {},
      view: new View(),
      chk: 0,
      fail: null,
      cpu: 0,
      d3: [0, 0, 0],
      I: { t: null, i: 0 },
      pt: 0,
      max: MAXP
    })
    this.g = new THREE.Group()
    this.g.name = 'cabins'
    o.scene.add(this.g)
  }
  async load() {
    this.state = 'loading'
    try {
      const r = this.r,
        step = slice(2),
        g = await GLB.load(URL_ + 'cabin.glb'),
        px = LOWQ ? 1024 : 2048,
        img = await fetch(URL_ + (LOWQ ? 'cabin_1k.webp' : 'cabin_2k.webp'))
      if (!img.ok) throw new Error('missing cabin picture')
      const blob = await img.blob()
      let L
      await this.jobs.add(() => {
        L = new Layers(r, px, px, 1, 'srgb', LOWQ ? 2 : 8)
      })
      await strips(r, L, blob, this.jobs)
      const w = (this.sw = LOWQ ? 512 : 1024),
        cv = document.createElement('canvas')
      cv.width = cv.height = w
      this.cv = cv.getContext('2d')
      for (const s of [0, 1]) paint(this.cv, w, s, {})
      const st = (this.st = new THREE.CanvasTexture(cv))
      st.flipY = false
      st.colorSpace = THREE.SRGBColorSpace
      st.anisotropy = LOWQ ? 2 : 4
      await this.jobs.add(() => r.initTexture(st))
      this.slots = [null, null]
      const u = (this.u = {
          tC: { value: L.t },
          tS: { value: st },
          tW: U.tW,
          uLa: { value: V3() },
          uDn: { value: V3() },
          uDp: { value: V3() },
          uNight: U.uNight,
          uWet: U.uWet,
          uSnow: U.uSnow,
          uTime: U.uTime,
          uSwg: { value: new THREE.Vector2() }
        }),
        M = (this.mat = material(u)),
        GM = (this.gmat = glassMat(u)),
        pool = async (geo, m, o) => {
          if (!geo) return null
          const p = new Pool(this.g, geo, m, 4, EX, o)
          p.m.visible = true
          p.m.count = 0
          await this.jobs.add(() => {})
          return p
        }
      this.P = {}
      for (const l of LOWQ ? ['FA', 'LO'] : ['FA', 'LO', 'HI']) {
        const q = (this.P[l] = { s: [], g: [] })
        for (const n of l === 'FA' ? ['A', 'B'] : ['A', 'B', 'J']) {
          const p = await g.parts(g.find(`${l}_${n}`))
          q.s.push(
            await pool(
              await join(
                p.filter((k) => KIND[k.mat] !== undefined),
                KIND,
                step,
                n === 'J' ? null : holds[n === 'A' ? 0 : 1].filter((h) => h.c === 'strap')
              ),
              M,
              { cast: false }
            )
          )
          q.g.push(
            await pool(
              await join(
                p.filter((k) => GLASS[k.mat] !== undefined),
                GLASS,
                step
              ),
              GM,
              { recv: false, order: 2, opaqueAO: true }
            )
          )
        }
      }
      const T3 = this.cars.tram3,
        cut = []
      for (let i = 0; i < 3; i++) {
        cut.push(await cutDoors(T3.P[0][i], i, T3.IN[i], step), await cutDoors(T3.G[i], i, null, step))
      }
      this.leaves = cut.map((c) => c.n)
      const gm = (this.glass = this.cars.gmat.clone()),
        f = this.cars.gmat.onBeforeCompile
      gm.customProgramCacheKey = () => 'tramglass'
      gm.onBeforeCompile = (s, k) => {
        f(s, k)
        s.fragmentShader = s.fragmentShader.replace('mix(.64,.52,uNight)', 'mix(.80,.42,uNight)')
      } // tinted panes: dark by day, the lit room shows at night
      const one = (m, geo, ex) => {
        const p = new Pool(new THREE.Group(), geo, m, 1, ex)
        p.m.visible = true
        return p.m
      }
      await warm(r, this.scene, this.camera, [
        one(M, this.P.LO.s[0].geo, EX),
        one(GM, this.P.LO.g[0].geo, EX),
        one(gm, T3.G[0].geo, [
          ['iC', 4],
          ['iS', 4]
        ])
      ])
      for (let i = 0; i < 3; i++)
        await this.jobs.add(() => {
          cut[i * 2].setTo(T3.P[0][i])
          cut[i * 2 + 1].setTo(T3.G[i])
          T3.G[i].m.material = gm
          if (!i) this.wiper()
        })
      this.dry()
      this.on = true
      this.state = 'ready'
    } catch (e) {
      this.state = 'none'
      this.fail = e.message
      console.warn('no tram interior:', e.message)
    }
  }
  wiper() {
    const w = this.cars.wiper
    if (!w) return
    const q = this.cars.tram3.P[0][0].geo,
      P = q.attributes.position,
      I = q.index.array,
      l = [],
      in_ = (i) => {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i)
        return x > -0.18 && x < 0.92 && y > 1.24 && y < 2.36 && z < -12.4 && z > -13.02
      }
    for (let i = 0; i < I.length; i += 3) if (in_(I[i]) && in_(I[i + 1]) && in_(I[i + 2])) l.push(i)
    this.cars.wiper = { l, was: l.map((i) => [I[i + 1], I[i + 2]]), off: false }
  } // its place in the list has changed
  // no rain and snow under the roof: the drops around the camera leave out the nearest tram
  dry() {
    const m = (this.box = { value: [0, 1, 2].map(() => new THREE.Matrix4()) }),
      n = (this.boxOn = { value: 0 })
    this.scene.traverse((o) => {
      const u = o.material?.uniforms
      if (!u?.uC || !u.uA || !u.uL) return
      const s = o.material
      u.uBox = m
      u.uBoxOn = n
      s.vertexShader = s.vertexShader
        .replace('varying float vA;', 'varying float vA; uniform mat4 uBox[3]; uniform float uBoxOn;')
        .replace(
          'gl_Position=projectionMatrix*m;',
          'if(uBoxOn>.5) for(int i=0;i<3;i++){ vec3 b=(uBox[i]*vec4(p,1.)).xyz; if(abs(b.x)<1.34&&b.y>0.&&b.y<3.5&&abs(b.z)<(i==1?5.4:13.1)&&(i==1||(i==0?b.z<.1:b.z>-.1))) vA=0.; } gl_Position=projectionMatrix*m;'
        )
      s.needsUpdate = true
    })
  }
  want() {
    // is there a reason to fetch the model now
    if (this.cars.state !== 'ready' || !this.cars.tram3?.IN?.[2]) return false
    const c = this.camera.position
    if (this.S.mode === 'tram') return true
    for (const t of this.T.trams)
      if (t.trail && Math.hypot(t.hx - c.x, t.hz - c.z) < (LOWQ ? 75 : SEE + 50)) return true
    for (const s of this.W.meta.tstops) if (Math.hypot(s[0] - c.x, s[1] - c.z) < 30) return true
    return false
  }
  // called by vehicles3d.js for every tram it draws, after its parts are placed
  near(t, d, l, b1, mid, b4, j1, j2) {
    if (!this.on || l !== 0 || d > SEE + 20) return
    const q = mine(t),
      m = q.mid
    q.d = d
    m[0] = b1
    m[1] = mid
    m[2] = b4
    m[3] = j1
    m[4] = j2
    this.list.push(q)
  }
  // does a passenger sit on seat s (one of CARS[i].seats) of tram t
  taken(t, i, s) {
    const A = t.cab?.crew
    if (A) for (const p of A.all) if (p.s === s && p.i === i) return p.on
    return false
  }
  show(q) {
    // rooms of one tram
    const { t, mid } = q,
      R = t.r3,
      C = this.camera.position,
      D3 = this.d3,
      dr = t.door || Z2,
      E = q.e,
      slot = Math.max(0, this.slots.indexOf(q)),
      free = (t.free ?? (dr[0] > 0 || dr[1] > 0)) ? 1 : 0
    for (let i = 0; i < 3; i++) {
      const m = R[i].d.m,
        x = C.x - m[12],
        z = C.z - m[14],
        X = m[0] * x + m[2] * z,
        Z = m[8] * x + m[10] * z
      D3[i] = Math.hypot(
        Math.max(0, Math.abs(X) - 1.3),
        Math.max(0, i === 1 ? Math.abs(Z) - JOIN.z : i === 0 ? Math.max(Z, -13 - Z) : Math.max(-Z, Z - 13))
      )
    }
    const far3 = Math.max(D3[0], D3[1], D3[2]) // the two nearest cars in full, the third one simpler
    for (let i = 0; i < 5; i++) {
      const n3 = i < 3 ? D3[i] : i === 3 ? Math.min(D3[0], D3[1]) : Math.min(D3[1], D3[2]),
        P =
          this.P[
            n3 < FULL && !LOWQ && (i > 2 || n3 < far3) ? 'HI' : i > 2 || (n3 < 24 && (!LOWQ || n3 < far3)) ? 'LO' : 'FA'
          ],
        o = mid[i],
        c = E[i],
        a = R[i].d.m
      c.m.set(a)
      const turned = i === 2
      if (turned) {
        c.m[0] = -a[0]
        c.m[1] = -a[1]
        c.m[2] = -a[2]
        c.m[8] = -a[8]
        c.m[9] = -a[9]
        c.m[10] = -a[10]
      }
      if (!this.view.has(o[0], o[1] + 2, o[2], i > 2 ? 2 : 8)) continue
      const D = c.e[0],
        L = c.e[1]
      D[0] = dr[turned ? 1 : 0]
      D[1] = dr[turned ? 0 : 1]
      D[2] = slot
      D[3] = free
      L[0] = 1
      L[3] = turned ? -t.v : t.v
      const k = i > 2 ? 2 : i === 1 ? 1 : 0
      P.s[k].vis.push(c)
      P.g[k]?.vis.push(c)
    }
  }
  // light of the room: lamps follow the exposure of the picture (the eye gets used to it), daylight comes from what lies outside the windows
  light(t) {
    const ex = this.r.toneMappingExposure || 1,
      n = U.uNight.value,
      sky = this.sky,
      sun = sky?.sun,
      u = this.u,
      m = t.r3[1].d.m,
      H = U.uHzC.value,
      Eh = sky?.ph?.Eh || [H.r * 3, H.g * 3, H.b * 3],
      su = sun ? sun.color : { r: 1, g: 1, b: 1 },
      pw = sun ? sun.intensity : 0,
      d = sky?.u?.uSD?.value || { x: 0, y: 1, z: 0 }
    u.uLa.value.set(1, 0.915, 0.785).multiplyScalar((3.6 + 1.6 * n) / ex)
    for (const [k, s] of SIDES) {
      const nx = m[0] * s,
        nz = m[2] * s,
        c = d.x * nx + d.z * nz,
        w = 0.42 * 0.3183 * (0.1 + 0.55 * Math.max(0, -c)),
        q = 0.045 * Math.max(0, c),
        cap = 2.1 / ex,
        lo = (0.05 * n) / ex,
        f = (h, e, p) => Math.min(cap, 0.62 * h + 0.42 * (e * 0.14 + p * w) + p * q) + lo
      u[k].value.set(f(H.r, Eh[0], su.r * pw), f(H.g, Eh[1], su.g * pw), f(H.b, Eh[2], su.b * pw))
    }
    const L = u.uLa.value
    CABL.uInA.value.copy(L).multiplyScalar(0.16)
    CABL.uInN.value.copy(u.uDn.value).multiplyScalar(0.3)
    CABL.uInP.value.copy(u.uDp.value).multiplyScalar(0.3)
    CABL.uInX.value.set(m[0], m[1], m[2])
  }
  pictures(dt) {
    // the two nearest trams have their own screens
    const l = this.list,
      S = this.slots
    for (let k = 0; k < 2 && k < l.length; k++)
      if (!S.includes(l[k])) {
        const i = l[0] !== S[0] && l[1] !== S[0] ? 0 : 1
        S[i] = l[k]
        l[k].shown = ''
        this.pt = 0
      }
    if ((this.pt -= dt) > 0) return
    this.pt = 0.4
    const h = this.S.hour,
      now = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
    for (let i = 0; i < 2; i++) {
      const q = S[i]
      if (!q || (q !== l[0] && q !== l[1])) continue
      const I = q.t.info || ANY.info,
        key = JSON.stringify(I) + now
      if (q.shown === key) continue
      q.shown = key
      paint(this.cv, this.sw, i, { time: now, ...I })
      this.st.needsUpdate = true
      return
    }
  } // one picture at a time
  // ---- passengers: always the same faces on the same seats of a tram, as many as t.load says, the nearest ones drawn
  crew(t, k) {
    const F = this.folk,
      r = rnd(977 + k * 7919),
      all = [],
      used = new Set(),
      near = [],
      who = (o, c) => {
        F.look(c, near)
        near.push(c)
        if (near.length > 14) near.shift()
        c.w = c.s = c.s * (o.sit ? 0.97 : 0.99)
        c.e_[1][3] = 1
        c.ph0 = r()
        o.c = c
        o.sw = r() * 6
        return o
      }
    CARS.forEach((c, i) => {
      c.seats.forEach((s) => all.push({ i, s, sit: true, k: r() / (s.fold ? 0.55 : s.win ? 1 : 0.75) }))
      c.stand.forEach((s) => all.push({ i, s, sit: false, k: r() / 0.6 }))
    })
    all.sort((a, b) => a.k - b.k)
    for (const o of all) {
      const s = o.s,
        c = who(o, { x: s.x + o.i * 9, z: s.z }).c
      o.x = s.x
      o.z = s.z
      if (o.sit) {
        o.clip = 'sit'
        o.z += (r() - 0.5) * 0.05
        o.a = s.a + (r() - 0.5) * 0.16
        continue
      }
      if (!o.sit && c.s > 1.03) c.w = c.s = 1.03
      const g = grip(o.i, s, c.s, used, F.grip[c.av.g])
      if (g) {
        o.clip = g.h.c
        o.x = g.x
        o.z = g.z
        o.a = g.a
      } else {
        o.clip = r() < 0.6 ? 'text' : 'idle2'
        o.a = s.a + (r() - 0.5) * 0.5
      }
    }
    const s = CARS[0].cab
    return { all, drv: who({ i: 0, clip: 'sit', sit: true, x: s.x, z: s.z, a: s.a }, { x: 0, z: 0 }), act: [], t: 0 }
  }
  // who is there now: first the places in the order of `all`, nobody comes or goes while the player looks at him
  people(q, dt) {
    const { t, d } = q,
      F = this.folk
    if (d > FOLKR + 8) return
    let A = q.crew
    const first = !A
    A ||= q.crew = this.crew(t, this.T.trams.indexOf(t))
    const C = this.camera.position,
      R = t.r3,
      o = this.q
    if ((A.t -= dt) < 0 || first) {
      A.t = 0.4
      const n = Math.round(A.all.length * Math.min(1, t.load ?? 0.32)),
        l = A.act
      for (const p of l) p.was = true
      l.length = 0
      A.all.forEach((p, i) => {
        toWorld(R[p.i].d.m, p.x, FLOOR, p.z, o)
        p.d = Math.hypot(o.x - C.x, o.z - C.z)
        if (p.on !== i < n && (first || p.d > 16 || p.d < 0.4 || !this.view.has(o.x, o.y + 0.9, o.z, 0.9)))
          p.on = i < n && p.d > 0.4
        if (p.was) p.d -= 0.8
        p.was = false
        if (p.on && p.d < FOLKR) l.push(p)
      })
      l.sort(nearest)
      l.length = Math.min(
        l.length,
        q === this.list[0] && this.list.length > 1 ? Math.max(0, this.left - (LOWQ ? 2 : 6)) : this.left
      )
    }
    this.left = Math.max(0, this.left - A.act.length)
    for (const p of A.act) this.put(p, q)
    if (d < 45) this.put(A.drv, q)
  }
  put(p, q) {
    const t = q.t,
      F = this.folk,
      C = this.camera.position,
      o = this.q,
      T = this.S.time,
      m = t.r3[p.i].d.m,
      c = p.c
    toWorld(m, p.x, FLOOR, p.z, o)
    const dx = o.x - C.x,
      dz = o.z - C.z,
      dd = Math.hypot(dx, dz)
    if (!p.sit) {
      let ax = 0,
        az = 0
      if (dd < 1.2 && Math.abs(C.y - o.y - 1.5) < 0.7) {
        const X = m[0] * dx + m[2] * dz,
          Z = m[8] * dx + m[10] * dz,
          e = Math.max(0.05, Math.hypot(X, Z)),
          k = Math.max(0, 0.64 - e) / e
        ax = Math.max(-0.88, Math.min(0.88, p.x + X * k)) - p.x
        az = Z * k + Math.sign(Z || 1) * Math.max(0, Math.abs(X * k) - Math.abs(ax)) * 0.8
      }
      const h = Math.min(1, this.dt * 6)
      p.ax = (p.ax || 0) + (ax - (p.ax || 0)) * h
      p.az = (p.az || 0) + (az - (p.az || 0)) * h
      toWorld(m, p.x + p.ax, FLOOR, p.z + p.az, o)
    }
    if (dd > FOLKR || (dd < 0.3 && C.y - o.y < 2.4 && C.y > o.y) || !this.view.has(o.x, o.y + 0.9, o.z, 1.1)) return
    c.l = dd < (LOWQ ? 2 : 4.5) ? 0 : dd < (LOWQ ? 7 : 11) ? 1 : 2
    const a = p.a + PI,
      ca = Math.cos(a) * c.s,
      sa = Math.sin(a) * c.s,
      M = c.m,
      k5 = p.sit ? 0 : Math.min(1, t.v / 5),
      tl = k5 * Math.sin(T * 1.3 + p.sw) * 0.006 + (p.sit ? 0 : q.acc * 0.014),
      t2 = k5 * Math.sin(T * 0.9 + p.sw * 2) * 0.007 // standing people give way a little
    for (let k = 0; k < 3; k++) {
      const X = m[k],
        Y = m[4 + k],
        Z = m[8 + k]
      M[k] = X * ca - Z * sa
      M[4 + k] = (Y + Z * tl + X * t2) * c.s
      M[8 + k] = X * sa + Z * ca
    }
    M[12] = o.x
    M[13] = o.y
    M[14] = o.z
    M[15] = 1
    const K = F.clip[c.av.g],
      k = K[p.clip] || K.idle2
    F.frame(c, k, T / k.dur + c.ph0 * 7)
    c.av.P[c.l].vis.push(c.D)
  }
  // before the people are drawn, because people3d.draw sends its lists to the graphics card: called from crowd.js
  folkNow(dt) {
    this.dt = dt
    const F = this.folk
    this.cars.riders?.update(F)
    if (!this.on || !this.list.length || !F.on) return
    if (!this.gp)
      this.gp = (F.gp ||= gripClips(F, this.r, this.jobs)).then(
        () => (this.ppl = true),
        (e) => console.warn('no passengers:', e.message)
      )
    if (!this.ppl) return
    this.view = this.cars.view
    this.list.sort(nearest)
    this.left = this.max
    for (const q of this.list) {
      const v = q.t.v
      q.acc += (Math.max(-1.5, Math.min(1.5, (v - q.v) / Math.max(dt, 1e-3))) - q.acc) * Math.min(1, dt * 3)
      q.v = v
      this.people(q, dt)
    }
  }
  update(dt) {
    const t0 = performance.now(),
      G = window.G
    if (G && !this.sky) {
      G.cabin = this
      this.sky = G.sky
      this.ao = G.ao
    }
    if (this.state === 'waiting' && (this.chk -= dt) < 0) {
      this.chk = 0.5
      if (this.want()) this.load()
    }
    if (!this.on) {
      this.list.length = 0
      return
    }
    this.view = this.cars.view
    const C = this.camera.position
    let ins = null,
      ii = 0
    for (const q of this.list)
      if (q.d < 9)
        for (let i = 0; i < 3; i++) {
          const m = q.t.r3[i].d.m,
            x = C.x - m[12],
            y = C.y - m[13],
            z = C.z - m[14],
            X = m[0] * x + m[1] * y + m[2] * z,
            Y = m[4] * x + m[5] * y + m[6] * z,
            Z = m[8] * x + m[9] * y + m[10] * z
          if (
            Math.abs(X) < 1.3 &&
            Y > 0.2 &&
            Y < 3 &&
            (i === 1 ? Math.abs(Z) < JOIN.z : i === 0 ? Z < 0 && Z > -13 : Z > 0 && Z < 13)
          ) {
            ins = q.t
            ii = i
          }
        }
    if (!ins !== !this.inside) this.room(!!ins)
    if (ins) {
      this.I.t = ins
      this.I.i = ii
    }
    this.inside = ins ? this.I : null
    if (this.list.length) {
      const n = this.list[0].t
      this.light(n)
      this.pictures(dt)
      {
        const q = this.list[0]
        this.u.uSwg.value.set((q.acc || 0) * 0.16, Math.min(0.035, (n.v || 0) * 0.004))
      }
      for (let i = 0; i < this.list.length && i < (LOWQ ? 3 : 4); i++) this.show(this.list[i])
      if (this.list[0].d < 25) {
        for (let i = 0; i < 3; i++) this.box.value[i].fromArray(n.r3[i].d.m).invert()
        this.boxOn.value = 1
      } else this.boxOn.value = 0
    } else if (this.boxOn) this.boxOn.value = 0
    for (const l in this.P) {
      for (const p of this.P[l].s) p.flush()
      for (const p of this.P[l].g) p?.flush()
    }
    this.list.length = 0
    this.cpu = this.cpu * 0.95 + (performance.now() - t0) * 0.05
  }
  room(on) {
    const c = this.ao?.configuration
    if (!c) return
    if (on) {
      this.was = [c.aoRadius, c.intensity]
      c.aoRadius = 0.35
      c.intensity = 1.3
    } else if (this.was) [c.aoRadius, c.intensity] = this.was
  } // contact shade of a room, not of a street
}
