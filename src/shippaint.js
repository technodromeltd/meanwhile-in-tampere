import { U } from './shared.js'
import { QUAL } from './quality.js'
const LOW = QUAL.low
// The passenger ships from close by: rooms to look into behind every pane, painted steel with seams, runs of dirt and a grimy water line, names on the hull, people on
// deck. ship() of places.js writes down here where its rooms and its awning are; props3d.js asks for the paint. Worked out from the place on the ship: no picture of its own.
export const ROOMS = {} // by length of the ship: { r: [[half width, z0, z1, floor, height], ...], aw: [z0, z1, deck, width] }
const LEN = { ship_a: 29, ship_b: 27, ship_c: 32, ship_d: 29.6 }
export function shipPaint(m, k) {
  const R = ROOMS[LEN[k]]
  if (!R || m.name !== 'plain') return m
  const old = m.onBeforeCompile,
    key = m.customProgramCacheKey,
    r = R.r.concat(R.r, R.r).slice(0, 3),
    a = r.flatMap((q) => q.slice(0, 4)),
    h = r.map((q) => q[4])
  m.customProgramCacheKey = () => key() + 'ship'
  m.onBeforeCompile = (s) => {
    old(s)
    s.uniforms.uHzC = U.uHzC
    s.uniforms.uRm = { value: new Float32Array(a) }
    s.uniforms.uRt = { value: new Float32Array(h) }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vB,vBn,vEy;')
      .replace(
        '#include <project_vertex>',
        'vB=position; vBn=normal; vEy=(inverse(modelMatrix*instanceMatrix)*vec4(cameraPosition,1.)).xyz;\n#include <project_vertex>'
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uHzC; uniform vec4 uRm[3]; uniform float uRt[3]; varying vec3 vB,vBn,vEy; vec3 gI=vec3(0.); float gR=-1.;
float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
// a room with windows on all sides: tables with cloths, chairs, lamps under the ceiling, daylight from the far side. w = 1 where the lamps light it
vec4 room_(vec3 p,vec3 d,vec4 r,float h){ vec3 b0=vec3(-r.x,r.w,r.y),b1=vec3(r.x,r.w+h,r.z),iv=1./(d+vec3(1e-4)),t=max((b0-p)*iv,(b1-p)*iv); float m=min(t.x,min(t.y,t.z)),y0=r.w+h*.42,y1=r.w+h*.84,o=0.; vec3 q=p+d*m,c;
  if(m==t.y) c=d.y>0.?vec3(.52,.51,.47)+vec3(.5,.42,.3)*step(length(vec2(fract(q.x/1.3)-.5,fract(q.z/1.7)-.5)),.09):vec3(.12,.085,.055)*(.8+.3*step(.5,fract(q.x*3.)));
  else { float u=m==t.x?q.z:q.x; if(q.y>y0&&q.y<y1&&abs(fract(u/1.3)-.5)<.41){ o=1.; c=d.y>.015?mix(vec3(.92,.97,1.05),vec3(.55,.72,1.),clamp(d.y*2.,0.,1.)):mix(vec3(.10,.13,.12),vec3(.30,.36,.42),smoothstep(.5,.8,n3(vec3(u*3.,q.y*9.,2.)))); } else c=q.y>y1?vec3(.5,.5,.47):q.y<y0?vec3(.22,.12,.06)*(.8+.4*step(.06,fract(u*5.))):vec3(.42,.42,.4); }
  for(float i=0.;i<3.;i++){ float z=(d.z>0.?ceil(p.z/1.7)+i:floor(p.z/1.7)-i)*1.7,a=(z-p.z)*iv.z; vec3 k=p+d*a; if(a>.0&&a<m&&z>r.y&&z<r.z-.5){ float x=abs(abs(k.x)-r.x*.58),v=k.y-r.w; bool t_=x<.36&&v>.70&&v<.76, l_=x<.03&&v<.7, s_=x<.46&&x>.12&&v<.95&&v>.42; float e=h3(vec3(z,sign(k.x),3.)); bool g_=e>.45&&x<.2-.35*max(0.,v-1.02)&&v<1.12&&v>.45, f_=e>.45&&length(vec2(x,v-1.24)/vec2(.085,.115))<1.; if(t_||l_||s_||g_||f_){ c=f_?vec3(.36,.22,.16):g_?.09+.3*vec3(h3(vec3(z,1.,k.x>0.?1.:2.)),h3(vec3(z,2.,k.x>0.?1.:2.)),h3(vec3(z,4.,k.x>0.?1.:2.))):t_?vec3(.6,.58,.54):l_?vec3(.08):vec3(.14,.03,.035); o=0.; m=a; break; } } }
  return vec4(c*mix(.30,1.,o),1.-o); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  { vec3 b=vB,c=diffuseColor.rgb; float fw=clamp(1.-length(fwidth(b))*22.,0.,1.);
    if(vE>.45&&vE<.65){ int j=-1; for(int i=0;i<3;i++) if(b.y>uRm[i].w&&b.y<uRm[i].w+uRt[i]&&abs(b.x)<uRm[i].x+.15&&b.z>uRm[i].y-.15&&b.z<uRm[i].z+.15) j=i;
      if(j>=0){ vec3 p=b; vec4 rm=j==0?uRm[0]:j==1?uRm[1]:uRm[2]; p.x=clamp(p.x,-rm.x+.03,rm.x-.03); p.z=clamp(p.z,rm.y+.03,rm.z-.03); vec4 r=room_(p,normalize(b-vEy),rm,j==0?uRt[0]:j==1?uRt[1]:uRt[2]); gI=r.rgb*uHzC*(1.-.9*uNight)*.8+r.rgb*mix(.12,.9,r.w)*vec3(1.,.74,.46)*vE*3.4*uNight; diffuseColor.rgb=vec3(.004); gR=.04; } }
    else if(vE<.01&&abs(b.x)>.9&&(max(c.r,max(c.g,c.b))>.25||b.y<1.6)){ // steel: brush marks, plates, runs of dirt below the deck edge, grime and weed at the water line
      float w=n3(b*vec3(3.,1.2,3.)),dn=n3(vec3(b.x*14.,b.y*.9,b.z*14.)),se=smoothstep(.012,.003,abs(fract(b.z/2.2+.31)-.5)*2.2)*step(.6,abs(vBn.x))*step(b.y,2.6),g=smoothstep(.34,.02,b.y+.12*(n3(b*vec3(3.,1.,3.))-.5)); diffuseColor.rgb*=(.90+.16*w)*(1.-.10*dn*dn)*(1.-.20*se*fw); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.056,.034),g*.72); if(b.y<2.4) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.03),smoothstep(.78,.95,dn)*.16*step(abs(vBn.y),.5)); gR=.32+.25*w; } }`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if(gR>0.) roughnessFactor=gR;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance+=gI;')
  }
  return m
}
// who is on board: [side or row across, place along, movement, way he looks] on the benches under the awning, at the rail and at the bow
export function crew(k) {
  const R = ROOMS[LEN[k]]
  if (!R) return []
  const [w, a0, a1, y0] = R.r[0],
    L = [],
    y1 = y0 + 2.34,
    q = LEN[k] * 7.3
  let s = Math.round(q * 100)
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  r()
  r()
  if (R.aw) {
    const [z0, z1] = R.aw
    for (let i = 1; i < 6; i++)
      for (const x of [-0.9, -0.3, 0.35, 0.95])
        if (r() < 0.42) L.push([x, y1 - 0.02, z0 + 0.62 + (i * (z1 - z0 - 1)) / 6, 'sit', (r() - 0.5) * 0.4])
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++)
        L.push([
          s * (w - 0.32),
          y1,
          z0 + (0.15 + 0.5 * i + r() * 0.3) * (z1 - z0),
          ['idle', 'idle2', 'text', 'pocket'][(r() * 4) | 0],
          s * (Math.PI / 2 + (r() - 0.5) * 0.7)
        ])
  }
  const y = y0 - 0.02
  L.push([-0.55, y, a1 + 0.9, 'chat', Math.PI / 2 - 0.4], [0.35, y, a1 + 1.0, 'idle2', 0.4 - Math.PI / 2])
  return L
}
export class Crews {
  // keeps them in the list of standing people (people3d.js) and lets them sail along on the ship that the player steers
  constructor(W, spots) {
    this.W = W
    this.L = []
    if (!LOW)
      for (const k in LEN)
        (spots[k] || []).forEach(([x, z, a, o], i) => {
          if (!(o?.y < -50)) this.L.push({ k, i, x, z, a })
        })
  }
  update(F, b) {
    if (!F?.still) return
    if (this.gl !== F.still && Object.keys(ROOMS).length > 3) {
      this.gl = F.still
      for (const s of this.L) {
        s.p = crew(s.k).map(([u, y, v, clip, f], j) => ({
          x: 0,
          y: 0,
          z: 0,
          a: 0,
          clip,
          ph0: (j * 0.137 + s.i * 0.31) % 0.7,
          still: true,
          terr: true,
          bench: clip === 'sit',
          u,
          h: y,
          v,
          f
        }))
        F.still.push(...s.p)
        s.y = this.W.water(s.x, s.z)
        this.put(s)
      }
    }
    if (!this.gl) return
    for (const s of this.L) {
      if (s.k === b?.ref?.k && s.i === b.ref.i) {
        s.x = b.x
        s.z = b.z
        s.a = b.a - Math.PI
        s.y = b.y
        s.moving = true
        this.put(s, b.deck)
      } else if (s.moving) {
        s.moving = false
        this.put(s) // the ship was moored level again
      }
    }
  }
  put(s, m) {
    const c = Math.cos(s.a),
      q = Math.sin(s.a)
    for (const p of s.p) {
      if (m) {
        p.x = m[0] * p.u + m[4] * p.h + m[8] * p.v + m[12]
        p.y = m[1] * p.u + m[5] * p.h + m[9] * p.v + m[13]
        p.z = m[2] * p.u + m[6] * p.h + m[10] * p.v + m[14]
      } else {
        p.x = s.x + c * p.u + q * p.v
        p.z = s.z - q * p.u + c * p.v
        p.y = s.y + p.h
      }
      p.a = s.a + Math.PI + p.f
    }
  }
}
