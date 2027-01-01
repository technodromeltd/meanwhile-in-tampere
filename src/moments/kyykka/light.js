import * as T from 'three'
// Two lanterns for a dark evening. A real lamp of three.js would make every material of the city compile again, so what belongs to the
// game adds their light itself, and the lawn below gets a pool: its own picture made brighter, with the shadows of pins and people in it.
const MOST = 21, // things that throw a shadow
  own = {
    uLa: { value: [new T.Vector4(), new T.Vector4()] }, // places in the space of the camera, w: strength
    uWarm: { value: new T.Color(1, 0.62, 0.3) }
  },
  pool = {
    uLa: { value: [new T.Vector4(), new T.Vector4()] }, // on the field
    uWarm: own.uWarm,
    uBl: { value: Array.from({ length: MOST }, () => new T.Vector4(0, 0, 0, 0)) }, // x, z, radius, 0
    uBh: { value: Array.from({ length: MOST }, () => new T.Vector2()) }, // lowest and highest point
    uN: { value: 0 }
  }
/** let a material of the game take part in the light of the lanterns */
export function lit(material) {
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey()
  material.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    Object.assign(s.uniforms, own)
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec4 uLa[2];\nuniform vec3 uWarm;\nvoid main() {')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        for (int i = 0; i < 2; i++) if (uLa[i].w > 0.) {
          vec3 l = uLa[i].xyz + vViewPosition;
          float d2 = dot(l, l), n = (dot(normal, l / sqrt(d2)) + .45) / 1.45;
          reflectedLight.directDiffuse += diffuseColor.rgb * uWarm * (3.2 * uLa[i].w * max(n, 0.) / (2. + d2));
        }`
      )
  }
  material.customProgramCacheKey = () => key + '|lantern'
  return material
}
/** lamps: [x, y above the ground, z] on the field; height(x, z) of the ground */
export function lawnLight(height) {
  const geo = new T.PlaneGeometry(22, 26, 30, 36).rotateX(-Math.PI / 2).translate(0, 0, -4),
    p = geo.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) + 0.02)
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: pool,
      transparent: true,
      depthWrite: false,
      // what is there already, times one plus this
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.DstColorFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader:
        'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec4 uLa[2],uBl[${MOST}]; uniform vec2 uBh[${MOST}]; uniform vec3 uWarm; uniform int uN; varying vec2 v;
      void main(){ vec3 c=vec3(0.);
       for(int i=0;i<2;i++){ vec4 l=uLa[i]; if(l.w<=0.) continue; vec2 d=l.xz-v; float d2=dot(d,d)+l.y*l.y, e=l.w*(l.y+.25)/sqrt(d2)/(.35+d2), dd=max(dot(d,d),1e-4), s=1.;
        for(int k=0;k<${MOST};k++){ if(k>=uN) break; vec4 b=uBl[k]; vec2 q=b.xy-v; float t=dot(q,d)/dd; if(t<-.02||t>1.) continue;
         float w=length(q-d*t), h=l.y*t, soft=b.z*(.35+1.6*t); s*=1.-.86*smoothstep(b.z+soft*.5,b.z-soft*.5,w)*smoothstep(uBh[k].x-.05,uBh[k].x+.02,h)*smoothstep(uBh[k].y+.03,uBh[k].y-.02,h); }
        c+=uWarm*e*s; }
       float edge=smoothstep(11.,7.5,abs(v.x))*smoothstep(13.,9.,abs(v.y+4.)); c*=7.*edge; gl_FragColor=vec4(c/(1.+c*.09),1.); }`
    })
  )
  m.renderOrder = 1
  m.frustumCulled = false
  m.visible = false
  return m
}
const w_ = new T.Vector3()
/** lamps: two [x, y, z] in the space of root; power 0..1; things: [[x, z, radius, low, high], ...] */
export function shine(root, lamps, power, flicker, camera, things, height) {
  lamps.forEach((l, i) => {
    const k = power * (i ? 5.5 : 3.6) * flicker[i]
    pool.uLa.value[i].set(l[0], l[1], l[2], k)
    w_.set(l[0], l[1] + height(l[0], l[2]), l[2])
    root.localToWorld(w_).applyMatrix4(camera.matrixWorldInverse)
    own.uLa.value[i].set(w_.x, w_.y, w_.z, k)
  })
  if (!power) return
  const n = Math.min(MOST, things.length)
  pool.uN.value = n
  for (let i = 0; i < n; i++) {
    const [x, z, r, lo, hi] = things[i]
    pool.uBl.value[i].set(x, z, r, 0)
    pool.uBh.value[i].set(lo, hi)
  }
}
/** the lanterns are out while nobody looks at this lawn */
export function dark() {
  for (const u of [own, pool]) for (const l of u.uLa.value) l.w = 0
}
