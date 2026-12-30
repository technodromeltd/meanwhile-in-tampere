import * as THREE from 'three'
// What a driving mirror shows: the houses that really stand behind the vehicle (their distance and height, felt out in 64 directions, a few in every picture),
// the sky of the hour, the road running away, street lamps and lit windows at night. No second picture of the town is drawn, so it costs next to nothing.
const N = 64,
  SPAN = 2.4,
  D = new Float32Array(N * 4)
for (let i = 0; i < N; i++) D.set([1, 0, 0.5, 0], i * 4)
const tex = new THREE.DataTexture(D, N, 1, THREE.RGBAFormat, THREE.FloatType)
tex.minFilter = tex.magFilter = THREE.NearestFilter
tex.needsUpdate = true
export const RU = { tRe: { value: tex }, uRe: { value: new THREE.Vector4(0, 0, 0, 0) } } // way made in metres, night, height of the eye over the road, wet or snow
let k = 0
export function rearLook(W, x, y, z, a, way, night, up, snow) {
  RU.uRe.value.set(way, night, up, snow)
  for (let n = 0; n < 5; n++, k = (k + 1) % N) {
    const az = ((k + 0.5) / N - 0.5) * SPAN,
      dx = Math.sin(a + az),
      dz = Math.cos(a + az),
      o = k * 4
    let d = 5,
      h = null
    for (; d < 170; d += 2.2 + d * 0.05) if ((h = W.house(x + dx * d, z + dz * d, y + 1))) break
    D[o] = Math.min(1, d / 170)
    D[o + 1] = h ? Math.min(3, (Math.max(3, Math.min(60, h[0] - y)) - up) / d) : 0.12 // no house: a line of trees far off
    D[o + 2] = h ? Math.abs(Math.sin(h[1] * 12.9898 + h[2] * 78.233) * 43758.5453) % 1 : -1
    D[o + 3] = az
  }
  tex.needsUpdate = true
}
// l: direction in the space of the vehicle, +z behind it; hz: colour of the horizon
export const REAR = `uniform sampler2D tRe; uniform vec4 uRe; float rh_(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
 vec3 rearV(vec3 l,vec3 hz,float side){ float e=l.y/max(length(l.xz),.05),az=atan(l.x,l.z),nt=uRe.y; vec4 s=texture2D(tRe,vec2(clamp(az/${SPAN.toFixed(1)}+.5,.004,.996),.5)); float d=s.x*170.,tp=s.z<0.?.042+.020*sin(az*23.+uRe.x*.01)+.013*sin(az*61.+1.)+.006*sin(az*170.):s.y; vec3 wl=mix(vec3(dot(hz,vec3(.3333))),hz,.3);
  vec3 c=hz*mix(vec3(1.),vec3(.46,.66,1.),clamp(e*1.6,0.,1.))*1.05;
  if(e>-uRe.z/d&&e<tp){ float y=e*d+uRe.z,x=az*d; if(s.z<0.) c=mix(vec3(.030,.052,.018)*(.7+.6*rh_(floor(vec2(x*.7,y*.9)))),vec3(.5),.12+.25*uRe.w)*wl*1.1; else {
    vec3 w=s.z<.3?vec3(.30,.135,.085):s.z<.55?vec3(.52,.45,.33):s.z<.8?vec3(.48,.47,.44):vec3(.36,.30,.25); vec2 g=vec2(x/3.1,y/3.2),f=fract(g),i=floor(g); float px=fwidth(g.x)+fwidth(g.y),wi=step(.28,f.x)*step(f.x,.72)*step(.28,f.y)*step(f.y,.80); wi=mix(wi,.23,clamp(px*1.6-.2,0.,1.));
    c=mix(w,vec3(.055,.065,.075),wi)*wl*(.70+.25*s.z); c+=wi*vec3(1.,.72,.40)*nt*step(.62,rh_(i+s.z*37.))*.55; c=mix(c,hz*.8,clamp(d/420.,0.,.4)); } }
  else if(e<0.){ float D_=min(uRe.z/max(-e,.004),400.),x=tan(clamp(az,-1.4,1.4))*D_,zz=D_-uRe.x; float ax=abs(x+1.7); vec3 r=ax<4.2?vec3(.115,.115,.118):ax<4.45?vec3(.33,.32,.31):ax<7.5?vec3(.20,.185,.17):vec3(.15,.155,.11); r*=.85+.3*rh_(floor(vec2(x*3.,zz*1.5)))*clamp(12./D_,0.,1.)+.12;
    if(abs(x+1.7)<.07&&fract(zz/9.)<.35) r=vec3(.62); r=mix(r,vec3(.72,.76,.82)*(ax<3.6?.62:1.),uRe.w); c=r*wl*(1.15+.0*side); c=mix(c,hz*.75,clamp(D_/600.,0.,.4)); c+=r*vec3(1.,.78,.5)*nt*.35*exp(-fract(D_/28.)*1.5); }
  if(nt>.02) for(int i=0;i<4;i++){ float q=16.+28.*float(i)-mod(-uRe.x,28.)*0.; for(int j=0;j<2;j++){ vec2 p=vec2((j==0?-7.2:4.)/q,5.6/q),v=vec2(tan(clamp(az,-1.3,1.3)),e)-p; c+=vec3(1.,.74,.42)*nt*(.010/(dot(v,v)*q*.9+.0016/q+.0006)*.09); } }
  return c; }`
