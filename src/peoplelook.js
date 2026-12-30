import * as THREE from 'three'
import { lin } from './crowdgpu.js'
// How people look close up: colours of a Finnish summer street, cloth (folds, seams, denim, stripes, prints), hair with strands and a frayed
// edge, beards, skin that takes the tone of the person's own hands, and where they look. Used by people3d.js (shader and choice of clothes).
const L = (s) => s.split(' ').map((h) => lin(parseInt(h, 16)))
// muted: black, navy, grey, white and beige first, a few colours that have been washed often
export const TOPS_ = L(
  '1d1e21 1d1e21 1a1b1d 202124 24262a 26304a 26304a 1f2738 3c4045 5b5f64 8b8e91 a8aaab dcdad4 dcdad4 e6e4de cfc8ba c1b59d a89273 7c8a72 565c48 7d90a4 5e7591 93a6b6 8f5a45 63303a b0924f c4a39c 38503f 9b95a5 b7c2c9'
)
export const RAIN_ = L('1a1b1e 22283a 3a3e43 4a5348 2d3a35 6e7377 5a2f36 a08a54 2f4660 8a8d8f')
export const LEGS_ = L('1a1b1e 1f2126 2c3038 34363a 20283a 1f2023 41443d 9a8b6f b5a78a c4bba8 6d6a58 57554d')
export const DENIM = L('2b3a54 2b3a54 3b4d69 3b4d69 53688a 5d7191 7b91ac 23293a')
export const HAIR_ = L(
  '847663 7d6f5b 756652 6d5d49 65543f 5f4d3a 564433 4e3d2d 443527 382b20 2a2019 9f917a 97886f b3a58d 74492f 1c1613'
)
const pick = (r, l) => l[(r() * l.length) | 0],
  lum = (q) => q[0] * 0.2126 + q[1] * 0.7152 + q[2] * 0.0722
// c = person, l = mean light of the picture above and below the belt. Gives [above, below, pattern, sleeves short, trousers short]
export function outfit(r, a, l, rain) {
  const tint = (q0, l) => {
    if (!l) return [-1, 0, 0]
    const y = lum(q0),
      q = q0.map((v) => y + (v - y) * 0.6),
      t = Math.min(y, l * 6 + 0.03),
      s = (t / Math.max(y, 0.002) / l) * (0.88 + r() * 0.24)
    return [q[0] * s, q[1] * s, q[2] * s]
  }
  let top = pick(r, rain ? RAIN_ : TOPS_),
    jeans = r() < (a.f ? 0.5 : 0.46),
    low = pick(r, jeans ? DENIM : LEGS_)
  if (!jeans && lum(top) < 0.02 && lum(low) < 0.02 && r() < 0.5) low = LEGS_[6 + ((r() * 5) | 0)]
  const jacket = /f04|f05|f07|f09|f12|f14|fb[23]|m03|m05|m07|m1[23]|mb4|md1/.test(a.name),
    knit = /f02|f09|f11|f14|m02/.test(a.name),
    k = r()
  let p = 0
  if (jacket) p = /m12/.test(a.name) ? 7 : 0
  else if (!knit) p = k < 0.03 ? 1 : k < 0.055 ? 2 : k < 0.14 ? 3 : k < 0.18 ? 5 : k < 0.205 ? 6 : k < 0.5 ? 4 : 0
  if (/m08|f15|f01|m1[14]|mb7/.test(a.name) && (p === 3 || p === 6)) p = k < 0.11 ? 5 : 0 // shirts with buttons: checks, no prints
  if (/m12/.test(a.name)) {
    top = pick(r, DENIM)
    if (jeans) {
      jeans = false
      low = pick(r, LEGS_)
    }
  }
  return {
    top: /f05|m05|md1/.test(a.name) ? [-1, 0, 0] : tint(top, l[0]),
    low: tint(low, l[1]),
    pat: p + (jeans && l[1] ? 16 : 0)
  }
}
// somebody within nine metres already has a top of nearly that colour: another one
export function other(c, f) {
  let O = f()
  for (let k = 0; k < 4 && c.nr; k++) {
    let same = false
    for (const q of c.nr)
      if (
        q !== c &&
        q.tp &&
        Math.abs(q.x - c.x) < 9 &&
        Math.abs(q.z - c.z) < 9 &&
        Math.abs(q.tp[0] - O.top[0]) + Math.abs(q.tp[1] - O.top[1]) + Math.abs(q.tp[2] - O.top[2]) <
          0.02 + 0.12 * O.top[1] &&
        (O.top[1] > 0.025 || k < 1 || q.tq === O.pat)
      ) {
        same = true
        break
      }
    if (!same) break
    O = f()
  }
  c.tp = O.top
  c.tq = O.pat
  return O
}
// who of those who stand or walk together is speaking: turns of a few seconds. Gives how far the mouth is open, 0 to 1
const speech = (c, t) => {
  const call = c.clip === 'call',
    g = c.lead || (c.pals?.length ? c : null),
    l = call
      ? null
      : c.clip === 'chat' ||
          c.clip === 'table' ||
          c.clip === 'talk' ||
          (c.mate && !c.grp && c.clip !== 'text' && c.clip !== 'sit')
        ? c.mate
        : g
          ? g === c
            ? c.pals
            : [g]
          : null
  if (!call && !l?.length) return -1
  let s = c.ph0 || 0
  if (call) {
    if (Math.sin(t * 0.47 + s * 40) < -0.1) return 0
  } else {
    let first = c,
      i = 0
    for (const q of l) {
      if ((q.ph0 || 0) < (first.ph0 || 0)) first = q
      if ((q.ph0 || 0) < s) i++
    }
    if (Math.floor(t / 3.4 + (first.ph0 || 0) * 9) % (l.length + 1) !== i) return 0
  }
  const u = t + s * 50
  return Math.sin(u * 1.9) + Math.sin(u * 3.1) < -0.9
    ? 0.05
    : 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(u * 26)) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(u * 10.7)))
}
// which way the head turns, for iT.x and iT.y (thousandths; what is behind the point says where the eyes look: they move first, the head follows).
// The mind changes every few seconds: ahead, to the side, to a companion, to the player. iT.z: the mouth
export function gaze(c, dt, t, p, D, r) {
  const e = c.e_[5]
  if (D > 26 || c.cr || c.ride) {
    e[0] = e[1] = 0
    e[2] = c.pt || 0
    c.hy = c.hx = 0
    if (c.t2) c.t2[0] = c.t2[1] = 0
    return
  }
  const down = c.clip === 'text' || (c.w4 && c.w4[1][0] & 32768 && c.clip !== 'call'),
    sp = D < 12 ? speech(c, t) : -1
  c.gt = (c.gt ?? r() * 2) - dt
  if (c.gt < 0) {
    const q = r(),
      tk = sp >= 0
    c.gt = (tk ? 1.6 : 1.2) + r() * 3.6
    c.gm = down ? (q < 0.8 ? 0 : 1) : tk ? (q < 0.12 ? 0 : q < 0.26 ? 1 : 2) : q < 0.42 ? 0 : q < 0.72 ? 1 : 2
    c.gy = (r() - 0.5) * (down ? 0.6 : 1.5)
    c.gp = (r() - 0.45) * 0.24
    if (c.gm === 2 && (tk || D > 7.5 || r() < 0.5)) {
      const m = c.lead || c.pals?.[0] || c.mate?.[(r() * c.mate.length) | 0]
      c.gw = m && m !== c ? m : null
      if (!c.gw && D > 7.5) c.gm = 1
    } else c.gw = null
  }
  let y = 0,
    x = 0
  if (c.gm === 1) {
    y = c.gy
    x = c.gp
  } else if (c.gm === 2) {
    const m = c.gw || p,
      dx = m.x - c.x,
      dz = m.z - c.z,
      s = Math.sin(c.a),
      k = Math.cos(c.a),
      f = -dx * s - dz * k,
      q = -dx * k + dz * s
    y = Math.atan2(q, f)
    if (Math.abs(y) > 1.75) y = 0
    else y = Math.max(-1.35, Math.min(1.35, y))
    x = 0.02
  }
  if (c.clip === 'sit' || c.clip === 'table') y *= 0.8
  if (c.hello && t >= c.hello.start && t < c.hello.end) {
    y = 0
    x = Math.max(-0.54, Math.min(0.28, Math.atan2(c.y + 1.55 * c.s - p.y - (c.hello.drone ? 0 : 1.65), D)))
  }
  const lim = (v, a) => Math.max(-a, Math.min(a, v)),
    hy = lim(y * 0.82, 1.05),
    k = Math.min(1, dt * 3.4)
  c.hy = (c.hy || 0) + (hy - (c.hy || 0)) * k
  c.hx = (c.hx || 0) + (x + (sp > 0.3 ? 0.03 * Math.sin(t * 5 + (c.ph0 || 0) * 9) : 0) - (c.hx || 0)) * k
  const ex = lim((y - c.hy) * 2.1, 1),
    ey = down && c.gm === 0 ? 0.9 : lim((x - c.hx) * 4 + 0.08, 1)
  e[0] = Math.round(c.hy * 1000) + ex * 0.4
  e[1] = Math.round(c.hx * 1000) + ey * 0.4
  if (c.t2) {
    c.t2[0] = c.hy
    c.t2[1] = c.hx
  }
  const sm = Math.min(7, (c.sm ?? 2) + (sp >= 0 ? 2 : 0)),
    bw = sp > 0.3 ? 4 + Math.round(2 * Math.sin(t * 1.7 + (c.ph0 || 0) * 20)) : (((c.sm ?? 2) * 5) % 4) + 1
  e[2] = (c.pt || 0) + 32 * Math.round(15 * Math.max(0, sp)) + 512 * sm + 4096 * bw
}
// ---- shader. uEye: middle of the eyes of every avatar; hats and glasses are moved to each head by it
export const HEADT = `uniform vec3 uEye[34];
 vec3 eyeO(float la){ return uEye[int(la+.5)]; }
 void turnH(inout vec3 p,inout vec3 n,vec3 k,vec2 a){ float w=smoothstep(k.y-.012,k.y+.075,p.y)*step(abs(p.x),.24); if(w<=0.||abs(a.x)+abs(a.y)<.002) return; float y=a.x*w,c=cos(y),s=sin(y),e=a.y*w,C=cos(e),S=sin(e); vec3 o=vec3(0.,k.y+.05,k.z+.022),q=p-o; q.yz=mat2(C,S,-S,C)*q.yz; q.xz=mat2(c,-s,s,c)*q.xz; p=q+o; n.yz=mat2(C,S,-S,C)*n.yz; n.xz=mat2(c,-s,s,c)*n.xz; }`
// ---- the face moves: lower lip and jaw when speaking, corners of the mouth, brows. Every head has the same layout on its sheet
export const FACEV = `varying float vBd; float sq(float x){ return x*x; }
 float bn(int a,int b){ a*=3; b*=3; int y=int(iA.x+.5); float t=0.; for(int k=0;k<3;k++) t+=dot(texelFetch(uAnim,ivec2(a+k,y),0).xyz,texelFetch(uAnim,ivec2(b+k,y),0).xyz); return acos(clamp((t-1.)*.5,-1.,1.)); }
 float bendV(vec3 p,bool fem,int fl){ bool L=p.x>0.; return isArm(p,fem)?((fl&1024)!=0&&!L?1.5:bn(L?12:31,L?13:32)):bn(L?3:49,L?4:50); }
 void faceV(inout vec3 p,vec2 u,float z){ if(u.x<.5||u.y>.45||z<31.5) return; float hu=u.x*2.-1.,hv=u.y/.703125,dx=abs(hu-.5),sx=sign(hu-.5); int k=int(z+.5); float op=float((k>>5)&15)/15.,sl=float((k>>9)&7)/7.-.3,bw=float((k>>12)&7)/7.-.4;
  float lo=step(.4049,hv),w=lo*max((1.-smoothstep(.012,.046,dx))*smoothstep(.47,.42,hv),.75*smoothstep(.41,.45,hv)*smoothstep(.57,.47,hv)*smoothstep(.17,.06,dx)),up=(1.-lo)*smoothstep(.375,.395,hv)*(1.-smoothstep(.01,.04,dx));
  p.y+=op*(.0018*up-.0088*w); p.z-=op*.003*w; float c=exp(-sq((dx-.046)/.024)-sq((hv-.405)/.026)),h=exp(-sq((dx-.075)/.032)-sq((hv-.35)/.032)),b=exp(-sq((dx-.085)/.05)-sq((hv-.252)/.022)); p.y+=sl*(.0042*c+.002*h)+bw*.0042*b; p.x+=sx*sl*.0022*c; p.z+=sl*(.0014*h-.0018*c); }
`
export const LOOK = `
 float sq(float x){ return x*x; }
 float vn(vec2 p){ vec2 i=floor(p),f=p-i; f*=f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }
 float el(vec2 p,vec2 c,vec2 r){ return length((p-c)/r); }
 vec3 bumpN(vec3 N,float h){ vec3 a=dFdx(vW),b=dFdy(vW),r=cross(b,N),s=cross(N,a); float d=dot(a,r),u=length(a)*.7,v=length(b)*.7; return normalize(abs(d)*N-sign(d)*(clamp(dFdx(h),-u,u)*r+clamp(dFdy(h),-v,v)*s)); }
 // cheeks, nose and ears have more blood, lips more still; fine pores; forehead and nose shine a little
 void skinUp(inout vec3 col,inout float H,float hu,float hv,bool head,bool fem,float ks,float sd,float fair,vec3 P,inout float sk,inout float thin){
  float fz=clamp(1.6-fwidth(P.y)*900.,0.,1.),n1=vn(P.xy*62.+P.z*51.+sd),n2=head&&hv<.62?vn(vec2(hu*300.+hv*90.,hv*540.-hu*70.)):vn(vec2(P.x*760.+P.z*310.,P.y*760.-P.z*420.)); col*=mix(vec3(1.),mix(vec3(1.05,1.08,1.09),vec3(.97,.90,.89),n1),.55*ks*fair); col*=1.+ks*fz*.10*(n2-.5); H+=ks*fz*.00005*n2; sk=.05*(n1-.5);
  if(!head||hv>.6) return; float dx=abs(hu-.5),r1=fract(sin(sd*12.99)*437.5),ch=exp(-sq((dx-.083)/.04)-sq((hv-.345)/.042)),ns=exp(-sq(dx/.024)-sq((hv-.352)/.022)),ear=smoothstep(.045,.02,abs(dx-.235))*smoothstep(.07,.04,abs(hv-.36));
  thin=max(ear,max(.56*ns,.16*ch));
  float red=ks*fair*((.35+.65*r1)*(.8*ch+.7*ns)+.5*ear); col*=mix(vec3(1.),vec3(1.05,.82,.81),min(red,1.));
  float lp=ks*smoothstep(1.2,.75,el(vec2(hu,hv),vec2(.5,.4055),vec2(.042,.0165))),Z=dot(col,LU); col=mix(col,Z*vec3(1.5,.80,.78),lp*(fem?.34+.3*r1:.22)*fair); sk+=.13*lp;
  float ey=exp(-sq((dx-.09)/.035)-sq((hv-.305)/.014)); col*=mix(vec3(1.),vec3(.90,.88,.91),ey*ks*.7); sk+=.07*max(exp(-sq(dx/.05)-sq((hv-.2)/.035)),ns); }
 void mouthIn(inout vec3 col,float hu,float hv,float z){ if(z<31.5) return; float op=float((int(z+.5)>>5)&15)/15.,dx=abs(hu-.5),c=hv-(.405+.022*dx); if(op<.03||dx>.045) return; float m=smoothstep(.0013,.0008,abs(c))*smoothstep(.0,.2,op)*smoothstep(.045,.036,dx); col=mix(col,mix(vec3(.022,.006,.006),vec3(.34,.30,.26),smoothstep(-.0002,-.0006,c)*smoothstep(.25,.5,op)*smoothstep(.034,.022,dx)),m); }
 // stripes, checks, print, denim: col = cloth with its folds, sh = light and dark of the folds alone
 void cloth(inout vec3 col,inout float H,float sh,int tp,bool den,bool up,bool arm,float al,vec3 P,vec3 nk,float sd,vec4 w){
  if(up&&tp>0){ float s=arm?al:P.y,px=max(fwidth(s),1e-4),lt=step(.16,dot(textureLod(tVC,vec3(.25,.35,floor(vLa+.5)),uLodB+1.5).rgb,LU)*(vTu.r>=0.?dot(vTu,vec3(.33)):1.)); vec3 o=mix(vec3(.62,.61,.57),vec3(.016,.02,.035),lt)*sh;
   if(tp<3){ float p=tp==1?.046:.021,f=abs(fract(s/p)-.5)*p; if(!(P.y>nk.y-.13&&!arm&&tp==1)) col=mix(col,o,(1.-smoothstep(-px,px,f-p*(tp==1?.2:.16)))*.92); }
   else if(tp==3){ if(!arm&&P.z>nk.z){ vec2 q=(P.xy-vec2(0.,nk.y-.235))/vec2(.088,.075); float a=0.,k=fract(sd*.37); if(k<.34){ float r=length(q); a=smoothstep(1.,.96,r)*step(.32,abs(fract(r*2.4+sd*.3)-.5)+.12)*step(.0,q.y+.55); } else if(k<.67){ vec2 c=floor(vec2(q.x*7.,q.y*2.6+.2)); a=step(abs(q.x),.95)*step(abs(q.y),.62)*step(.24,h2(c+sd))*step(.22,fract(q.y*2.6+.2))*step(.16,fract(q.x*7.)); } else a=step(abs(q.x)*1.1+abs(q.y-.1)*.9,.62+.2*vn(q*5.+sd)); col=mix(col,mix(o,vec3(.36,.11,.06)*sh,step(.8,fract(sd*.61))),a*(.72+.28*w.x)); } }
   else if(tp==4) col*=.8+.4*vn(vec2(arm?atan(P.z,P.y)*160.:P.x*420.,s*150.))*clamp(1.6-px*300.,0.,1.)+.2*clamp(px*300.-.6,0.,1.);
   else if(tp==5){ float x=arm?atan(P.z-nk.z,P.y-1.2)*.1:P.x,u=abs(fract(s/.052)-.5),v=abs(fract(x/.052)-.5),e=max(px,fwidth(x))/.052; float a=smoothstep(e,-e,u-.17),b=smoothstep(e,-e,v-.17); col=mix(col,o,(a+b)*.4); }
   else if(tp==6){ if(arm) col=o; } }
  if(up){ float s=arm?al:P.y,px=max(fwidth(s),1e-4); col*=1.+.13*clamp(1.6-px*620.,0.,1.)*(vn(vec2(arm?atan(P.z,P.y-1.2)*90.:P.x*640.+P.z*400.,s*640.))-.5);
  }
  if(den){ float f=smoothstep(.42,.62,w.y); if(P.y<.92&&P.y>.2) col*=mix(1.,1.32,f*smoothstep(.035,.0,abs(abs(P.x)-.105))*step(0.,P.z+.02)); col*=.9+.2*vn(vec2(P.x*700.+P.y*300.,P.y*260.)); }
 }
`
