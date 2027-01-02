import { graniteGLSL } from './churchgranite.js'
import { packedModels } from './packed.js'
import { opened } from './later.js'
import { SHOPROOM, SKYPANE } from './walls2.js'
import * as THREE from 'three'
import { Tex, prime, grab } from './texgpu.js'
import { Lane, pause } from './gpuq.js'
import { U, patch } from './shared.js'
import { DISTANCE, QUAL } from './quality.js'
import { ICONS, House, Signs, recolour } from './icons3d.js'
// Hand-built models of the best known buildings. They stream in after the world is playable, nearest first.
// All of them share one material: every vertex carries its surface (colour, roughness, texture layer), so one
// building is one draw call and one shader is compiled for all of them. Missing files leave the plain world as it was.
const BASE = import.meta.env.BASE_URL + 'photo/citymodel/'
const SETS = [
    'granite',
    'stone',
    'brick_red',
    'tile_red',
    'seam',
    'plaster',
    'rustic',
    'boards',
    'concrete',
    'torni',
    'louvre',
    'slip',
    'brick_station',
    'ktile',
    'wtile',
    'rubble',
    'shingle'
  ],
  INT = SETS.length // last layer holds the rooms behind windows
// buildings that are floodlit at night in photos: strength, height in metres where the light has faded to a third
const FLOOD = {
  chimney: [0.55, 34],
  cathedral: [0.4, 60],
  cityhall: [0.7, 28],
  oldchurch: [0.36, 24],
  belltower: [0.42, 36],
  nasinneula: [0.3, 45],
  alexander: [0.36, 60],
  orthodox: [0.4, 40],
  pyynikki: [0.16, 26],
  ratina_a: [0.3, 14],
  ratina: [0.05, 12],
  veturi_n: [0.14, 9],
  veturi_m: [0.16, 16]
}
// path (31) and lawn (32) of the quay slabs are whole quads; a smooth field from 0 to 1 over their corners gives the line between them
async function lawnEdge(F, B, I, O, W) {
  const yk = (v) => Math.round(F[v * 5] * 4) * 65536 + Math.round(F[v * 5 + 2] * 4),
    cope = new Set() /* corners at the coping: never lawn */,
    id = new Map(),
    E = new Map(),
    X = [],
    min_ = Math.min,
    S = [],
    N = [],
    T = [],
    L = [],
    c = (v) => B[v * 12 + 11]
  for (let t = 0; t < I.length; t += 3) {
    const k = c(I[t])
    if (k !== 31 && k !== 32) {
      for (const e of [0, 1, 2]) cope.add(yk(I[t + e]))
      continue
    }
    const q = [0, 1, 2].map((e) => {
      const v = I[t + e],
        y = yk(v)
      let i = id.get(y)
      if (i === undefined) {
        id.set(y, (i = S.length))
        X.push(v)
        S.push(0)
        N.push(0)
        L.push(new Set())
      }
      T.push(v, i)
      S[i] += k - 31
      N[i]++
      return i
    })
    for (let e = 0; e < 3; e++) {
      L[q[e]].add(q[(e + 1) % 3])
      L[q[(e + 1) % 3]].add(q[e])
      const a = q[e],
        b = q[(e + 1) % 3],
        y = min_(a, b) * 65536 + Math.max(a, b)
      E.set(y, (E.get(y) || 0) + 1)
    }
  }
  // where the slab ends on the lawn of the surface map the line runs along inside its stepped edge
  const M = W.meta,
    G = new Map(),
    pin = new Set(),
    at = async (x, z) => {
      const i = Math.floor((x - M.x0) / 768),
        j = Math.floor((z - M.z0) / 768),
        k = j * 5 + i
      if (!G.has(k)) {
        let d = null
        try {
          const m = await createImageBitmap(await W.maps.blob[k], {
              colorSpaceConversion: 'none',
              premultiplyAlpha: 'none',
              resizeWidth: 768,
              resizeHeight: 768
            }),
            g = new OffscreenCanvas(768, 768).getContext('2d', { willReadFrequently: true })
          g.drawImage(m, 0, 0)
          m.close()
          d = g.getImageData(0, 0, 768, 768).data
        } catch {
          /* the slab keeps its own line */
        }
        G.set(k, d)
      }
      const d = G.get(k)
      return d ? d[((Math.floor(z - M.z0 - j * 768) * 768 + Math.floor(x - M.x0 - i * 768)) << 2) + 2] : 0
    }
  for (const [y, n] of E)
    if (n === 1)
      for (const i of [Math.floor(y / 65536), y % 65536])
        if (!pin.has(i) && !cope.has(yk(X[i]))) {
          const v = X[i],
            x = F[v * 5] + O[0],
            z = F[v * 5 + 2] + O[2]
          let s = 0
          for (const [a, b] of [
            [0, 0],
            [1.5, 0],
            [-1.5, 0],
            [0, 1.5],
            [0, -1.5]
          ])
            s += (await at(x + a, z + b)) > 110 ? 1 : 0
          if (s > 2) pin.add(i)
        }
  let V = S.map((s, i) => (pin.has(i) ? 1 : s / N[i]))
  for (let r = 0; r < 4; r++)
    V = V.map((v, i) => {
      let s = 0
      for (const j of L[i]) s += V[j]
      s = v * 0.45 + (0.55 * s) / L[i].size
      return pin.has(i) ? Math.max(0.8, s) : s
    })
  for (let i = 0; i < T.length; i += 2) B[T[i] * 12 + 1] = Math.round(V[T[i + 1]] * 255)
}
// colour corrections against daylight photos of the same walls
const TONE = {
    granite: [1.85, 1.82, 1.8],
    granite_trim: [1.35, 1.33, 1.3],
    tile_red: [0.8, 1.15, 1.9],
    brick_red: [1.2, 1.95, 2.75],
    brick_dark: [1.2, 1.7, 2.2],
    concrete_slip: [1.25, 1.24, 1.22],
    concrete_funnel: [1.2, 1.2, 1.2],
    brick_alex: [1.3, 2.0, 2.55],
    brick_byz: [1.2, 1.8, 2.35],
    brick_byz_dark: [0.85, 1.4, 2.0],
    roof_umber: [0.85, 1, 1.1],
    copper_alex: [1.1, 1, 1.03],
    copper_byz: [1.05, 1.03, 1.03],
    granite_alex: [1.08, 1.1, 0.98],
    granite_steps: [1.2, 1.2, 1.08],
    granite_rose: [1.45, 1.66, 1.62],
    brick_veturi: [0.86, 1.08, 1.2],
    torni: [1.7, 1.7, 1.74]
  },
  TONE1 = {
    'vapriikki brick_red': [1.15, 1.65, 2.05],
    'chimney brick_red': [1.1, 1.7, 2.2],
    'vapriikki frame_pink': [0.72, 0.62, 0.6],
    'station brick_station': [0.66, 1.18, 1.6]
  }
// Both the centre and the districts switch models when the window bars become thinner than a pixel.
export function landmarkRange() {
  if (QUAL.low) return 60
  const height = innerHeight * Math.min(devicePixelRatio, QUAL.pr)
  return Math.max(75, Math.min(150, height * 0.09)) * DISTANCE.landmarks
}
const KEEP = QUAL.low ? 260 : 1200
const PX = QUAL.low ? [512, 256, 256] : [1024, 1024, 512] // colour, normal, occlusion + roughness

const surface = {
  uniforms: {
    tLC: { value: null },
    tLN: { value: null },
    tLA: { value: null },
    uFl: { value: 1 },
    uPx: { value: 0.0015 }
  },
  vd: 'attribute vec4 aK,aA,aB; varying vec2 vU; varying vec3 vK; varying float vH; flat varying vec4 vA,vB; flat varying float vF;',
  vb: 'vU=uv; vK=aK.rgb; vF=aK.a; vA=aA; vB=aB; vH=position.y;',
  fd:
    `uniform highp sampler2DArray tLC,tLN,tLA; uniform float uFl,uPx; varying vec2 vU; varying vec3 vK; varying float vH; flat varying vec4 vA,vB; flat varying float vF; float gG=0.; vec3 gQ=vec3(0.);
 const vec3 SHOPS_[5]=vec3[5](vec3(366.6,.8,7.),vec3(375.6,-.6,3.),vec3(393.5,-3.4,3.),vec3(192.,57.4,7.),vec3(186.8,64.7,7.)); // signs on the houses of icons3d.js: an optician, two places to eat, an optician
` +
    SHOPROOM +
    graniteGLSL,
  post: '\n' + SKYPANE,
  fm: `
 float kd=mod(vB.z,8.),gl=0.,ao=1.; vec3 N=gN,col=vA.rgb*vA.rgb*2.,em=vec3(0.); gR=vA.a; gM=floor(vB.z*.125)/15.;
 float dist=length(vW-cameraPosition),wl_=1.-smoothstep(.25,.6,abs(N.y));
 float big=texture2D(tW,vec2(dot(vW.xz,vec2(.021,.019)),vW.y*.012)).a, fin=texture2D(tW,vec2(dot(vW.xz,vec2(.31,.29)),vW.y*.045)).a;
 if(kd<1.5){ ao=vK.r;
  if(vB.w==201.||vB.w==202.){
    dressedStone(vB.w==201.,col,N,gR);
  } else if(kd<.5){ float tl=vB.y/25.; vec3 q=vec3(vU.x/tl,-vU.y/tl,vB.x),tc=texture(tLC,q).rgb; if(vB.x==11.) tc*=mix(vec3(1.),textureLod(tLC,q,12.).rgb/max(textureLod(tLC,q,6.).rgb,.02),.75); col*=tc; vec2 ar=texture(tLA,q).rg; ao*=ar.r; gR=max(gR*ar.g,vB.x==1.?.72:.34);
   vec2 nn=(texture(tLN,q).xy*2.-1.)*(1.-smoothstep(60.,260.,dist)*.7);
   vec3 p0=dFdx(vW),p1=dFdy(vW); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 a1=cross(p1,N),a0=cross(N,p0),T=a1*s0.x+a0*s1.x,B=a1*s0.y+a0*s1.y; float dt=max(dot(T,T),dot(B,B)); if(dt>0.) N=normalize(N+(T*nn.x+B*nn.y)*inversesqrt(dt)); }
#ifdef PHOTO
  if(kd<.5&&vB.w>30.5&&vB.w<32.5&&gN.y>.6){ // path and lawn on the quay slabs: stone dust and grass as on the ground beside them, a ragged edge between
   vec2 p=vW.xz; vec4 o=ortho(p); vec3 m_=macro(p*.027),dust=LM[L_GRAVEL]*mix(vec3(1.),pd(p*1.9,L_GRAVEL).rgb/LM[L_GRAVEL],.26)*mix(vec3(1.),pd(p*1.3,L_ASPHALT).rgb/LM[L_ASPHALT],.45)*vec3(.56,.52,.51)*(.8+.4*m_.r),gs=pd(p,L_LAWN).rgb*vec3(1.288,1.15,1.15)*(.80+.40*texture2D(tW,p*.0117+.3).a),kp3_=vec3(smoothstep(14.,0.,max(abs(p.x-140.)-80.,abs(p.y+90.)-150.))); dust*=1.+.72*kp3_; { const vec3 W3=vec3(.3,.59,.11); float pt=dot(o.rgb,W3)/max(dot(orthoL(p,o.rgb,7.),W3),.004); vec3 og=mix(vec3(.118,.180,.044),vec3(.142,.200,.036),kp3_)*clamp(.45*pt+.55*dot(o.rgb,W3)/.075,.72,1.3),hi=clamp(gs/max(LM[L_LAWN]*1.15,.004),.3,2.4); hi=mix(vec3(dot(hi,W3)),hi,.6); gs=mix(gs,mix(o.rgb,og,.85)*mix(vec3(1.),hi,smoothstep(60.,8.,dist)*uOk.z),.87*min(o.w,1.)); float nw_=pn(p,L_LAWN).w; gs*=.79*mix(1.,nw_,.6*smoothstep(60.,8.,dist)*uOk.z)*(1.-.45*(1.-smoothstep(.76,.95,nw_))); } /* the same lawn as the ground beside the slab (materials.js) */ float n=(texture2D(tW,p*.47).b-.5)*.5+(texture2D(tW,p*1.3).b-.5)*.45,lw=vK.g; vec2 px_=dFdx(p),py_=dFdy(p); float lx_=dFdx(lw),ly_=dFdy(lw),dt_=px_.x*py_.y-px_.y*py_.x,gw_=length(vec2(py_.y*lx_-px_.y*ly_,px_.x*ly_-py_.x*lx_))/max(abs(dt_),1e-9),d_=gw_>.02?(lw-.5)/gw_:(lw-.5)*20.,aw_=max(length(px_),length(py_))*.7+.012; // metres from the smooth line between path and lawn (lawnEdge below): a narrow row of stones lies on it
   lw=smoothstep(-aw_,aw_,d_-.07+n*.05); col=mix(dust,gs,lw); float eg_=smoothstep(.075+aw_,.075-aw_,abs(d_))*min(1.,.15/aw_); col=mix(col,LM[L_GRAVEL]*(1.05+.5*n)*vec3(1.02,1.,.97),eg_*.85); lw*=1.-eg_; N=normalize(gN+vec3(pn(p*mix(1.9,1.,step(.5,lw)),lw>.5?L_LAWN:L_GRAVEL).xy,0.).xzy*.4/(1.+dist*.05)); gR=.92; ao=1.; }
#endif
  // weather: large soft patches, darker foot of the wall, thin rain streaks
  // window bars narrower than a pixel break up into dashes, so they lose contrast against the pane instead
  if(kd>.5&&abs(vB.w-41.)<.5) col=mix(vec3(.05,.055,.06),col,clamp(.045/(dist*uPx),.3,1.));
  float gr=vB.w/100.;
  if(vB.w>=201.&&vB.w<=204.){
    gr=1.;
    if(vB.w==203.){col*=.72+.44*big;gR=max(gR,.66);}
    if(vB.w==204.) oakGrain(col,N,gR);
  } if(kd<.5&&vB.w>240.){ gr=1.; float pt=textureLod(tW,vec2(dot(vW.xz,vec2(1.7,1.3)),vW.y*.16),log2(1.+dist*.05)).a+.35*(textureLod(tW,vec2(dot(vW.xz,vec2(4.3,3.1)),vW.y*1.3),log2(1.+dist*.12)).a-.5); pt=smoothstep(.22,.85,vK.g*.75+(pt-.5)*1.1+.18); col=mix(vec3(.030,.043,.036)*(.6+.8*dot(col,vec3(1.))),col,pt); gR=mix(.46,.85,pt); } // bronze: dark metal under light green patina (green channel of the vertex colour)
  col*=1.+gr*(-.16+.30*big); col*=1.-wl_*.17*gr*smoothstep(.42,.75,fin); col*=mix(1.,mix(1.-.36*gr,1.,smoothstep(-.3,1.8,vH+big*.9)),wl_);
 } else if(kd<2.5){ // window: a painted room behind the pane
  vec2 q=vec2(vU.x*.125,clamp(1.-vU.y,.004,.996)*.5); vec3 rm=texture(tLC,vec3(q,vB.x)).rgb; float dy_=step(60.,vB.w)*(1.-uNight),on=step(.55,vK.g)*max(uNight,dy_*.62); gl=1.; // shops (rooms in icons3d.js) burn their lamps by day too
 
  col=rm*vK.r*.55; em=texture(tLC,vec3(q.x,q.y+.5,vB.x)).rgb*mix(vec3(1.,.66,.34),vec3(1.,.82,.62),step(.9,vK.g))*on*(.12+.34*vK.r)*mix(vec3(1.),rm*rm*2.6+.12,dy_); if(vB.w>=60.&&dist<130.){ // shops: a deep room with goods, to be seen into by day as well
   vec3 T_=vec3(N.z,0.,-N.x); vec2 dx_=dFdx(vU),dy2=dFdy(vU); float sx_=dot(dFdx(vW),T_),sy_=dot(dFdy(vW),T_),w_=length(vec2(sx_,sy_))/max(length(vec2(dx_.x,dy2.x)),1e-6),h_=length(vec2(dFdx(vW.y),dFdy(vW.y)))/max(length(vec2(dx_.y,dy2.y)),1e-6),sg_=sx_*dx_.x+sy_*dy2.x<0.?-1.:1.; vec3 V_=cameraPosition-vW; vec2 pr_=vec2(dot(V_,T_)*sg_,V_.y)/max(dot(V_,N),.03*dist); float le_,k_=smoothstep(130.,95.,dist),px_=length(vec2(dFdx(vW.y),dFdy(vW.y)))+length(vec2(sx_,sy_));
   int sk_=0; for(int i=0;i<5;i++){ vec3 e_=SHOPS_[i]; if(distance(vW.xz,e_.xy)<4.4) sk_=int(e_.z); } vec3 rc=shop_(vec2((fract(vU.x)-.5)*w_,vU.y*h_),vec2(w_,h_),pr_,fract(vK.r*17.3+floor(vU.x)*.37),px_,sk_,le_),lc_=mix(vec3(1.,.84,.62),vec3(1.,.95,.86),step(.75,vK.r)); em=mix(em,em*.35*uNight+lc_*(rc*mix(.40,.50*on+.04,uNight)+le_*mix(.9,2.2*on+.1,uNight)),k_); col*=1.-.7*k_; }
  float c=floor(vU.x); N=normalize(N+vec3(h1(c+vK.r*7.)-.5,h1(c*1.7+vK.r*3.)-.5,h1(c*2.3+vK.g*5.)-.5)*.016);
 } else if(kd<3.5){ // curtain glass, some bays lit
  vec2 c=vec2(vU.x/2.6,abs(vU.y)/3.3),i=floor(c); float r=h2(i+.5); gl=1.; float f=smoothstep(.9,.25,max(fwidth(c.x),fwidth(c.y)));
  col+=vec3(.012,.016,.018)*r; em=vec3(1.,.74,.44)*uNight*vB.w*.02*mix(.18,smoothstep(.45,1.,r)*(.3+.7*fract(c.y)),f)*.8; N=normalize(N+vec3(h2(i)-.5,0.,h2(i+7.)-.5)*.012);
 } else if(kd<4.5){ em=col*uNight*vB.w*.02*2.;
 } else { gl=1.; em=mix(vec3(1.),col,.35)*vec3(1.,.80,.50)*uNight*vK.g*.42; } // pale mill glass of icons3d.js, green channel: how bright the room is at night
 if(vB.w==205.) cathedralGlass(col,N,em);
 // Diffuse bounce from the granite landing into the recessed west portal.
 if(vB.w==202.||vB.w==204.) {
   float reach=1.-smoothstep(1.05,2.5,distance(vW.xz,vec2(368.358,-442.795)));
   em+=col*vec3(.115,.101,.084)*reach*(1.-smoothstep(4.5,6.,vH))*(1.-uNight);
 }
 if(gl>.5){ gM=.22; col+=vec3(.11,.14,.16)*.07; gG=1.; vec2 w_=texture2D(tW,vec2(dot(vW.xz,vec2(.61,.79)),vW.y)*.21+vA.rg*3.).rg-.5; N=normalize(N+vec3(w_.x,w_.y*.8,w_.x)*.05/(1.+dist*.004)); }
 // floodlights from the ground
 if(vF>0.&&uFl>.5&&uNight>.01){ vec3 g_=normalize(vec3(vWN.x,min(vWN.y,0.),vWN.z)+1e-5),l_=normalize(vec3(g_.x,-(.8+min(max(vH,0.)*.12,1.6)),g_.z)); float a=smoothstep(.5,-.05,vWN.y)*exp(-max(vH-2.,0.)*vK.b*.05)*clamp(dot(N,l_)/max(dot(g_,l_),.2),0.,2.1);
  a*=mix(1.,.62+.6*cos(dot(vW.xz,vec2(-g_.z,g_.x))*1.05),.85*exp(-max(vH,0.)*.10)); em+=col*vec3(1.,.74,.44)*a*vF*uNight*1.45*(1.-gl*.8); }
 // snow, rain
 float sn=texture2D(tW,vW.xz*.021).a; vec3 snowC=vec3(.86,.9,.96)*(.93+.1*texture2D(tW,vW.xz*.4).b); float sa=uSnow*smoothstep(.35,.62,vWN.y+(fin-.5)*.12)*(gl>.5?.8:.93);
 col*=mix(.6,1.,ao)*(1.-.22*uWet*(1.-gl)*(1.-uSnow)); gR=mix(gR,min(gR,.42),uWet*.6*smoothstep(.2,.7,vWN.y)); col=mix(col,snowC*mix(.7,1.,ao),sa); gR=mix(gR,.75,sa); gM*=1.-sa; N=normalize(mix(N,vWN,sa*.8)); em*=1.-sa;
 { float k_=smoothstep(60.,700.,dist)*(1.-gl)*(1.-uSnow*.5),l_=dot(col,vec3(.3,.59,.11)),r_=max(0.,col.r-max(col.g,col.b)*1.1); col=mix(col,mix(vec3(l_),col,.80)*mix(1.,.76,smoothstep(.22,.55,l_))*(1.-.9*r_),k_); } // brick is the first colour that the air takes back
 diffuseColor.rgb=col; gN=N; gE=em+col*(1.-gl)*lampL(vW+vWN*2.,vH);`
}

const NEAR = 350 // metres: these are there when the start page opens, the others follow
const json = (n) =>
  fetch(BASE + n).then((r) => {
    if (!r.ok) throw new Error(n)
    return r.json()
  })
const inRing = (p, x, z) => {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c
  return c
}

export class Landmarks {
  constructor(renderer, scene, camera, W) {
    Object.assign(this, {
      r: renderer,
      scene,
      camera,
      W,
      items: [],
      jobs: new Lane(1),
      layers: new Map(),
      state: 'waiting',
      pending: 0,
      uploads: 0,
      sets: Object.fromEntries([...SETS, 'interior'].map((n, i) => [n, i]))
    })
    this.group = new THREE.Group()
    this.group.name = 'landmarks'
    scene.add(this.group)
  }
  // Call once the world is playable. Never throws.
  async start(pos) {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    pos = DISTANCE.focus ?? pos
    const near = (l) => Math.hypot(l.origin[0] - pos.x, l.origin[2] - pos.z) - l.radius
    try {
      const [idx, mats] = await Promise.all([json('index.json'), json('materials.json')])
      this.mats = mats
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js')
      ])
      try {
        MeshoptDecoder.useWorkers(1)
      } catch {}
      await MeshoptDecoder.ready
      this.gl = packedModels(new GLTFLoader())
      this.gl.setMeshoptDecoder(MeshoptDecoder)
      this.material()
      this.signs = new Signs(this.r, this.scene)
      recolour(this.W)
      const list = idx.landmarks.concat(ICONS).sort((a, b) => near(a) - near(b))
      let i = 0
      const run = async () => {
        while (i < list.length) {
          const l = list[i++]
          if (near(l) > NEAR) await opened
          try {
            await this.add(l, near(l) < KEEP)
          } catch (e) {
            ;(this.failed ||= []).push(l.name + ': ' + e.message)
          }
        }
      }
      await Promise.all([run(), run()])
      this.state = this.items.length ? 'ready' : 'none'
    } catch (e) {
      this.state = 'none'
      this.error = e.message
    }
  }
  material() {
    this.arr = PX.map((px, i) => new Tex(this.r, px, px, INT + 1, { srgb: !i, an: QUAL.low ? 4 : 8, wrap: true }))
    ;['tLC', 'tLN', 'tLA'].forEach((k, i) => (surface.uniforms[k].value = this.arr[i].tex))
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), surface, 'landmark')
    this.mat.shadowSide = THREE.DoubleSide
  }
  // ---- textures: read, resized and packed in the workers of texgpu.js
  layer(n) {
    if (this.layers.has(n)) return this.layers.get(n)
    const src = async (f, neutral) => {
      try {
        return await grab(
          (/^(rubble|shingle)_/.test(f) ? BASE.replace('citymodel', 'landmarks2') : BASE) + 'tex/' + f + '.webp'
        )
      } catch {
        return new ImageData(new Uint8ClampedArray([...neutral, 255]), 1, 1)
      }
    }
    const put = async (a, l, s, o) => {
        try {
          await this.arr[a].fill(l, await Promise.all(s), { p: 2, ...o }, this.jobs)
        } catch (e) {
          this.error = e.message
        }
        this.uploads++
      },
      l = SETS.indexOf(n)
    const p =
      n === 'interior'
        ? put(0, INT, [src('interior_c', [70, 75, 78]), src('interior_e', [225, 215, 190])], { stack: true })
        : Promise.all([
            put(0, l, [src(n + '_c', [205, 200, 192])]),
            put(1, l, [src(n + '_n', [128, 128, 255])], { mix: 0xdc10 }),
            put(2, l, [src(n + '_arm', [255, 230, 0])], { mix: 0xdc10 })
          ])
    this.layers.set(n, p)
    return p
  }
  job(fn) {
    return new Promise((res) =>
      this.jobs.push(() => {
        try {
          fn()
        } catch (e) {
          this.error = e.message
        }
        res()
      })
    )
  }
  // ---- one building
  async add(l, both) {
    const g = l.make ? null : await this.gl.loadAsync(BASE + l.file),
      it = { ...l, lod: [null, null], cur: -1 }
    it.y = l.make ? l.origin[1] : this.lift(it)
    it.g = l.make ? await this.own(it, both) : await this.build(g, it, both)
    await Promise.all([...it.sets].map((n) => this.layer(n)))
    await this.compiled()
    const old = await this.old(it)
    await prime(this.r, it.g.filter(Boolean), this.jobs)
    await this.job(() => {
      this.show(it, it.g)
      old()
    })
    it.g = null
    this.items.push(it)
  }
  // The model stands at its surveyed height. Only a real mismatch with the ground in the game moves it.
  lift(l) {
    const h = []
    for (const r of l.footprint) for (const [x, z] of r) h.push(this.W.height(x, z))
    h.sort((a, b) => a - b)
    const m = h[h.length >> 1] - l.ground
    l.dy = m
    return l.origin[1] + (Math.abs(m) > 1.3 ? m : 0)
  }
  // a house made from numbers (icons3d.js)
  async own(it, both) {
    const out = [null, null]
    it.sets ||= new Set()
    for (const k of both ? [1, 0] : [1]) {
      const h = new House(it.origin, k, SETS)
      it.make(h)
      out[k] = h.geo(it.flood)
      h.sets.forEach((s) => it.sets.add(s))
      await pause()
    }
    return out
  }
  async build(g, it, both) {
    g.scene.updateMatrixWorld(true)
    const out = [null, null],
      sets = (it.sets ||= new Set()),
      fl = FLOOD[it.name],
      fa = fl ? fl[0] * 255 : 0,
      fb = fl ? (20 / fl[1]) * 255 : 0
    const cathedral = it.name === 'cathedral' ? await import('./churchexterior.js') : null
    let t0 = performance.now()
    for (const k of both ? [1, 0] : [1]) {
      const root = g.scene.getObjectByName(it.name + '_lod' + k),
        ms = []
      if (!root) continue
      root.traverse((o) => o.isMesh && o.material.name !== 'rv_bronze' && ms.push(o)) // rv_bronze: the old statues of hameensilta.glb, now 'patsaat'
      // Additional joinery shares the landmark's interleaved buffers and
      // texture arrays at both distances, including its shadow pass.
      let detail = null
      if (cathedral) {
        const h = new House(it.origin, k, SETS)
        cathedral.exterior(h)
        detail = h.geo(null, cathedral.finishes)
        h.sets.forEach((s) => sets.add(s))
        await pause()
      }
      let nv = detail?.attributes.position.count || 0,
        ni = detail?.index.count || 0
      for (const m of ms) {
        nv += m.geometry.attributes.position.count
        ni += m.geometry.index.count
      }
      const F = new Float32Array(nv * 5),
        B = new Uint8Array(nv * 12),
        I8 = new Int8Array(nv * 4),
        I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
      let v0 = 0,
        i0 = 0
      for (const m of ms) {
        const a = m.geometry.attributes,
          d = this.mats[m.material.name] || { col: [0.5, 0.5, 0.5], ro: 0.8, met: 0, tile: 1 },
          e = m.matrixWorld.elements,
          tn = TONE1[it.name + ' ' + m.material.name] || TONE[m.material.name] || [1, 1, 1],
          n = a.position.count,
          ix = m.geometry.index.array
        const at = (q) =>
            q.isInterleavedBufferAttribute ? [q.data.array, q.data.stride, q.offset, q] : [q.array, q.itemSize, 0, q],
          [P, ps, po, pq] = at(a.position),
          [Q, qs, qo, qq] = at(a.normal),
          [T, ts, to] = at(a.uv),
          C = a.color && at(a.color)
        const pk = pq.normalized ? 1 / (2 ** (P.BYTES_PER_ELEMENT * 8 - 1) - 1) : 1,
          nk = qq.normalized && Q.BYTES_PER_ELEMENT === 1 ? 1 : qq.normalized ? 127 / 32767 : 127,
          ck = C && C[0].BYTES_PER_ELEMENT === 1 ? 1 : 1 / 257
        const override = cathedral?.finishes[m.material.name]
        const kind = override
          ? (override.k ?? (override.t ? 0 : 1))
          : d.glass
            ? 2
            : m.material.name.startsWith('glass_') && d.em
              ? 3
              : d.em
                ? 4
                : d.tex && SETS.includes(d.tex)
                  ? 0
                  : 1
        if (kind === 0) sets.add(override?.t ?? d.tex)
        if (kind === 2) sets.add('interior')
        const A = [
          ...(override?.c ?? d.col).map((c, i) =>
            Math.round(Math.sqrt(Math.min(1, c * (override ? 1 : tn[i]) * 0.5)) * 255)
          ),
          Math.round((override?.r ?? d.ro) * 255),
          kind === 2 ? INT : kind ? 0 : SETS.indexOf(override?.t ?? d.tex),
          Math.min(255, Math.round((override?.m ?? d.tile) * 25)),
          kind + 8 * Math.round((d.met || 0) * 15),
          override?.tag ??
            (kind > 2
              ? Math.min(255, d.em * 50)
              : kind === 1 && k === 0 && m.material.name.startsWith('frame_')
                ? 41
                : Math.round((kind ? 0.4 : (d.gr ?? 1)) * 100))
        ]
        for (let i = 0; i < n; i++) {
          const o = (v0 + i) * 5,
            b = (v0 + i) * 12,
            w = (v0 + i) * 4,
            p = i * ps + po,
            q = i * qs + qo,
            t = i * ts + to,
            x = P[p] * pk,
            y = P[p + 1] * pk,
            z = P[p + 2] * pk
          F[o] = e[0] * x + e[4] * y + e[8] * z + e[12] - it.origin[0]
          F[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] - it.origin[1]
          F[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] - it.origin[2]
          F[o + 3] = T[t]
          F[o + 4] = T[t + 1]
          I8[w] = Q[q] * nk
          I8[w + 1] = Q[q + 1] * nk
          I8[w + 2] = Q[q + 2] * nk
          const c = C ? i * C[1] + C[2] : 0
          B[b] = C ? C[0][c] * ck : 255
          B[b + 1] = C ? C[0][c + 1] * ck : 255
          B[b + 2] = fb
          B[b + 3] = fa
          for (let j = 0; j < 8; j++) B[b + 4 + j] = A[j]
        }
        if (cathedral && m.material.name === 'frame_brown') {
          // Remove only triangles superseded by the radial glazing bars.
          const centre = (a, b, c, axis) => it.origin[axis] + (F[a + axis] + F[b + axis] + F[c + axis]) / 3
          for (let i = 0; i < ix.length; i += 3) {
            const a = (v0 + ix[i]) * 5,
              b = (v0 + ix[i + 1]) * 5,
              c = (v0 + ix[i + 2]) * 5
            if (cathedral.removeFrame(centre(a, b, c, 0), centre(a, b, c, 1), centre(a, b, c, 2))) continue
            for (let j = 0; j < 3; j++) I[i0++] = v0 + ix[i + j]
          }
        } else {
          for (let i = 0; i < ix.length; i++) I[i0 + i] = ix[i] + v0
          i0 += ix.length
        }
        v0 += n
        if (performance.now() - t0 > 4) {
          await pause()
          t0 = performance.now()
        }
      }
      if (detail) {
        const a = detail.attributes
        F.set(a.position.data.array, 5 * v0)
        B.set(a.aK.data.array, 12 * v0)
        I8.set(a.normal.array, 4 * v0)
        for (let i = v0; i < nv; i++) {
          B[i * 12 + 2] = fb
          B[i * 12 + 3] = fa
        }
        for (const v of detail.index.array) I[i0++] = v + v0
      }
      if (it.name === 'quays') await lawnEdge(F, B, I, it.origin, this.W)
      const geo = new THREE.BufferGeometry(),
        ff = new THREE.InterleavedBuffer(F, 5),
        u8 = new THREE.InterleavedBuffer(B, 12)
      geo.setAttribute('position', new THREE.InterleavedBufferAttribute(ff, 3, 0))
      geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ff, 2, 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(I8, 4, true))
      geo.setAttribute('aK', new THREE.InterleavedBufferAttribute(u8, 4, 0, true))
      geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(u8, 4, 4, true))
      geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(u8, 4, 8))
      geo.setIndex(new THREE.BufferAttribute(i0 === ni ? I : I.subarray(0, i0), 1))
      geo.computeBoundingSphere()
      out[k] = geo
      await pause()
      t0 = performance.now()
    }
    return out
  }
  // compile the shader for the same kind of render target the picture is drawn to, so the first frame with a model does not wait
  compiled() {
    return (this.comp ||= (async () => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(), this.mat),
        rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
      m.receiveShadow = m.castShadow = true
      const o = this.r.getRenderTarget()
      let p
      try {
        this.r.setRenderTarget(rt)
        p = this.r.compileAsync(m, this.camera, this.scene)
      } finally {
        this.r.setRenderTarget(o)
      }
      await Promise.race([p, new Promise((r) => setTimeout(r, 8000))])
      m.geometry.dispose()
      rt.dispose()
    })())
  }
  show(it, g) {
    for (const k of [0, 1])
      if (g[k] && !it.lod[k]) {
        const m = new THREE.Mesh(g[k], this.mat)
        m.name = it.name + k
        m.position.set(it.origin[0], it.y, it.origin[2])
        m.castShadow = m.receiveShadow = true
        m.visible = k === 1
        m.updateMatrix()
        m.matrixAutoUpdate = false
        this.group.add(m)
        it.lod[k] = m
      }
    if (it.name === 'oldchurch' && !it.stepsAdded) {
      // South entrance. Match the nine horizontal faces of oldchurch0 and its upper landing.
      const edge = (d) => [-75.868 - d * 0.1524, 6.462 - d * 0.9883]
      for (let i = 0; i < 9; i++) {
        const [x, z] = edge(i * 0.33),
          [X, Z] = edge(i === 8 ? 3.84 : (i + 1) * 0.33)
        this.W.addDeck([0, 0, 92.912 + i * 0.172, x, z, X, Z, X + 2.273, Z - 0.35, x + 2.273, z - 0.35])
      }
      it.stepsAdded = true
    }
    if (it.cur < 0) it.cur = 1
  }
  // The plain building from the map data gives way only when its model is ready. A world build that already leaves it out has nothing to remove.
  async old(l) {
    const ring = l.footprint,
      x0 = l.min[0] - 2,
      x1 = l.max[0] + 2,
      z0 = l.min[2] - 2,
      z1 = l.max[2] + 2,
      todo = []
    let t0 = performance.now(),
      n = 0
    try {
      for (const c of this.W.chunks || []) {
        const g = c.geometry,
          b = g.boundingSphere,
          D = g.attributes.aD,
          N = g.attributes.normal,
          P = g.attributes.position
        if (
          !b ||
          !D ||
          !N ||
          !g.index ||
          b.center.x + b.radius < x0 ||
          b.center.x - b.radius > x1 ||
          b.center.z + b.radius < z0 ||
          b.center.z - b.radius > z1
        )
          continue
        const I = g.index.array,
          at = (q) =>
            q.isInterleavedBufferAttribute ? [q.data.array, q.data.stride, q.offset] : [q.array, q.itemSize, 0],
          [F, fs, fo] = at(P),
          [S, ss, so2] = at(D),
          so = so2 + 2,
          [M, ns, no] = at(N),
          kill = []
        for (let i = 0; i < I.length; i += 3) {
          if (!(i & 4095) && performance.now() - t0 > 4) {
            await pause()
            t0 = performance.now()
          }
          const a = I[i],
            st = S[a * ss + so]
          if (st > 7 && st < 19.5 && !(l.icon && F[a * fs + fo + 1] > l.ground + 7)) continue
          const q = I[i + 1],
            r = I[i + 2]
          if (
            l.keep &&
            [a, q, r].every((v) => Math.hypot(F[v * fs + fo] - l.keep[0], F[v * fs + fo + 2] - l.keep[1]) < l.keep[2])
          )
            continue
          const k = 0.3 / 127,
            x = (F[a * fs + fo] + F[q * fs + fo] + F[r * fs + fo]) / 3 - M[a * ns + no] * k
          if (x < x0 || x > x1) continue
          const z = (F[a * fs + fo + 2] + F[q * fs + fo + 2] + F[r * fs + fo + 2]) / 3 - M[a * ns + no + 2] * k
          if (z > z0 && z < z1 && ring.some((p) => inRing(p, x, z))) kill.push(i)
        }
        if (kill.length) {
          todo.push([g.index, kill])
          n += kill.length
        }
      }
    } catch (e) {
      this.error = 'old: ' + e.message
    }
    l.cut = n
    const own = this.W.chunks?.[this.W.meta?.landmarks?.find((q) => q.name === l.name)?.mesh]
    if (own) l.own = true // newer world builds keep each replaced building in a mesh of its own
    return () => {
      if (l.dig) this.dig(l)
      if (own) own.visible = false
      for (const [ix, kill] of todo) {
        let s = -1,
          e = -1
        for (const i of kill) {
          ix.array[i + 1] = ix.array[i + 2] = ix.array[i]
          if (i !== e) {
            if (s >= 0) ix.addUpdateRange(s, e - s)
            s = i
          }
          e = i + 3
        }
        ix.addUpdateRange(s, e - s)
        ix.needsUpdate = true
      }
    }
  }
  // The 4 m ground grid cuts through stands and raised decks: lower the drawn ground below them to the planes in l.dig (W.height stays, the outline is solid).
  dig(l) {
    const all = l.dig.flatMap((q) => q.ring),
      X = all.map((p) => p[0]),
      Z = all.map((p) => p[1]),
      x0 = Math.min(...X),
      x1 = Math.max(...X),
      z0 = Math.min(...Z),
      z1 = Math.max(...Z)
    for (const o of this.scene.children) {
      const { x: ox, z: oz } = o.position
      if (!o.isLOD || ox + 140 < x0 || ox - 140 > x1 || oz + 140 < z0 || oz - 140 > z1) continue
      for (const { object: m } of o.levels) {
        const a = m.geometry.attributes.position,
          A = a.array
        let hit = false
        for (let i = 0; i < A.length; i += 3) {
          const x = A[i] + ox,
            z = A[i + 2] + oz
          if (x < x0 || x > x1 || z < z0 || z > z1) continue
          for (const {
            y: [p, q, r],
            ring
          } of l.dig) {
            const y = p * x + q * z + r
            if (A[i + 1] > y && inRing(ring, x, z)) {
              A[i + 1] = y
              hit = true
            }
          }
        }
        if (hit) a.needsUpdate = true
      }
    }
    for (const m of this.W.lids || []) {
      // the finer ground beside walls too
      const { center: c, radius: R } = m.geometry.boundingSphere,
        a = m.geometry.attributes.position,
        A = a.array
      if (c.x + R < x0 || c.x - R > x1 || c.z + R < z0 || c.z - R > z1) continue
      let hit = false
      for (const v of m.geometry.index.array) {
        const i = v * 3,
          x = A[i],
          z = A[i + 2]
        if (x < x0 || x > x1 || z < z0 || z > z1) continue
        for (const {
          y: [p, q, r],
          ring
        } of l.dig) {
          const y = p * x + q * z + r
          if (A[i + 1] > y && inRing(ring, x, z)) {
            A[i + 1] = y
            hit = true
          }
        }
      }
      if (hit) a.needsUpdate = true
    }
  }
  // A camera move can start a detailed model fetch after the initial
  // loading pass, before any work for it appears in the upload queue.
  get idle() {
    return this.state === 'none' || (this.state === 'ready' && !this.pending && !this.jobs.length)
  }
  async detail(it) {
    this.pending++
    try {
      const g = it.make ? null : await this.gl.loadAsync(BASE + it.file),
        o = it.make ? await this.own(it, true) : await this.build(g, it, true)
      o[1] = null
      await prime(this.r, o.filter(Boolean), this.jobs)
      await this.job(() => this.show(it, o))
    } catch {
      it.req = false
      it.wait = performance.now() + 20000
    } finally {
      this.pending--
    }
  }
  // Once per frame: choose the level of detail.
  update(pos) {
    pos = DISTANCE.focus ?? pos
    const NEAR = landmarkRange()
    surface.uniforms.uPx.value = (2 * Math.tan(this.camera.fov * 0.00873)) / (this.r.hpx || this.r.domElement.height) // metres per pixel at one metre
    for (const it of this.items) {
      const d = Math.hypot(it.origin[0] - pos.x, it.origin[2] - pos.z, Math.max(0, pos.y - it.max[1])) - it.radius
      if (d < KEEP && !it.lod[0] && !it.req && !(it.wait > performance.now())) {
        it.req = true
        this.detail(it)
      }
      const k = it.lod[0] && (d < NEAR * (it.cur ? 1 : 1.1) || !it.lod[1]) ? 0 : 1
      if (k !== it.cur && it.lod[k]) {
        if (it.lod[it.cur]) it.lod[it.cur].visible = false
        it.lod[k].visible = true
        it.cur = k
      }
    }
  }
}
