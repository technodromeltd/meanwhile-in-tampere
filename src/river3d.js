import * as THREE from 'three'
import { bridgeEnd } from './bridgeend.js'
import { U, patch } from './shared.js'
import { QUAL } from './quality.js'
import { WAT } from './water.js'
import { pause } from './gpuq.js'
import { bankMap, riverSteam, riverStones } from './riverwinter.js'
import { nightShade } from './nightshade.js'
// Tammerkoski: granite bridges, dams with falling water, quay walls. Uses the loader, material and level of detail
// of the landmarks. Files: public/photo/river (made by tools/acquire/river). Without them the plain world stays.
// a world attribute may have its own buffer or share one: [what to update, numbers, step, start]
const raw = (a) =>
  a.isInterleavedBufferAttribute ? [a.data, a.data.array, a.data.stride, a.offset] : [a, a.array, a.itemSize, 0]
const DIR = import.meta.env.BASE_URL + 'photo/river/',
  UP = new THREE.Vector3(0, 1, 0)
const inside = (p, x, z) => {
  let c = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c
  return c
}

// ---- thin ironwork: drawn as distances to lines, so it stays smooth from any distance
const railMat = () =>
  patch(
    new THREE.MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true
    }),
    {
      vd: 'attribute float aR; varying vec2 vU; flat varying float vR;',
      vb: 'vU=uv; vR=aR;',
      fd: `varying vec2 vU; flat varying float vR;
float ln(float d,float w,float p){ return clamp((w-d)/p+.5,0.,1.)*min(1.,2.*w/p+.02); }`,
      fm: `vec2 p=vU; float px=max(length(vec2(dFdx(p.x),dFdy(p.x))),length(vec2(dFdx(p.y),dFdy(p.y))))*1.1+1e-4,a=0.; vec3 col=vec3(.03,.028,.029); gR=.5; gM=.35;
 if(vR<.5){ // ring with a rosette in every panel, pairs of upright bars between
  float P=1.15,x=(fract(p.x/P)-.5)*P,y=p.y-.555,r=length(vec2(x,y)); a=ln(abs(r-.40),.012,px); float e=P*.5-abs(x);
  a=max(a,ln(abs(e-.085),.008,px)*step(.1,p.y)*step(p.y,1.1)); a=max(a,ln(abs(p.y-.105),.012,px)); a=max(a,ln(abs(p.y-1.09),.012,px));
  if(r<.42){ float an=atan(y,x),s=1.04719755,k=(fract(an/s)-.5)*s; vec2 q=r*vec2(cos(k),sin(k)); a=max(a,ln(abs(length(q-vec2(.262,0.))-.118),.0085,px)); float k2=(fract(an/s+.5)-.5)*s; vec2 w=r*vec2(cos(k2),sin(k2)); a=max(a,ln(abs(w.y),.009+.012*smoothstep(.2,.33,w.x)*smoothstep(.385,.34,w.x),px)*step(w.x,.385)); a=max(a,ln(length(w-vec2(.305,0.)),.026,px)); a=max(a,ln(r,.045+.018*cos(an*6.),px)); }
  col=mix(vec3(.030,.027,.028),vec3(.075,.040,.032),.35*texture2D(tW,vW.xz*.7+vW.y).a); }
 else if(vR<1.5){ float x=abs(fract(p.x/.115)-.5)*.115; a=ln(x,.0075,px)*step(.1,p.y); a=max(a,ln(abs(p.y-.1),.015,px)); col=vec3(.25,.30,.335); gR=.55; gM=.25; } // plain pickets
 else if(vR>2.5){ // 3: dark iron of Koskipuisto, posts with a small knob every two metres, thin upright bars; 4: grey-blue cast posts of Tampella, flat bars, wooden handrail
  float k=vR-3.,x=abs(fract(p.x*.5+.5)-.5)*2.,y=p.y,bs=mix(.105,.125,k),bx=abs(fract(p.x/bs)-.5)*bs,tx=length(vec2(dFdx(p.x),dFdy(p.x)))*1.1+1e-4,ty=length(vec2(dFdx(y),dFdy(y)))*1.1+1e-4;
  float b=ln(bx,mix(.0075,y>.80?.008:.017,k),tx)*step(.11,y)*step(y,.99),h=ln(abs(y-1.),mix(.020,.042,k),ty),q=max(ln(abs(y-.12),mix(.013,.017,k),ty),k*ln(abs(y-.80),.010,ty)); float pr=mix(y<1.06?.036:.02+.030*smoothstep(1.10,1.18,y)*smoothstep(1.33,1.20,y),y<1.05?.062:.045+.027*smoothstep(1.12,1.20,y)*smoothstep(1.36,1.22,y),k)*smoothstep(mix(1.33,1.37,k),mix(1.27,1.29,k),y); float o=ln(x,pr,tx)*step(1e-3,pr);
  a=max(max(b,q),max(h,o)); col=mix(vec3(.024,.025,.027),vec3(.135,.175,.20),k); if(h>max(o,.5)) col=mix(vec3(.060,.054,.048),vec3(.115,.070,.045),k); gR=.5; gM=.2; }
 else { // wire mesh with thousands of padlocks
  vec2 g=vec2(p.x+p.y,p.x-p.y)/.055; vec2 w=abs(fract(g)-.5)*.055; a=max(ln(w.x,.0016,px),ln(w.y,.0016,px))*.8; col=vec3(.24,.27,.30);
  vec2 c=vec2(p.x/.062,p.y/.075); c.x+=.5*step(1.,mod(floor(c.y),2.)); vec2 i=floor(c),f=(fract(c)-.5)*vec2(.062,.075); float den=smoothstep(.02,.2,p.y)*smoothstep(1.62,1.1,p.y)*(.30+.75*texture2D(tW,vec2(p.x*.09,.3)).a); float on=step(1.-den,h2(i+3.));
  f-=vec2(h2(i+9.)-.5,h2(i+5.)-.5)*.02; vec2 b=abs(f-vec2(0.,-.012))-vec2(.017,.013); float k=on*max(ln(max(b.x,b.y)+.013,.013,px),ln(abs(length((f-vec2(0.,.006))*vec2(1.,.8))-.012),.003,px)*step(.0,f.y));
  float q=h2(i+17.); vec3 lc=q<.45?vec3(.50,.37,.13):q<.7?vec3(.45,.46,.47):q<.85?vec3(.05):q<.92?vec3(.42,.05,.04):vec3(.05,.12,.35); col=mix(col,lc*(.6+.6*h2(i+23.)),k); a=max(a,k); gM=.5; gR=.38; }
 col=mix(col,vec3(.5,.53,.57),uSnow*.10); if(a<.012) discard; diffuseColor.rgb=col; diffuseColor.a=a; gE=col*lampL(vW,vR<.5?1.:2.);`
    },
    'riverrail'
  )

// ---- posts and handrails near the eye
const postMat = () =>
  patch(
    new THREE.MeshStandardMaterial(),
    {
      vd: 'attribute vec4 aC; varying vec4 vC;',
      vb: 'vC=aC;',
      fd: 'varying vec4 vC;',
      fm: `float w1=texture2D(tW,vec2((vW.x+vW.z)*.9,vW.y*2.1)).a,w2=texture2D(tW,vec2(vW.x*3.1+vW.y,vW.z*3.1)).b; diffuseColor.rgb=vC.rgb*(.72+.5*w1)*(.9+.2*w2); gR=mix(.44,.72,vC.a)+.15*(w2-.5); gM=.22*(1.-vC.a); float sn=uSnow*smoothstep(.45,.8,gN.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.87),sn); gR=mix(gR,.9,sn); gE=diffuseColor.rgb*lampL(vW,1.);`
    },
    'riverpost'
  )
const PROF = [
    [
      [0.036, 0],
      [0.036, 1.03],
      [0.048, 1.045],
      [0.048, 1.075],
      [0.026, 1.1],
      [0.028, 1.125],
      [0.046, 1.165],
      [0.05, 1.205],
      [0.04, 1.255],
      [0.014, 1.305],
      [0, 1.325]
    ],
    [
      [0.078, 0],
      [0.078, 0.07],
      [0.062, 0.1],
      [0.062, 0.9],
      [0.066, 0.915],
      [0.066, 0.945],
      [0.06, 0.96],
      [0.063, 1.03],
      [0.078, 1.055],
      [0.078, 1.08],
      [0.05, 1.115],
      [0.043, 1.155],
      [0.066, 1.185],
      [0.072, 1.23],
      [0.06, 1.29],
      [0.028, 1.345],
      [0, 1.365]
    ]
  ],
  POST = [
    [0.024, 0.025, 0.027, 0],
    [0.135, 0.175, 0.2, 0]
  ],
  HAND = [
    [0.06, 0.054, 0.048, 0.35],
    [0.115, 0.07, 0.045, 1]
  ]
// ---- quay wall: coursed granite, dark and green at the water, a coping of cut stone, asphalt behind
const wallMat = () =>
  patch(
    new THREE.MeshStandardMaterial(),
    {
      vd: 'attribute vec2 aQ; varying vec2 vU; varying vec2 vQ;',
      vb: 'vU=uv; vQ=aQ;',
      fd: 'varying vec2 vU; varying vec2 vQ;',
      fm: `vec2 q=vU,gx=dFdx(q),gy=dFdy(q); float n1=texture2D(tW,q*.13).a; vec3 c=vec3(.30,.285,.26)*(.75+.5*texture2D(tW,q*.9).b); gR=.85; float up=step(.5,vWN.y),cap=up*step(vQ.x,.46);
#ifdef PHOTO
 if(up>.5&&cap<.5) { c=pdg(vW.xz,L_ASPHALT,dFdx(vW.xz),dFdy(vW.xz)).rgb*1.04; float tq=toriQ(vW.xz); if(tq>.01){ vec4 d,n; tori(vW.xz,dFdx(vW.xz),dFdy(vW.xz),d,n); c=mix(c,d.rgb*mix(1.,n.w,.75)*1.05,tq); gR=mix(gR,d.a,tq); gN=normalize(gN+vec3(n.x,0.,n.y)*.7*tq); } } else { vec4 d=pdg(q,cap>.5?L_CONCRETE:L_GRANITE_ASHLAR,gx,gy),n=png(q,cap>.5?L_CONCRETE:L_GRANITE_ASHLAR,gx,gy); c=d.rgb*mix(1.,n.w,.7)*(cap>.5?vec3(.86,.84,.80):vec3(.92,.90,.86)); gR=d.a; }
#endif
 float jt=smoothstep(.010+length(gx)+length(gy),.004,abs(fract(q.x/1.6)-.5)*1.6)*cap; c*=1.-.45*jt; c*=.82+.36*n1; if(up<.5){ float h=vQ.y+(n1-.5)*.22; c*=mix(vec3(.30,.33,.24),vec3(1.),smoothstep(.12,.55,h)); gR=mix(.38,gR,smoothstep(.1,.5,h)); c=mix(c,c*vec3(.9,.86,.74),smoothstep(1.4,.4,h)*.5); }
 float sn=uSnow*up*(.75+.25*smoothstep(.3,.6,n1)); c=mix(c,vec3(.72,.75,.80),sn); gR=mix(gR,.9,sn); diffuseColor.rgb=c*(1.-.35*uWet*up); gR=mix(gR,.35,uWet*up*.7*(1.-uSnow)); gE=c*lampL(vW,.5);`
    },
    'riverwall'
  )

// ---- falling water. uv: metres along the crest, seconds since the lip; aS: metres fallen, share of the fall, nearness of a gate joint, side edge
const fallMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, forceSinglePass: true, transparent: true }),
    {
      vd: 'attribute vec4 aS; varying vec2 vU; varying vec4 vS;',
      vb: 'vU=uv; vS=aS; transformed+=objectNormal*(sin(uv.x*3.1+uv.y*9.-uTime*7.)*.5+sin(uv.x*7.7-uv.y*14.+uTime*11.)*.5)*.05*aS.y;',
      fd:
        (WAT.on
          ? WAT.def +
            `uniform highp sampler2DArray tFo; float fo_(vec2 u,float f,vec2 a,vec2 b){ float i=floor(f); return mix(textureGrad(tFo,vec3(u,mod(i,WLOOPS)),a,b).r,textureGrad(tFo,vec3(u,mod(i+1.,WLOOPS)),a,b).r,f-i); }`
          : 'float fo_(vec2 u,float f,vec2 a,vec2 b){ return textureGrad(tW,u*.5,a*.5,b*.5).b; }\n#define WLOOPS 32.\n') +
        ' varying vec2 vU; varying vec4 vS;',
      fm: `float t=uTime,d=vS.x,k=vS.y,lf=WLOOPS/32.; vec2 h=vec2(vU.x,vU.y-t),hx=vec2(dFdx(vU.x),dFdx(vU.y)),hy=vec2(dFdy(vU.x),dFdy(vU.y)); float wob=(texture2D(tW,vec2(vU.x*.05,vU.y*.11-t*.11)).a-.5)*.35; h.x+=wob*k;
 vec2 k1=vec2(.43,.36),k2=vec2(1.27,.62),k3=vec2(3.3,.42),k4=vec2(8.5,2.3); float s1=fo_(h*k1,t*12.5*lf,hx*k1,hy*k1),s2=fo_(h*k2+.37,t*12.5*lf,hx*k2,hy*k2),st=textureGrad(tW,h*k3,hx*k3,hy*k3).b,bd=textureGrad(tW,h*k4+.3,hx*k4,hy*k4).b,st2=texture2D(tW,vec2(vU.x*.37,vU.y*.05-t*.02)).a;
 float px=length(vec2(hx.x,hy.x)),far=smoothstep(.03,.35,px),gap=vS.z,foot=smoothstep(.66,.86,k+(s1-.5)*.10); // strands with dark water between them; white where the sheet strikes the sloping foot
 float f=s1*.14+s2*.20+st*.30+bd*.36; f=mix(f,.5,far*.6)+(st2-.5)*.16-gap*.20*(1.-foot); float open=smoothstep(.05,.8,d),cov=smoothstep(.20,.46,f+foot*.25+smoothstep(.5,5.,d)*.10)*open;
 vec3 amber=mix(vec3(.105,.066,.018),vec3(.040,.036,.026),smoothstep(0.,1.1,d))*(.6+.8*st),wh=mix(vec3(.30,.315,.32),vec3(.74,.76,.76),smoothstep(.34,.62,f+.12*(bd-.5))); wh=mix(wh,vec3(.52,.54,.545)+vec3(.30)*smoothstep(.36,.66,f+.25*(bd-.5)),foot); diffuseColor.rgb=mix(amber,wh,max(cov,foot*.92)); float al=smoothstep(.16,.02,d)*smoothstep(-.02,.05,d); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.095,.082,.024)*(.5+st2),al*.6); cov=max(cov,foot);
 vec3 T=normalize(dFdx(vW)*hy.x-dFdy(vW)*hx.x+1e-6); gN=normalize(gN+T*(st-.5)*.9*(1.-far)*cov+T*(s2-.5)*.7*(1.-far)+vec3(0.,(s1-.5)*.7*(1.-far),0.)); gR=mix(.10,.62,cov); gE=diffuseColor.rgb*(lampL(vW,2.)*.8+vec3(.42,.62,1.)*uNight*(.10+.95*cov)*(.35+.9*exp(-(1.-k)*3.2)+.45*exp(-d*.8)));
 diffuseColor.a=smoothstep(0.,.12+.25*k*f,vS.w)*smoothstep(-.06,.04,d+f*.03); if(diffuseColor.a<.01) discard;`
    },
    'riverfall' + (WAT.on ? 1 : 0)
  )

// ---- foam on the river below a fall. aS: metres from the foot, width of the strip, nearness of the sides
const foamMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }),
    {
      vd: 'attribute vec3 aS; varying vec2 vU; varying vec3 vS;',
      vb: 'vU=uv; vS=aS; transformed.y+=.05*exp(-aS.x*.5)*(sin(uv.x*2.3+uTime*5.)+sin(uv.y*3.1-uTime*6.));',
      fd:
        (WAT.on
          ? WAT.def +
            `uniform highp sampler2DArray tFo; float fo_(vec2 u,float f){ float i=floor(f); return mix(texture(tFo,vec3(u,mod(i,WLOOPS))).r,texture(tFo,vec3(u,mod(i+1.,WLOOPS))).r,f-i); }`
          : 'float fo_(vec2 u,float f){ return texture2D(tW,u*.5).b; }\n#define WLOOPS 32.\n') +
        ' varying vec2 vU; varying vec3 vS;',
      fm: `float t=uTime,lf=WLOOPS/32.,d=vS.x/vS.y; vec2 w=(texture2D(tW,vU*.05+t*.01).xy-.5)*1.4,h=vU+w; float a=fo_(vec2(h.x/3.1,(h.y-t*1.7)/5.5),t*12.5*lf)*.6+fo_(vec2(h.x/1.3+.3,(h.y-t*2.1)/2.6),t*12.5*lf)*.4;
 float n=1.-d,c=smoothstep(1.02-n*n*1.05,1.22-n*n*.95,a+.12); c=max(c,smoothstep(1.5,.2,vS.x+a*1.2-.4)); diffuseColor.rgb=mix(vec3(.47,.46,.40),vec3(.58,.59,.58),a)*(.62+.45*a); gR=.7; gN=normalize(vec3((a-.5)*.7,1.,(a-.5)*.5)); diffuseColor.a=clamp(c,0.,1.)*smoothstep(0.,.6,vS.z)*smoothstep(1.,.75,d)*.94; if(diffuseColor.a<.01) discard; gE=diffuseColor.rgb*lampL(vW,0.)*.8;`
    },
    'riverfoam' + (WAT.on ? 1 : 0)
  )

// ---- spray: soft puffs rising from the foot
const sprayMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }),
    {
      vd: 'attribute vec4 aS; varying vec2 vU; varying float vA; varying float vQ;',
      vb: `float q=fract(uTime*aS.y+aS.x); vU=uv; vQ=aS.x; vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); float s=aS.z*(.45+.9*q),r_=aS.x*40.+q*1.2; vec2 c_=vec2(position.x*cos(r_)-position.y*sin(r_),position.x*sin(r_)+position.y*cos(r_)); transformed=rt*c_.x*s+vec3(0.,1.,0.)*(c_.y*s*.8+aS.w*sin(q*2.6)); vA=smoothstep(0.,.12,q)*(1.-q)*(1.-q); `,
      fd: 'varying vec2 vU; varying float vA; varying float vQ;',
      fm: `vec2 c=vU-.5; float r=length(c),n=texture2D(tW,c*.35+vQ*7.).a; float a=smoothstep(.5,.05,r+(n-.5)*.35)*vA*.20*smoothstep(1.5,5.,length(vW-cameraPosition)); if(a<.004) discard; diffuseColor.rgb=vec3(.86,.89,.91); diffuseColor.a=a; gN=vec3(0.,1.,0.); gR=1.; gE=diffuseColor.rgb*lampL(vW,1.)*.7;`
    },
    'riverspray'
  )

export class River {
  constructor(scene, W, land, props, props3d) {
    Object.assign(this, { scene, W, land, props, props3d, state: 'waiting', info: {}, items: [], fx: [] })
  }
  // Call when the world is playable and the landmarks have started. Never throws.
  async start(pos) {
    if (this.state !== 'waiting') return
    this.state = 'loading'
    try {
      const J = await fetch(DIR + 'river.json').then((r) => {
          if (!r.ok) throw new Error('river.json')
          return r.json()
        }),
        L = this.land
      for (let i = 0; !(L.gl && L.mat) && i < 1200; i++) {
        if (L.state === 'none') throw new Error('landmarks are off')
        await new Promise((r) => setTimeout(r, 100))
      }
      Object.assign(L.mats, J.mats)
      for (const [k, gr] of [
        ['rv_qpave', 0.31],
        ['rv_qgrass', 0.32]
      ])
        if (L.mats[k]) L.mats[k] = { ...L.mats[k], gr }
      this.J = J
      const far = (l) => Math.hypot(l.origin[0] - pos.x, l.origin[2] - pos.z) - l.radius
      if (far(J.items[0]) > 700)
        for (let i = 0; L.state === 'loading' && i < 600; i++) await new Promise((r) => setTimeout(r, 100)) // far away: buildings first
      for (const l of J.items.slice().sort((a, b) => far(a) - far(b)))
        try {
          await this.add(l)
        } catch (e) {
          ;(this.failed ||= []).push(l.name + ': ' + e.message)
        }
      this.state = this.items.length ? 'ready' : 'none'
      if (this.failed) this.error = this.failed.join('; ')
    } catch (e) {
      this.state = 'none'
      this.error = e.message
    }
  }
  async add(l) {
    const L = this.land,
      near = !QUAL.low || l.keep,
      g = await L.gl.loadAsync(DIR + l.file),
      it = { ...l, file: '../river/' + l.file, lod: [null, null], cur: -1, y: l.origin[1], footprint: [] },
      geo = await L.build(g, it, near)
    if (l.flood) for (const q of geo) if (q) this.flood(q, l)
    await Promise.all([...it.sets].map((n) => L.layer(n)))
    await L.compiled()
    const wa = await this.water(l.water),
      cut = [],
      fx = []
    for (const k of l.kill || []) cut.push(await this.cut(k))
    for (const k of l.snap || []) cut.push(await this.snap(k))
    for (const r of l.rails || []) fx.push(...this.rail(r))
    if (l.wall) fx.push(...this.wall(l.wall))
    for (const f of l.falls || []) fx.push(...this.fall(f))
    for (const q of l.pools || []) {
      const m = this.pool(q)
      if (m) fx.push(m)
    }
    await this.warm(fx)
    await L.job(() => {
      L.show(it, geo)
      for (const c of cut) c()
      this.ground(l.terrain, l.last)
      this.decks(l.decks)
      wa?.()
      this.lamps(l.lamps)
      for (const m of fx) {
        m.userData.at = l
        this.scene.add(m)
        this.fx.push(m)
      }
    })
    L.items.push(it)
    this.items.push(it)
    if (l.name === 'quays') bridgeEnd(this.W, this.scene)
    if (l.flood) {
      const d = L.detail
      it.fl = l
      if (!it.lod[0]) it.build = d
    }
    this.info[l.name] = { cut: cut.map((c) => c.n), fx: fx.length }
  }
  // floodlit stones: strength by height above the item's origin, only between x0 and x1 of the spans
  flood(geo, l) {
    const P = geo.attributes.position,
      K = geo.attributes.aK.data.array,
      st = geo.attributes.aK.data.stride,
      o = geo.attributes.aK.offset,
      A = geo.attributes.aA,
      [s, y0, y1, fade] = l.flood
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i)
      if (y > y0 && y < y1 && A.getW(i) > 0.7) {
        K[i * st + o + 2] = fade
        K[i * st + o + 3] = s * 255
      }
    }
  }
  async warm(ms) {
    const r = this.land.r,
      rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
      o = r.getRenderTarget()
    for (const m of ms) {
      let p
      try {
        r.setRenderTarget(rt)
        p = r.compileAsync(m, this.land.camera, this.scene)
      } finally {
        r.setRenderTarget(o)
      }
      await Promise.race([p, new Promise((q) => setTimeout(q, 8000))])
    }
    rt.dispose()
  }
  // Triangles of the plain world inside a polygon, by surface kind; returns a function that takes them away.
  async cut({ poly, polys, st, y = [-1e9, 1e9] }) {
    const Q = (polys || [poly]).map((p) => {
        let a = 1e9,
          b = -1e9,
          c = 1e9,
          d = -1e9
        for (let i = 0; i < p.length; i += 2) {
          a = Math.min(a, p[i])
          b = Math.max(b, p[i])
          c = Math.min(c, p[i + 1])
          d = Math.max(d, p[i + 1])
        }
        return [a, b, c, d, p]
      }),
      x0 = Math.min(...Q.map((q) => q[0])),
      x1 = Math.max(...Q.map((q) => q[1])),
      z0 = Math.min(...Q.map((q) => q[2])),
      z1 = Math.max(...Q.map((q) => q[3]))
    let n = 0,
      t0 = performance.now()
    const todo = [],
      want = new Set(st.map(([a, b]) => a * 256 + b))
    for (const c of [...(this.W.chunks || []), ...(this.W.lids || [])]) {
      const g = c.geometry,
        { center: o, radius: R } = g.boundingSphere,
        near = Q.filter((q) => o.x + R > q[0] && o.x - R < q[1] && o.z + R > q[2] && o.z - R < q[3])
      if (!near.length) continue
      const I = g.index.array,
        [, F, fs] = raw(g.attributes.position),
        [, S, ss, so] = raw(g.attributes.aD),
        kill = []
      for (let i = 0; i < I.length; i += 3) {
        if (!(i % 6144) && performance.now() - t0 > 4) {
          await pause()
          t0 = performance.now()
        }
        const a = I[i],
          q = I[i + 1],
          r = I[i + 2]
        if (a === q || !want.has(S[a * ss + so + 2] * 256 + S[a * ss + so + 3])) continue
        const x = (F[a * fs] + F[q * fs] + F[r * fs]) / 3,
          z = (F[a * fs + 2] + F[q * fs + 2] + F[r * fs + 2]) / 3,
          h = (F[a * fs + 1] + F[q * fs + 1] + F[r * fs + 1]) / 3
        if (
          x > x0 &&
          x < x1 &&
          z > z0 &&
          z < z1 &&
          h > y[0] &&
          h < y[1] &&
          near.some((p) => x > p[0] && x < p[1] && z > p[2] && z < p[3] && inside(p[4], x, z))
        )
          kill.push(i)
      }
      if (kill.length) {
        todo.push([g.index, kill])
        n += kill.length
      }
    }
    const f = () => {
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
    f.n = n
    return f
  }
  // Deck corners that reach past a parapet move back to its line.
  async snap({ poly, st, line: [lx, lz, nx, nz] }) {
    const todo = [],
      want = new Set(st.map(([a, b]) => a * 256 + b))
    let n = 0,
      x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9
    for (let i = 0; i < poly.length; i += 2) {
      x0 = Math.min(x0, poly[i])
      x1 = Math.max(x1, poly[i])
      z0 = Math.min(z0, poly[i + 1])
      z1 = Math.max(z1, poly[i + 1])
    }
    for (const c of this.W.chunks || []) {
      const g = c.geometry,
        b = g.boundingSphere
      if (
        b.center.x + b.radius < x0 ||
        b.center.x - b.radius > x1 ||
        b.center.z + b.radius < z0 ||
        b.center.z - b.radius > z1
      )
        continue
      const [P, F, s] = raw(g.attributes.position),
        [, S, ss, so] = raw(g.attributes.aD),
        mv = []
      for (let i = 0, k = 0; i < F.length; i += s, k++) {
        const x = F[i],
          z = F[i + 2],
          d = (x - lx) * nx + (z - lz) * nz
        if (
          d < 0 &&
          x > x0 &&
          x < x1 &&
          z > z0 &&
          z < z1 &&
          want.has(S[k * ss + so + 2] * 256 + S[k * ss + so + 3]) &&
          inside(poly, x, z)
        )
          mv.push([i, x - nx * d, z - nz * d])
      }
      if (mv.length) {
        todo.push([P, mv])
        n += mv.length
      }
      await pause()
    }
    const f = () => {
      for (const [P, mv] of todo)
        for (const [i, x, z] of mv) {
          P.array[i] = x
          P.array[i + 2] = z
          P.addUpdateRange(i, 3)
          P.needsUpdate = true
        }
    }
    f.n = n
    return f
  }
  // New heights for points of the 4 m ground grid: [column, row, height] triples. The list marked last was made with all others known: it stays.
  ground(T, last) {
    if (!T?.length) return
    const fix = (this.fixed ||= new Set())
    if (last) for (let i = 0; i < T.length; i += 3) fix.add(T[i] + '_' + T[i + 1])
    else {
      const t = []
      for (let i = 0; i < T.length; i += 3) if (!fix.has(T[i] + '_' + T[i + 1])) t.push(T[i], T[i + 1], T[i + 2])
      T = t
    }
    const {
        H,
        meta: { x0, z0, nx, nz, cell }
      } = this.W,
      hit = new Set()
    for (let i = 0; i < T.length; i += 3) {
      H[T[i + 1] * nx + T[i]] = T[i + 2]
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) hit.add((T[i + 1] + v) * nx + T[i] + u)
    }
    const h = (i, j) => H[Math.min(Math.max(j, 0), nz - 1) * nx + Math.min(Math.max(i, 0), nx - 1)],
      v = new THREE.Vector3()
    let a0 = 1e9,
      a1 = -1,
      b0 = 1e9,
      b1 = -1
    for (let i = 0; i < T.length; i += 3) {
      a0 = Math.min(a0, T[i] - 1)
      a1 = Math.max(a1, T[i] + 1)
      b0 = Math.min(b0, T[i + 1] - 1)
      b1 = Math.max(b1, T[i + 1] + 1)
    }
    const far = (o) => {
      const a = (o.position.x - x0) / cell,
        b = (o.position.z - z0) / cell
      return a + 32 < a0 || a - 32 > a1 || b + 32 < b0 || b - 32 > b1
    } // squares without a changed point
    for (const o of this.scene.children)
      if (o.isLOD && o.levels.length === 3 && !far(o))
        o.levels.forEach(({ object: m }, q) => {
          const n = 64 >> q,
            P = m.geometry.attributes.position,
            N = m.geometry.attributes.normal
          let ch = false
          for (let k = 0; k < P.count; k++) {
            const a = Math.round((P.getX(k) + o.position.x - x0) / cell),
              b = Math.round((P.getZ(k) + o.position.z - z0) / cell)
            if (!hit.has(b * nx + a)) continue
            ch = true
            P.setY(k, h(a, b) - (k >= (n + 1) ** 2 ? 6 : 0))
            v.set(h(a - 1, b) - h(a + 1, b), 8, h(a, b - 1) - h(a, b + 1)).normalize()
            N.setXYZ(k, v.x, v.y, v.z)
          }
          if (ch) P.needsUpdate = N.needsUpdate = true
        })
  }
  decks(D) {
    if (!D) return
    for (const { poly, y } of D.off || [])
      for (const p of this.W.meta.decks) {
        let x = 0,
          z = 0
        const n = (p.length - 3) / 2
        for (let i = 3; i < p.length; i += 2) {
          x += p[i] / n
          z += p[i + 1] / n
        }
        const h = p[0] * x + p[1] * z + p[2]
        if (h > y[0] && h < y[1] && inside(poly, x, z)) p[2] = -1000
      }
    for (const p of D.add || []) this.W.addDeck?.(p)
  }
  // street lamps of the plain world that stand where the bridge has its own
  lamps(L) {
    if (!L) return
    const m = new THREE.Matrix4(),
      v = new THREE.Vector3(),
      hit = (x, z) => L.some((p) => Math.hypot(x - p[0], z - p[1]) < (p[2] || 0.8)),
      Q = this.props3d
    for (const o of this.props || [])
      if (o.isInstancedMesh)
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m)
          v.setFromMatrixPosition(m)
          if (hit(v.x, v.z)) {
            o.setMatrixAt(i, m.makeScale(0, 0, 0).setPosition(v.x, -500, v.z))
            o.instanceMatrix.needsUpdate = true
          }
        }
    for (const k in Q?.items || {}) for (const e of Q.items[k]) if (hit(e[9], e[11])) e[10] = -500 // detailed ones: before and after their pool is made
    for (const k in Q?.pools || {}) {
      const M = Q.pools[k].M
      for (let i = 9; i < M.length; i += 12)
        if (hit(M[i], M[i + 2])) {
          M[i + 1] = -500
          Q.force = true
        }
    }
  }
  mesh(at, idx, mat, order) {
    const g = new THREE.BufferGeometry()
    for (const [k, [a, n]] of Object.entries(at)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))
    g.setIndex(idx)
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    m.renderOrder = order
    m.matrixAutoUpdate = false
    if (mat.transparent && !mat.depthWrite) m.userData.treatAsOpaque = true
    /* railings and foam: two more pictures of the whole view for the dark corners behind them are not worth it */ g.computeBoundingSphere()
    return m
  }
  // r: { kind, h, lines: [[x,y,z, x,y,z, ...]] }: a sheet with the ironwork drawn on it, which stays smooth at any distance; kinds 3 and 4 get real posts and handrails near the eye
  rail(r) {
    const P = [],
      N = [],
      T = [],
      R = [],
      I = [],
      out = [],
      c3 = r.kind - 3
    for (const l of r.lines) {
      let d = r.kind && c3 < 0 ? Math.random() * 50 : 0,
        L = 0
      for (let i = 3; i < l.length; i += 3) L += Math.hypot(l[i] - l[i - 3], l[i + 2] - l[i - 1])
      const M = r.kind ? 2 : 1.15,
        k = r.kind && c3 < 0 ? 1 : (Math.max(1, Math.round(L / M)) * M) / L,
        V = [],
        X = []
      for (let i = 3; i < l.length; i += 3) {
        const [a, b, c, e, f, g] = l.slice(i - 3, i + 3),
          w = Math.hypot(e - a, g - c),
          o = P.length / 3
        P.push(a, b, c, e, f, g, e, f + r.h, g, a, b + r.h, c)
        for (let q = 0; q < 4; q++) {
          N.push(-(g - c) / w, 0, (e - a) / w)
          R.push(r.kind)
        }
        T.push(d, 0, d + w * k, 0, d + w * k, r.h, d, r.h)
        if (c3 >= 0) {
          for (let j = Math.ceil(d / 2 - 1e-4); j * 2 <= d + w * k + 1e-3; j++) {
            const u = (j * 2 - d) / (w * k)
            if (u < 1e-4 && X.length) continue
            X.push([a + (e - a) * u, b + (f - b) * u, c + (g - c) * u, Math.atan2(-(g - c), e - a)])
          }
          V.push([a, b, c, e, f, g])
        }
        d += w * k
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
      if (c3 >= 0) out.push(...this.posts(c3, X, V))
    }
    const m = this.mesh({ position: [P, 3], normal: [N, 3], uv: [T, 2], aR: [R, 1] }, I, (this.mr ||= railMat()), 3)
    m.userData.d = QUAL.low ? 110 : 420
    out.push(m)
    return out
  }
  posts(k, X, V) {
    const out = [],
      mat = (this.mp ||= postMat()),
      sg = QUAL.low ? 6 : 10,
      g0 = ((this.pg ||= [])[k] ||= (() => {
        const g = new THREE.LatheGeometry(
            PROF[k].filter((_, i) => !QUAL.low || !k || i % 2 === 0 || i > 13).map((p) => new THREE.Vector2(...p)),
            sg
          ),
          n = g.attributes.position.count
        g.setAttribute(
          'aC',
          new THREE.Float32BufferAttribute(
            Array.from({ length: n * 4 }, (_, i) => POST[k][i % 4]),
            4
          )
        )
        return g
      })()),
      M = new THREE.Matrix4(),
      far = QUAL.low ? 26 : 60,
      n = 22
    for (let i = 0; i < X.length; i += n) {
      const c = Math.min(n, X.length - i),
        m = new THREE.InstancedMesh(g0, mat, c)
      for (let j = 0; j < c; j++) {
        const [x, y, z, a] = X[i + j]
        m.setMatrixAt(j, M.makeRotationY(a).setPosition(x, y, z))
      }
      m.computeBoundingSphere()
      m.receiveShadow = true
      m.matrixAutoUpdate = false
      m.userData.d = far
      out.push(m)
    }
    const r = k ? 0.042 : 0.02,
      S = QUAL.low ? 5 : 8
    for (let i = 0; i < V.length; i += 14) {
      const P = [],
        N = [],
        C = [],
        I = []
      for (const [a, b, c, e, f, g] of V.slice(i, i + 14)) {
        const w = Math.hypot(e - a, g - c),
          ux = -(g - c) / w,
          uz = (e - a) / w,
          o = P.length / 3
        for (let j = 0; j <= S; j++) {
          const t = (j / S) * 6.2832,
            cx = Math.cos(t),
            cy = Math.sin(t)
          P.push(a + ux * cx * r, b + 1 + cy * r, c + uz * cx * r, e + ux * cx * r, f + 1 + cy * r, g + uz * cx * r)
          N.push(ux * cx, cy, uz * cx, ux * cx, cy, uz * cx)
          C.push(...HAND[k], ...HAND[k])
          if (j < S) {
            const q = o + j * 2
            I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3)
          }
        }
      }
      const m = this.mesh({ position: [P, 3], normal: [N, 3], aC: [C, 4] }, I, mat, 0)
      m.userData.d = far
      out.push(m)
    }
    return out
  }
  // w: { wat, back, line: [x,y,z, ...] }: vertical wall down into the water and a level strip behind it, over the slope of the ground grid
  wall({ wat, back, line: l }) {
    const P = [],
      N = [],
      T = [],
      Q = [],
      I = [],
      n = l.length / 3,
      at = (i) => l.slice(i * 3, i * 3 + 3)
    let d = 0,
      sd = 0
    const nm = (i) => {
      const a = at(Math.max(0, i - 1)),
        b = at(Math.min(n - 1, i + 1)),
        w = Math.hypot(b[0] - a[0], b[2] - a[2])
      return [-(b[2] - a[2]) / w, (b[0] - a[0]) / w]
    }
    {
      const [x, , z] = at(n >> 1),
        [a, b] = nm(n >> 1)
      sd = this.W.ground(x + a * 5, z + b * 5, 1e9) > this.W.ground(x - a * 5, z - b * 5, 1e9) ? 1 : -1
    }
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at(i)
      if (i) d += Math.hypot(x - l[i * 3 - 3], z - l[i * 3 - 1])
      const [a, b] = nm(i).map((v) => v * sd),
        o = P.length / 3,
        iy = Math.min(y + 0.1, Math.max(y - 0.1, this.W.ground(x + a * back, z + b * back, 1e9) + 0.03))
      P.push(
        x,
        wat - 1.3,
        z,
        x,
        y,
        z,
        x,
        y,
        z,
        x + a * 0.45,
        y,
        z + b * 0.45,
        x + a * 0.46,
        y,
        z + b * 0.46,
        x + a * back,
        iy,
        z + b * back
      )
      N.push(-a, 0, -b, -a, 0, -b, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0)
      T.push(d, wat - 1.3, d, y, d, 0, d, 0.45, d, 0.46, d, back)
      Q.push(0, -1.3, 0, y - wat, 0, 9, 0.45, 9, 0.47, 9, back, 9)
      if (i < n - 1)
        for (const k of [0, 2, 4]) {
          const q = o + k
          if (sd < 0) I.push(q, q + 6, q + 1, q + 1, q + 6, q + 7)
          else I.push(q, q + 1, q + 6, q + 1, q + 7, q + 6)
        }
      if (i) {
        const p = at(i - 1),
          m = [x + a * back, z + b * back],
          f = this.lastw
        const A = [[p[0], p[2]], [x, z], m, f].flat()
        ;(this.wd ||= []).push([0, 0, (y + p[1]) / 2, ...A])
      }
      this.lastw = [x + a * back, z + b * back]
    }
    for (const p of this.wd || []) this.W.addDeck?.(p)
    const m = this.mesh({ position: [P, 3], normal: [N, 3], uv: [T, 2], aQ: [Q, 2] }, I, (this.mw ||= wallMat()), 0)
    m.userData.d = 700
    const w = this.river
    if (!w) return [m]
    const p = [],
      f = [],
      u = [],
      x = []
    for (let i = 0; i < n; i++) {
      const [a, , b] = at(i),
        [e, g] = nm(i).map((v) => v * sd),
        o = i * 2
      p.push(a + e * 0.3, wat - 0.03, b + g * 0.3, a - e * 5, wat - 0.03, b - g * 5)
      f.push(0, 0, 0, 0)
      u.push(0, 1, 0, 0, 1, 0)
      if (i < n - 1)
        x.push(...(sd < 0 ? [o, o + 1, o + 2, o + 2, o + 1, o + 3] : [o, o + 2, o + 1, o + 1, o + 2, o + 3]))
    }
    return [m, this.mesh({ position: [p, 3], normal: [u, 3], aF: [f, 2] }, x, w.material, 2)] // lake water up to the wall
  }
  get river() {
    return this.scene.children.find(
      (o) =>
        o.isMesh &&
        o.renderOrder === 2 &&
        o.geometry.attributes.aF &&
        o.geometry.attributes.position.isInterleavedBufferAttribute
    )
  }
  // The river's own mesh at a dam: its steep step goes away, foam stays near the foot and the water above the lip is smooth.
  async water(Q) {
    const g = Q && this.river?.geometry // entries: a dam {o,e,n,s,foot} or a calm area {poly, cap: most foam, top: highest level}
    if (!g) return
    const D = g.attributes.position.data,
      V = D.array,
      n = D.stride,
      I = g.index.array,
      loc = (q, i) => {
        const x = V[i] - q.o[0],
          z = V[i + 2] - q.o[1]
        return [x * q.e[0] + z * q.e[1], x * q.n[0] + z * q.n[1]]
      }
    let a = 1e9,
      b = -1,
      c = 1e9,
      d = -1,
      t0 = performance.now()
    const rest = async () => {
      if (performance.now() - t0 > 4) {
        await pause()
        t0 = performance.now()
      }
    }
    for (const q of Q)
      if (q.poly)
        for (let i = 0; i < V.length; i += n) {
          if (!(i % 10240)) await rest()
          if ((V[i + 3] > q.cap || V[i + 1] > q.top) && V[i + 4] > 0.5 && inside(q.poly, V[i], V[i + 2])) {
            V[i + 3] = Math.min(V[i + 3], q.cap)
            V[i + 1] = Math.min(V[i + 1], q.top ?? 1e9)
            a = Math.min(a, i)
            b = Math.max(b, i + n)
          }
        }
    Q = Q.filter((q) => !q.poly)
    for (const q of Q)
      for (let i = 0; i < V.length; i += n) {
        if (!(i % 10240)) await rest()
        const [s, o] = loc(q, i)
        if (s < q.s[0] - 14 || s > q.s[1] + 14 || o > 40 || o < -70) continue
        const e = Math.max(0, q.s[0] - s, s - q.s[1]),
          w = o > q.foot + 0.5 ? 0.05 : 0.12 + 0.86 * Math.exp((o - q.foot) / 4.2 - e / 3)
        if (V[i + 3] > w) {
          V[i + 3] = w
          a = Math.min(a, i)
          b = Math.max(b, i + n)
        }
      }
    for (const q of Q)
      for (let i = 0; i < I.length; i += 3) {
        if (!(i % 6144)) await rest()
        const [u, v, w] = [I[i] * n, I[i + 1] * n, I[i + 2] * n],
          y = Math.max(V[u + 1], V[v + 1], V[w + 1]) - Math.min(V[u + 1], V[v + 1], V[w + 1])
        if (y < 0.5) continue
        const [s, o] = loc(q, u)
        if (s < q.s[0] - 3 || s > q.s[1] + 3 || o < -14 || o > 16) continue
        I[i + 1] = I[i + 2] = I[i]
        c = Math.min(c, i)
        d = Math.max(d, i + 3)
      }
    return () => {
      if (b > a) {
        D.addUpdateRange(a, b - a)
        D.needsUpdate = true
      }
      if (d > c) {
        g.index.addUpdateRange(c, d - c)
        g.index.needsUpdate = true
      }
    } // shown together with the bridge or dam
  }
  // still or foaming water in the few metres that the river's own mesh leaves open; same material as the river
  pool({ quad: q, y, f }) {
    const w = this.river
    if (!w) return null
    const P = [],
      F = [],
      N = [],
      I = [],
      n = 8
    for (let k = 0; k <= n; k++)
      for (const [a, b] of [
        [q[0], q[1]],
        [q[3], q[2]]
      ]) {
        P.push(a[0] + ((b[0] - a[0]) * k) / n, y, a[1] + ((b[1] - a[1]) * k) / n)
        F.push(...f)
        N.push(0, 1, 0)
      }
    for (let k = 0; k < n; k++) {
      const a = k * 2
      I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    const A = new THREE.Vector3(...P.slice(0, 3)),
      B = new THREE.Vector3(...P.slice(6, 9)),
      C = new THREE.Vector3(...P.slice(3, 6))
    if (B.sub(A).cross(C.sub(A)).y < 0)
      for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]
    return this.mesh({ position: [P, 3], normal: [N, 3], aF: [F, 2] }, I, w.material, 2)
  }
  // f: { o:[x,z], e:[x,z], n:[x,z], s:[from,to], prof:[[across,y],...] lip to foot, joints:[], wat, reach, spray }
  fall(f) {
    const W = (s, o) => [f.o[0] + f.e[0] * s + f.n[0] * o, f.o[1] + f.e[1] * s + f.n[1] * o],
      out = [],
      [s0, s1] = f.s,
      ns = Math.max(4, Math.round((s1 - s0) / (QUAL.low ? 1.6 : 0.6))),
      pr = [],
      y0 = f.prof[0][1]
    {
      const c = new THREE.CatmullRomCurve3(
          f.prof.map(([o, y]) => new THREE.Vector3(o, y, 0)),
          false,
          'centripetal'
        ),
        nk = QUAL.low ? 10 : 22
      let t = 0,
        q = null
      for (let k = 0; k <= nk; k++) {
        const p = c.getPoint(k / nk),
          g = c.getTangent(k / nk)
        if (q)
          t +=
            Math.hypot(p.x - q.x, p.y - q.y) /
            (1.6 + Math.sqrt(19.6 * Math.max(0, y0 - (p.y + q.y) / 2)) * (f.fric ?? 0.75))
        pr.push([p.x, p.y, t, -g.y, g.x])
        q = p
      }
    }
    const P = [],
      N = [],
      T = [],
      S = [],
      I = [],
      H = y0 - pr[pr.length - 1][1]
    for (const [o, y, t, a, b] of pr)
      for (let i = 0; i <= ns; i++) {
        const s = s0 + ((s1 - s0) * i) / ns,
          [x, z] = W(s, o),
          sg = b < 0 ? -1 : 1,
          no = a * sg,
          ny = b * sg
        let j = 0
        for (const q of f.joints || []) j = Math.max(j, 1 - Math.min(1, Math.abs(s - q) / 0.35))
        P.push(x, y, z)
        {
          const u = ny < 0 ? -1 : 1
          N.push(f.n[0] * no * u, ny * u, f.n[1] * no * u)
        }
        T.push(s, t)
        S.push(y0 - y, (y0 - y) / H, j, Math.min(s - s0, s1 - s))
      }
    for (let k = 0; k < pr.length - 1; k++)
      for (let i = 0; i < ns; i++) {
        const a = k * (ns + 1) + i
        I.push(a, a + 1, a + ns + 2, a, a + ns + 2, a + ns + 1)
      }
    out.push(this.mesh({ position: [P, 3], normal: [N, 3], uv: [T, 2], aS: [S, 4] }, I, (this.mf ||= fallMat()), 3))
    {
      const P = [],
        N = [],
        T = [],
        S = [],
        I = [],
        F = pr[pr.length - 1][0] + 0.9,
        D = f.reach,
        nd = 6
      for (let k = 0; k <= nd; k++)
        for (let i = 0; i <= ns; i++) {
          const d = (D * k) / nd,
            s = s0 + ((s1 - s0) * i) / ns,
            w = d * 0.12,
            [x, z] = W(s + (i / ns - 0.5) * 2 * w, F - d)
          P.push(x, f.wat + 0.05, z)
          N.push(0, 1, 0)
          T.push(s, d)
          S.push(d, D, Math.min(s - s0, s1 - s) + 0.15)
        }
      for (let k = 0; k < nd; k++)
        for (let i = 0; i < ns; i++) {
          const a = k * (ns + 1) + i
          I.push(a, a + ns + 1, a + 1, a + 1, a + ns + 1, a + ns + 2)
        }
      const m = this.mesh({ position: [P, 3], normal: [N, 3], uv: [T, 2], aS: [S, 3] }, I, (this.mo ||= foamMat()), 4)
      m.material.side = THREE.DoubleSide
      m.material.forceSinglePass = true
      out.push(m)
    }
    if (f.spray && !QUAL.low) {
      const n = Math.round((s1 - s0) * f.spray),
        g = new THREE.InstancedBufferGeometry(),
        q = new THREE.PlaneGeometry(1, 1),
        A = [],
        m4 = new THREE.Matrix4(),
        foot = pr[pr.length - 1][0]
      for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k])
      g.setIndex(q.index)
      for (let i = 0; i < n; i++)
        A.push(Math.random(), 0.28 + Math.random() * 0.3, 1 + Math.random() * 1.5, 0.5 + Math.random() * 1.1)
      g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(A), 4))
      const m = new THREE.InstancedMesh(g, (this.ms ||= sprayMat()), n)
      for (let i = 0; i < n; i++) {
        const [x, z] = W(s0 + 1.4 + ((s1 - s0 - 2.8) * (i + Math.random())) / n, foot - 0.2 - Math.random() * 1.3)
        m.setMatrixAt(i, m4.makeTranslation(x, f.wat + 0.15, z))
      }
      m.computeBoundingSphere()
      m.receiveShadow = true
      m.renderOrder = 6
      m.userData.d = 260
      out.push(m)
    }
    return out
  }
  // Once per frame: fine parts are drawn only where they can be seen.
  update(pos) {
    nightShade(this.scene, pos)
    if (!this.ice && WAT.on && this.state !== 'loading' && this.state !== 'waiting' && this.river) {
      this.ice = 1
      bankMap(this.river)
        .then((b) => {
          this.bank = b
          this.stones = riverStones(this.scene, b)
        })
        .catch((e) => {
          this.error = 'bank: ' + e.message
        })
    }
    if (this.bank && !this.steam && U.uMist.value > 0.05) {
      this.steam = riverSteam(this.scene, this.bank)
      this.bank = null
    }
    if (this.stones) this.stones.visible = Math.hypot(pos.x - 100, pos.z - 160) < 260
    if (this.steam) this.steam.visible = U.uMist.value > 0.03 && Math.hypot(pos.x - 20, pos.z) < 900
    for (const m of this.fx) {
      const b = m.boundingSphere || m.geometry.boundingSphere
      m.visible =
        Math.hypot(b.center.x - pos.x, b.center.y - pos.y, b.center.z - pos.z) - b.radius < (m.userData.d || 900)
    }
    for (const it of this.items)
      if (it.fl && it.lod[0] && !it.lit) {
        it.lit = true
        if (!it.fl.keep && QUAL.low) this.flood(it.lod[0].geometry, it.fl)
      }
  }
}
