import { opened } from './later.js'
import { fetchPacked } from './packed.js'
import { groundDetail } from './groundDetail.js'
import { generatedSurfaces } from './generatedSurfaces.js'
import { loadGrain, grainGLSL, replacementGLSL } from './grain.js'
import { LAWNV } from './lawnv.js'
import { NATG, FLOORS } from './nature.glsl.js'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { QUAL } from './quality.js'
import { Tex, pack } from './texgpu.js'
import { Lane } from './gpuq.js'
// Scanned surfaces (CC0) packed into the two texture arrays the shaders share:
//  tD = albedo in sRGB, roughness in alpha     tN = normal x, normal y, height, cavity shade
// Rows are stored bottom first, so v points up in the picture, which is what the +Y normals expect.
// Without the files loadMaterials returns null and the generated textures of textures.js stay in use.
export const PH = { base: import.meta.env.BASE_URL + 'photo/', on: false }
if (new URLSearchParams(location.search).has('nophoto')) PH.off = true
export const getJSON = async (u) => {
  if (PH.off) return null
  try {
    const r = await (/\b(walls|lines|net)\.json$/.test(u) ? fetchPacked(u) : fetch(u))
    return r.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json() : null
  } catch {
    return null
  }
}
export const getBitmap = async (u, w, h) => {
  const r = await fetch(u)
  if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) throw new Error(u + ' ' + r.status)
  return createImageBitmap(await r.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    ...(w ? { resizeWidth: w, resizeHeight: h || w, resizeQuality: 'high' } : {})
  })
}
export const bmpTex = (b, srgb) => {
  const t = new THREE.Texture(b)
  t.flipY = false
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}
// Empty 2D array texture that shaders can draw into layer by layer; done() builds the smaller sizes.
export class ArrayTarget {
  constructor(r, w, h, n, { srgb = false, aniso = 1, format = THREE.RGBAFormat } = {}) {
    this.r = r
    this.rt = new THREE.WebGLArrayRenderTarget(w, h, n, {
      format,
      type: THREE.UnsignedByteType,
      colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      anisotropy: aniso,
      generateMipmaps: false,
      depthBuffer: false
    })
    this.q = new FullScreenQuad()
  }
  draw(mat, layer) {
    const o = this.r.getRenderTarget(),
      a = this.r.autoClear
    this.r.autoClear = false
    this.q.material = mat
    this.r.setRenderTarget(this.rt, layer)
    this.q.render(this.r)
    this.r.setRenderTarget(o)
    this.r.autoClear = a
  }
  // draw() still works after done(); renew() makes the smaller sizes again
  renew() {
    const gl = this.r.getContext(),
      p = this.r.properties.get(this.rt.texture)
    this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, p.__webglTexture)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  }
  done() {
    this.renew()
    this.q.dispose()
    return this.rt.texture
  }
}
const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  raw = { depthTest: false, depthWrite: false, toneMapped: false, vertexShader: vs }
const EXTRA = ['asphalt_cracked', 'granite_kerb', 'yellow_brick', 'snow_slush', 'sett_fan'],
  ALIAS = {
    asphalt_cracked: 'asphalt',
    granite_kerb: 'concrete',
    yellow_brick: 'red_brick',
    snow_slush: 'snow_trampled',
    sett_fan: 'sett',
    moss: 'forest_floor',
    needles: 'forest_floor',
    litter: 'forest_floor'
  }
// Phones: the same two arrays, made in the workers. Colours are packed (32 MB become 8), the small relief array stays as it is.
async function packed(r, base, L, macro, n, nN, an) {
  const D = new Tex(r, n, n, L.length, { srgb: true, an, wrap: true }),
    N = new Tex(r, nN, nN, L.length + 1, { an, wrap: true, plain: true }),
    lane = new Lane(0),
    o = { w: nN, h: nN, fmt: -1, flip: true }
  await Promise.all([
    ...L.map(async (m, k) => {
      const f = m.files,
        q = await pack({
          src: [f.color, f.orm, f.normal].map((x) => base + x),
          use: [0, 1],
          w: n,
          h: n,
          fmt: D.fmt,
          mix: 0x5210,
          light: true,
          flip: true,
          p: 0,
          more: [{ ...o, use: [1, 2], mix: 0x0254 }]
        })
      await Promise.all([D.put(k, q.lv, lane), N.put(k, q.more[0], lane)])
    }),
    N.fill(L.length, base + macro, { ...o, p: 0 }, lane)
  ])
  return { D: D.tex, N: N.tex }
}
// The terrain already uses 16 samplers. Store both linear channels of
// each original material in adjacent layers of a single RGBA8 array.
// late: names that nobody sees before the start page opens; until then `stand(name)`, the small generated picture, is drawn large.
async function closeScans(renderer, base, catalog, aniso, late, stand) {
  const target = new ArrayTarget(renderer, 1024, 1024, catalog.length * 2, { aniso })
  const mat = new THREE.ShaderMaterial({
    ...raw,
    uniforms: { source: { value: null }, orm: { value: null }, part: { value: 0 } },
    fragmentShader: `uniform sampler2D source,orm;
      uniform int part;
      varying vec2 v;
      void main(){
        if(part==2){ gl_FragColor=texture2D(source,v); return; }
        vec2 p=vec2(v.x,1.-v.y);
        vec3 a=texture2D(source,p).rgb,b=texture2D(orm,p).rgb;
        gl_FragColor=part==1 ? vec4(a.xy,b.b,b.r) : vec4(a,b.g);
      }`
  })
  const { source, orm, part } = mat.uniforms
  const scan = async (i, turn = (f) => f()) => {
    const maps = []
    try {
      for (const key of ['color', 'normal', 'orm'])
        maps.push(bmpTex(await getBitmap(base + catalog[i].files[key]), key === 'color'))
      await turn(() => {
        orm.value = maps[2]
        for (const j of [0, 1]) {
          source.value = maps[j]
          part.value = j
          target.draw(mat, 2 * i + j)
        }
      })
    } finally {
      source.value = orm.value = null // a closed picture must not be sent to the graphics card again by the next drawing
      for (const map of maps) {
        map.image.close()
        map.dispose()
      }
    }
  }
  const end = () => {
    mat.dispose()
    target.q.dispose()
  }
  try {
    for (const [i, m] of catalog.entries()) {
      if (!late.includes(m.name)) {
        await scan(i)
        continue
      }
      part.value = 2
      stand(m.name).forEach((pixels, j) => {
        const n = Math.sqrt(pixels.length / 4),
          t = new THREE.DataTexture(pixels, n, n)
        if (!j) t.colorSpace = THREE.SRGBColorSpace
        t.magFilter = t.minFilter = THREE.LinearFilter
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.needsUpdate = true
        source.value = t
        target.draw(mat, 2 * i + j)
        t.dispose()
      })
    }
    target.renew()
  } catch (error) {
    target.rt.dispose()
    end()
    throw error
  }
  if (late.length)
    PH.late = opened.then(async () => {
      const lane = new Lane(6),
        turn = (f) => lane.add(f, 12e6)
      for (const [i, m] of catalog.entries())
        if (late.includes(m.name)) await scan(i, turn).catch((e) => console.warn(m.name, e.message))
      await turn(() => target.renew())
      end()
    })
  else end()
  return target.rt.texture
}
// others wait on PH.ready before they ask PH.on: the list is known long before the pictures are, so shaders and walls need not wait for them
export const loadMaterials = (renderer, aniso) => {
  let known
  PH.ready = new Promise((r) => (known = r))
  const p = load(renderer, aniso, known)
  p.then(known, known)
  return p
}
async function load(
  renderer,
  aniso,
  known,
  mode = new URLSearchParams(location.search).get('grain') ?? 'mixed',
  reuse = null
) {
  if (PH.off) return null
  // A low-tier device already has compressed scan arrays. Keep that
  // fallback instead of allocating the desktop close-up set there.
  if (mode === 'mixed' && QUAL.low) mode = 'full'
  const base = PH.base + 'materials/'
  const [J, tGrain] = await Promise.all([getJSON(base + 'materials.json'), reuse || loadGrain(renderer, mode)])
  const full = (mode === 'full' || mode === 'all' || mode === 'mixed') && tGrain?.image.depth === 3
  if (!J) {
    if (!reuse) tGrain?.dispose()
    return null
  }
  try {
    const all = J.materials,
      by = Object.fromEntries(all.map((m) => [m.name, m])),
      catalog = [
        ...J.layer_order.map((n) => by[n]),
        ...(QUAL.low ? [] : [...EXTRA.map((n) => by[n]).filter(Boolean), ...FLOORS])
      ],
      n = QUAL.low ? 512 : 1024,
      nN = QUAL.low ? 256 : 1024
    // Physical layers come first. The remaining IDs have metadata for tint
    // and scale, but are never fetched or allocated in the scan arrays.
    const removed = new Set(full ? ['red_brick', 'asphalt', 'asphalt_cracked', 'granite_kerb'] : [])
    const L = catalog.filter((m) => !removed.has(m.name)),
      mac = L.length
    const logical = L.concat(catalog.filter((m) => removed.has(m.name)))
    const id = (q) => {
        let k = logical.findIndex((m) => m.name === q)
        return k < 0 ? logical.findIndex((m) => m.name === ALIAS[q]) : k
      },
      f = (x) => {
        const s = String(+(+x).toFixed(5))
        return /[.e]/.test(s) ? s : s + '.'
      }
    PH.layers = L.map((m) => m.name)
    PH.on = true
    PH.hollows = () => getBitmap(base + J.macro.file, 256)
    const adaptive = mode === 'all'
    PH.glsl =
      (adaptive ? '#define ADAPTIVE_GROUND\n' : '') +
      `#define PHOTO\n${[...J.layer_order, ...EXTRA, ...FLOORS.map((m) => m.name)].map((q) => `#define L_${q.toUpperCase()} ${id(q)}`).join('\n')}\n#define L_MACRO ${mac}\n${QUAL.low ? '' : '#define HITEX\n'}const float LS[${logical.length}]=float[${logical.length}](${logical.map((m) => f(1 / m.size_m)).join(',')});\nconst vec3 LM[${logical.length}]=vec3[${logical.length}](${logical.map((m) => `vec3(${m.mean_albedo_linear.map(f).join(',')})`).join(',')});\n` +
      (tGrain ? grainGLSL(tGrain) : '') +
      (full ? replacementGLSL : '') +
      GL
    if (full && mode === 'mixed') {
      let generated
      try {
        generated = await generatedSurfaces(renderer, PH.layers, 256, aniso, tGrain.userData.tiles)
        const names = ['sett', 'red_clinker', 'snow', 'snow_trampled', 'snow_slush']
        const close = await closeScans(
          renderer,
          base,
          names.map((name) => by[name]),
          aniso,
          new URLSearchParams(location.search).has('winter') ? [] : names.filter((name) => name.startsWith('snow')),
          (name) => generated.tile(PH.layers.indexOf(name))
        )
        const slots = PH.layers.map((name) => names.indexOf(name))
        PH.glsl = '#define MIXED_GROUND\n' + `const int scanSlot[${mac}]=int[${mac}](${slots.join(',')});\n` + PH.glsl
        PH.hollows = generated.hollows
        if (!reuse) tGrain.dispose()
        known()
        return { tD: generated.tD, tN: generated.tN, tGrain: close }
      } catch (error) {
        generated?.tD.dispose()
        generated?.tN.dispose()
        console.warn('Using default materials after mixed surface load failed', error)
      }
    }
    if (full && mode === 'all') {
      try {
        const { tD, tN, hollows } = await generatedSurfaces(renderer, PH.layers, QUAL.low ? 128 : 256, aniso)
        PH.hollows = hollows
        known()
        return { tD, tN, tGrain }
      } catch (error) {
        console.warn('Using three-surface replacement because the generated bundle failed', error)
      }
    }
    known()
    const small = QUAL.low ? await packed(renderer, base, L, J.macro.file, n, nN, aniso) : null,
      D = small || new ArrayTarget(renderer, n, n, L.length, { srgb: true, aniso }),
      N = small || new ArrayTarget(renderer, nN, nN, L.length + 1, { aniso })
    const mk = (f) =>
      new THREE.ShaderMaterial({
        ...raw,
        uniforms: { a: { value: null }, b: { value: null } },
        fragmentShader: 'uniform sampler2D a,b; varying vec2 v; void main(){ vec2 p=vec2(v.x,1.-v.y); ' + f + ' }'
      })
    const mD = mk('gl_FragColor=vec4(texture2D(a,p).rgb,texture2D(b,p).g);'),
      mN = mk('vec4 o=texture2D(b,p); gl_FragColor=vec4(texture2D(a,p).xy,o.b,o.r);'),
      mM = mk('gl_FragColor=vec4(texture2D(a,p).rgb,1.);')
    // Snow in summer, and ground that the start point does not have: one colour each until the start page is open
    const Q = new URLSearchParams(location.search)
    const wait = (m) =>
      FLOORS.includes(m) ||
      /^(ballast|sand|bedrock|meadow)$/.test(m.name) ||
      (/^(snow|ice)/.test(m.name) && !Q.has('winter'))
    const later = small ? [] : L.filter(wait)
    const plain = (m, k) => {
      const [r, g, b] = m.mean_albedo_linear,
        s = (v) => (v < 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055),
        one = (...c) => {
          const t = new THREE.DataTexture(new Uint8Array([...c.map((v) => Math.round(v * 255)), 255]), 1, 1)
          t.needsUpdate = true
          return t
        }
      const tc = one(s(r), s(g), s(b)),
        tn = one(0.5, 0.5, 1),
        tr = one(1, 0.85, 0.5)
      tc.colorSpace = THREE.SRGBColorSpace
      mD.uniforms.a.value = tc
      mD.uniforms.b.value = mN.uniforms.b.value = tr
      mN.uniforms.a.value = tn
      D.draw(mD, k)
      N.draw(mN, k)
      for (const t of [tc, tn, tr]) t.dispose()
    }
    const put = async (m, k, turn = (f) => f()) => {
      const [c, o, r] = await Promise.all([
          getBitmap(base + m.files.color, n < 1024 ? n : 0),
          getBitmap(base + m.files.normal, nN < 1024 ? nN : 0),
          getBitmap(base + m.files.orm, n < 1024 ? n : 0)
        ]),
        tc = bmpTex(c, true),
        tn = bmpTex(o),
        tr = bmpTex(r)
      await turn(() => {
        mD.uniforms.a.value = tc
        mD.uniforms.b.value = tr
        D.draw(mD, k)
        mN.uniforms.a.value = tn
        mN.uniforms.b.value = tr
        N.draw(mN, k)
      })
      for (const t of [tc, tn, tr]) t.dispose()
      for (const b of [c, o, r]) b.close()
    }
    if (!small) {
      const now = L.flatMap((m, k) => (later.includes(m) ? [] : [k]))
      for (const m of later) plain(m, L.indexOf(m))
      const work = async () => {
        while (now.length) {
          const k = now.shift()
          await put(L[k], k)
        }
      }
      await Promise.all([1, 2, 3, 4].map(work))
      const mb = await getBitmap(base + J.macro.file, nN < 1024 ? nN : 0),
        mt = bmpTex(mb)
      mM.uniforms.a.value = mt
      N.draw(mM, mac)
      mt.dispose()
      mb.close()
    }
    const tD = small ? small.D : D.done(),
      tN = small ? small.N : N.done()
    const end = () => [mD, mN, mM].forEach((m) => m.dispose())
    if (later.length)
      PH.late = opened.then(async () => {
        const lane = new Lane(6),
          turn = (f) => lane.add(f, 12e6)
        for (const m of later) await put(m, L.indexOf(m), turn).catch((e) => console.warn(m.name, e.message))
        await turn(() => D.renew())
        await turn(() => N.renew())
        end()
      })
    else end()
    return { tD, tN, tGrain }
  } catch (e) {
    if (!reuse) tGrain?.dispose()
    console.warn('scanned surfaces not available, using generated ones', e.message)
    PH.on = false
    return null
  }
}
// p is always in metres. *_d returns linear albedo and roughness, *_n returns normal xy (-1..1), height and cavity shade.
const GL = `
vec4 pd(vec2 p,int l){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ vec4 d0,n0; packedSurface(p,l,dFdx(p),dFdy(p),d0,n0); return d0; }
#endif
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
 if(scanSlot[l]>=0){ vec4 d=texture(tGrain,vec3(p*LS[l],float(2*scanSlot[l]+0))); return d; }
#endif
 return texture(tD,vec3(p*LS[l],float(l))); }
vec4 pn(vec2 p,int l){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ vec4 d0,n0; packedSurface(p,l,dFdx(p),dFdy(p),d0,n0); return n0; }
#endif
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
 if(scanSlot[l]>=0){ vec4 n=texture(tGrain,vec3(p*LS[l],float(2*scanSlot[l]+1))); return vec4(n.xy*2.-1.,n.zw); }
#endif
 vec4 n=texture(tN,vec3(p*LS[l],float(l))); return vec4(n.xy*2.-1.,n.zw); }
vec4 pdg(vec2 p,int l,vec2 dx,vec2 dy){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ vec4 d0,n0; packedSurface(p,l,dx,dy,d0,n0); return d0; }
#endif
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
 if(scanSlot[l]>=0){ vec4 d=textureGrad(tGrain,vec3(p*LS[l],float(2*scanSlot[l]+0)),dx*LS[l],dy*LS[l]); return d; }
#endif
 return textureGrad(tD,vec3(p*LS[l],float(l)),dx*LS[l],dy*LS[l]); }
vec4 png(vec2 p,int l,vec2 dx,vec2 dy){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ vec4 d0,n0; packedSurface(p,l,dx,dy,d0,n0); return n0; }
#endif
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
 if(scanSlot[l]>=0){ vec4 n=textureGrad(tGrain,vec3(p*LS[l],float(2*scanSlot[l]+1)),dx*LS[l],dy*LS[l]); return vec4(n.xy*2.-1.,n.zw); }
#endif
 vec4 n=textureGrad(tN,vec3(p*LS[l],float(l)),dx*LS[l],dy*LS[l]); return vec4(n.xy*2.-1.,n.zw); }
vec3 macro(vec2 p){ return texture(tN,vec3(p,float(L_MACRO))).rgb; }
vec3 macrog(vec2 p,vec2 dx,vec2 dy,float s){ return textureGrad(tN,vec3(p*s,float(L_MACRO)),dx*s,dy*s).rgb; }
// Two shifted copies chosen by a slow noise: no visible repeat. Only for surfaces without a pattern.
float farG_=0.; // 1: so far off that the ground shows the picture from the air only; the mean of the surface will do
void lay2(vec2 p,int l,vec2 dx,vec2 dy,out vec4 d,out vec4 n){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ packedSurface(p,l,dx,dy,d,n); return; }
#endif

 if(farG_>.5){ d=textureLod(tD,vec3(.5,.5,float(l)),16.); n=textureLod(tN,vec3(.5,.5,float(l)),16.); n.xy=n.xy*2.-1.; return; }
#ifdef HITEX
 if(dot(dx,dx)+dot(dy,dy)>.02){ d=pdg(p,l,dx,dy); n=png(p,l,dx,dy); return; } // a pixel over 14 cm: the grain is gone, one copy will do
 float k=textureLod(tW,p*.037,1.).a*7.; float i=floor(k),f=k-i; vec2 a=fract(sin(vec2(i*3.1+1.,i*7.7+2.))*43.7)/LS[l],b=fract(sin(vec2(i*3.1+4.1,i*7.7+9.7))*43.7)/LS[l];
 vec4 d1=pdg(p+a,l,dx,dy),d2=pdg(p+b,l,dx,dy); f=smoothstep(.25,.75,f-.35*(d1.g-d2.g)/max(LM[l].g,.05)*.3); d=mix(d1,d2,f); n=f<.02?png(p+a,l,dx,dy):f>.98?png(p+b,l,dx,dy):mix(png(p+a,l,dx,dy),png(p+b,l,dx,dy),f);
#else
 d=pdg(p,l,dx,dy); n=png(p,l,dx,dy);
#endif
}
void lay1(vec2 p,int l,vec2 dx,vec2 dy,out vec4 d,out vec4 n){
#ifdef REPLACE_SURFACES
 if(l>=L_MACRO){ packedSurface(p,l,dx,dy,d,n); return; }
#endif
 if(farG_>.5){ d=textureLod(tD,vec3(.5,.5,float(l)),16.); n=textureLod(tN,vec3(.5,.5,float(l)),16.); n.xy=n.xy*2.-1.; return; } d=pdg(p,l,dx,dy); n=png(p,l,dx,dy); }
${LAWNV}#ifdef L_RED_CLINKER
${groundDetail}
// Laukontori: light setts and strips of red clinker; the same on the quay (river3d.js)
float toriQ(vec2 p){ return smoothstep(1.5,0.,max(abs(p.x+97.)-41.,abs(p.y-395.)-42.)); }
void tori(vec2 p,vec2 gx,vec2 gy,out vec4 d,out vec4 n){ float w=sqrt(length(gx)*length(gy)),s=smoothstep(-.002-w*.1,.002+w*.1,abs(fract(dot(p,vec2(.23,.973))/11.)-.5)-.29); vec4 a,b,e,f; marketPair(p,gx,gy,s,a,e,b,f); vec3 m=macrog(p,gx,gy,.027); a.rgb*=vec3(1.22,1.10,.98)*(.72+.56*m.r); b.rgb=mix(vec3(dot(b.rgb,vec3(.4,.4,.2))),b.rgb,.72)*vec3(1.62,1.72,1.72)*(.72+.5*m.g); d=mix(a,b,s); n=mix(e,f,s); }
#endif
`

// ---------------------------------------------------------------- ground with scanned surfaces (needs PH.glsl)
export const groundGLSL = `
 vec2 p=vW.xz, gx=dFdx(p), gy=dFdy(p); vec2 su=(p-uO.xy)/uO.z; vec4 s4_=texture2D(tS,su); vec3 s=s4_.rgb; float wd=(s4_.a*255.-64.)*.007853-.5; vec4 mi=texture2D(tMisc,wuv(p)); float ao=mi.a;
 // smooth class borders near the eye: a cubic filter over pixels of one metre (kerbs.js builds the kerb stones on the same line)
 float near_=smoothstep(170.,130.,length(p-cameraPosition.xz)); if(near_>0.){ float lv=log2(float(textureSize(tS,0).x)/uO.z); vec2 q=su*uO.z-.5,f=fract(q),i=q-f,f2=f*f,f3=f2*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,g1=1.-w0-w1,g0=w0+w1; vec2 a=(i-.5+w1/g0)/uO.z,b=(i+1.5+w3/g1)/uO.z; s=mix(s,(textureLod(tS,a,lv).rgb*g0.x+textureLod(tS,vec2(b.x,a.y),lv).rgb*g1.x)*g0.y+(textureLod(tS,vec2(a.x,b.y),lv).rgb*g0.x+textureLod(tS,b,lv).rgb*g1.x)*g1.y,near_); }
  // Behind a kerb, extend only mapped paving or lawn. An unclassified
  // asphalt shoulder can have faint green/blue residue from filtering.
  float er_=s.r; if(uEd>.5){ float q=max(0.,s.r-.06),lawn=smoothstep(-.06,.06,s.b-s.g);
    s.r-=q; s.gb+=q*smoothstep(.12,.30,max(s.g,s.b))*vec2(1.-lawn,lawn); }
  vec4 lm=texture2D(tLamp,luv(p)); float ld=(lm.g*2.-1.)*12.,hw=lm.b*16.,tb=smoothstep(.60,.70,lm.a);
 float dist=length(vW-cameraPosition), mid=texture2D(tW,p*.031+.4).a; farG_=step(230.,dist)*step(uSnow,.01)*step(uWet,.01);
 float mg_=max(1.,.13/max(length(gx),1e-5)); vec3 ma=macrog(p,gx*mg_,gy*max(1.,.13/max(length(gy),1e-5)),.02703), mb=macrog(p.yx+vec2(3.3,9.1),gx.yx*mg_,gy.yx*max(1.,.13/max(length(gy),1e-5)),.0885);
  float lq=smoothstep(1.5,0.,max(abs(p.x+97.)-41.,abs(p.y-395.)-42.))*(1.-smoothstep(.3,.6,s.r))*(1.-smoothstep(.2,.6,s.b)),kf=smoothstep(1.,0.,max(abs(p.x+88.)-56.,abs(p.y-42.)-24.))*(1.-smoothstep(.3,.6,s.r)); // Laukontori, the old half of Keskustori
  { float sb_=smoothstep(.915,.86,vWN.y+(mid-.5)*.05)*(1.-smoothstep(.3,.6,s.r))*(1.-smoothstep(.42,.58,lm.r))*(1.-lq); s.b=max(s.b,sb_); s.g*=1.-sb_; mi.r=max(mi.r,sb_*.62*smoothstep(.90,.80,vWN.y)); }
  float lb_=s.b,lr_=mix(.34,1.,smoothstep(.25,.6,max(mi.b,mi.r))); // a lawn beside asphalt ends in a line, beside gravel and in the woods it frays
  vec2 groundNoise=texture2D(tW,p*.47).ba;
  float e=.018+min(dist,130.)*.0014,fine=texture2D(tW,p*1.3).b,kq=smoothstep(1.,0.,max(abs(p.x+70.)-62.,abs(p.y-105.)-52.)),sb=s.b+smoothstep(.02,.22,s.b)*smoothstep(.99,.80,s.b)*((mid-.5)*.22+(mb.g-.5)*.42+((groundNoise.x-.5)*.42+(fine-.5)*.5)*smoothstep(60.,14.,dist))*lr_,R=smoothstep(.5-e,.5+e,s.r);
 // Haemeenkatu (red channel of the lamp map): dark setts where trams and cars go, red-brown granite slabs on the footways
  float hk=smoothstep(.42,.58,lm.r),rd=hk*smoothstep(.28,.33,lm.a+uSnow*((mb.g-.5)*.12+(fine-.5)*.07)); R=max(R*smoothstep(4.,7.,length(p-vec2(166.,41.5))),rd); tb=max(tb,R*max(hk,kq)); // Keskustori: setts too
 float G=max(smoothstep(.5-e,.5+e,s.g),max(max(lq,kf),hk)*(1.-smoothstep(.4,.6,s.b)))*(1.-R),eb=e*1.6+.10*smoothstep(40.,8.,dist),B=smoothstep(.5-eb,.5+eb,sb)*(1.-R)*(1.-G),Y=max(0.,1.-R-G-B),pxl=sqrt(length(gx)*length(gy))+1e-4;
  // across the driving lane, metres from its middle
 float lc=max(1.,floor(hw*2./3.5+.5)),lw=hw*2./lc,xl=(fract((ld+hw)/max(lw,.1))-.5)*lw,onr0_=R*(1.-smoothstep(hw-.5,hw+.2,abs(ld)))*step(1.,hw),onr=onr0_*smoothstep(.0,.075,lm.r),wt=(1.-smoothstep(.14,.44,abs(abs(xl)-.78)))*onr*(1.-tb);
 vec4 D=vec4(0.),N=vec4(0.),d,n,d2,n2; vec3 M=vec3(0.); vec3 mm; float rk_=0.,fi_=0.,rm_=0.; bool out_=uO.z>800.; ${NATG.read} // rock and field: only in the pictures of the outer tiles (uO.z 2048), see CONTRACT_CHANGES b1
  // asphalt lives: rectangular repairs, trenches cut along the street, cracks sealed with tar, dark stains; the same for streets, yards and car parks
  float gv_=0.,rp_=1.,rr_=0.; { float rf=smoothstep(75.,30.,dist)*(1.-tb)*max(smoothstep(.7,.95,s.r)*(1.-onr0_),(1.-R)*.8*smoothstep(.45,.15,s.g))*(1.-hk); if(rf>.01){ float px=.010+pxl*.8;
   vec2 rp=mat2(.98,.2,-.2,.98)*p/vec2(17.,9.),ri=floor(rp),rq=(fract(rp)-.5)*vec2(17.,9.); float rh=h2(ri+.5); if(rh<.46){ vec2 hs=vec2(.9+rh*7.,.6+fract(rh*37.)*1.9),b=hs-abs(rq-vec2(fract(rh*91.)*6.-3.,fract(rh*53.)*3.-1.5)); float bd=min(b.x,b.y),in_=smoothstep(-px,px,bd),tn_=fract(rh*171.); rp_*=1.+rf*in_*(tn_>.72?.13:-.10-.26*tn_); rp_*=1.-.34*rf*(1.-smoothstep(px,px*2.4,abs(bd)))*min(1.,.02/px+.3);  }
   rp_*=1.-.22*rf*smoothstep(.62,.80,mb.r)*smoothstep(.5,.7,fine*.3+ma.b*.7); } }
  if(R>.01){ if(tb<.999){
#ifdef REPLACE_SURFACES
    // Reuse the same noise as the lawn border above.
    roadSurface(p,gx,gy,groundNoise,d,n);
#else
    lay2(p,L_ASPHALT,gx,gy,d,n);
#endif
  } else { d=vec4(0.); n=vec4(0.); } mm=LM[L_ASPHALT]; /* what lies wholly under another surface is not looked up */ float pl_=mix(1.,rp_,1.-tb); d.rgb*=vec3(1.0,.985,.97)*pl_; d.a+=rr_;
  if(tb>.01){ if(hk<.999) lay1(p,L_SETT,gx,gy,d2,n2); else { d2=vec4(0.); n2=vec4(0.); } d2*=vec4(.80,.79,.78,1.); d2.a=max(d2.a,.74); vec3 mt=LM[L_SETT]*.79; if(hk>.01){ vec2 q=vec2(dot(p,vec2(.1531,.9882)),dot(p,vec2(.9882,-.1531))); vec3 b=slabs(q,vec2(.215,.125),.0045,pxl); vec4 g=pdg(p,L_ASPHALT,gx,gy); float hh=mix(.5,b.y,smoothstep(.12,.05,pxl)); d2=mix(d2,vec4(mix(vec3(.158,.154,.150),vec3(.176,.160,.146),fract(hh*7.3))*(.74+.52*hh)*(.45+.55*g.rgb/LM[L_ASPHALT])*(1.-.60*b.x),.80+.1*b.x),hk); n2=mix(n2,vec4((vec2(b.y,fract(b.y*37.))-.5)*.07*(1.-b.x),1.-b.x,1.),hk); mt=mix(mt,vec3(.166,.157,.148),hk); } d=mix(d,d2,tb); n=mix(n,n2,tb); mm=mix(mm,mt,tb); }
  d.rgb*=1.+.20*wt*(.6+.8*ma.r)-.13*exp(-xl*xl*7.)*onr*(1.-tb); d.a-=.06*wt; D+=d*R; N+=n*R; M+=mm*R; }
 // Pavement. A full cover hides all of the ordinary paving and kerb lookup.
#ifdef GRANITE_SLAB
 float bakedCover = 0.;
#endif
 if(G>.01){
  d=vec4(0.); n=vec4(0.); mm=vec3(0.);
  if(max(hk,max(lq,kf)*(1.-hk))<=.999){
   float stn=smoothstep(.35,.65,mi.g),sq=smoothstep(7.5,10.5,abs(ld));
   if(stn<.99){ lay2(p*1.75,L_ASPHALT,gx*1.75,gy*1.75,d2,n2); d2.rgb=mix(LM[L_ASPHALT],d2.rgb,.55); n2.xy*=.5; d+=d2*vec4(vec3(1.16,1.135,1.105),1.)*(1.-stn); n+=n2*(1.-stn); mm+=LM[L_ASPHALT]*1.13*(1.-stn); { float pn_=abs(ld)-hw,q_=.02+pxl; d.rgb*=mix(1.,mix(1.,mix(.90,1.05,smoothstep(6.9-q_,6.9+q_,pn_)),smoothstep(3.4-q_,3.4+q_,pn_)),(1.-stn)*step(.5,hw)*smoothstep(11.9,11.4,abs(ld))); } }
   float a=stn*(1.-max(sq,tb)),b=stn*max(sq,tb);
   if(a>.01){ lay1(p,L_PAVERS,gx,gy,d2,n2); d+=d2*a; n+=n2*a; mm+=LM[L_PAVERS]*a; } if(b>.01){ lay1(p,L_SETT,gx,gy,d2,n2); d+=d2*b; n+=n2*b; mm+=LM[L_SETT]*b; }
   if(uEd>.5){ float wy_=floor(texelFetch(tLamp,ivec2(fract(luv(p))*vec2(textureSize(tLamp,0))),0).r*255.+.5),ks_=smoothstep(.0905-min(pxl*.03,.015),.0925+min(pxl*.03,.015),er_)*smoothstep(3.55,3.65,hw)*(1.-max(max(hk,kq),max(lq,kf)))*smoothstep(110.,70.,dist)*step(19.5,wy_)*step(length((p-vec2(230.,10.))/vec2(720.,560.)),1.)*step(.42,h1(wy_*3.7+floor(hw*4.+.5)));
    if(ks_>.01){ float ga_=(wy_-20.)*.0361103; mat2 gm_=mat2(cos(ga_),-sin(ga_),sin(ga_),cos(ga_))*1.15; lay1(gm_*p,L_SETT,gm_*gx,gm_*gy,d2,n2); n2.xy=n2.xy*gm_/1.15; d2.rgb*=vec3(.90,.89,.875)*(.82+.36*ma.g); d=mix(d,d2,ks_); n=mix(n,n2,ks_); mm=mix(mm,LM[L_SETT]*.89,ks_); }
   }
  }
  if(hk>.01){
   const mat2 axes = mat2(.9882,.1531,-.1531,.9882);
   const vec2 size = vec2(.42,.27);
   vec2 cell;
   vec3 slab = slabs(axes*p,size,.005,pxl,cell);
   float hh = mix(.5,slab.y,1.-smoothstep(.12,.3,pxl));
   vec3 tint = mix(mix(vec3(.108,.062,.048),vec3(.165,.100,.077),smoothstep(0.,.6,hh)),
                   vec3(.196,.132,.106),smoothstep(.6,1.,hh))*(.86+.28*fract(hh*17.));
   vec2 slope = (vec2(slab.y,fract(slab.y*37.))-.5)*.035;
   vec4 paving = vec4(0.);
#ifdef GRANITE_SLAB
   // One lookup for the whole stone, including its chipped rim and half
   // of the joint. Mirror per cell, rotating the slopes back to world XZ.
   bakedCover = hk*G*grainWeight(dist,gx,gy)*(1.-uSnow);
#ifdef REPLACE_SURFACES
   const float closeUp = 1.;
#else
   float closeUp = grainWeight(dist,gx,gy)*(1.-uSnow);
#endif
   if(closeUp>.001){
     vec2 flip = 2.*step(vec2(.5),vec2(slab.y,fract(slab.y*37.)))-1.;
     vec2 scale = flip/size;
     vec4 g = grainAt(cell*flip, (axes*gx)*scale, (axes*gy)*scale, 2., 1.);
     vec3 stone = mix(tint,vec3(.163,.138,.119),slab.x*.84);
     paving = vec4(stone*(1.+g.b),clamp(.8+g.a,.08,1.));
     slope += closeUp*((g.xy*flip)*axes);
   }
#endif
#ifndef REPLACE_SURFACES
#ifdef GRANITE_SLAB
   if(closeUp<.999)
#endif
   {
     vec3 scan = pdg(p,L_GRANITE_KERB,gx,gy).rgb;
     float sp = mix(1.,.66+.68*fine,1.-smoothstep(.004,.02,pxl));
     vec3 base = tint*(.30+.70*scan/LM[L_GRANITE_KERB])*sp;
     base = mix(base,vec3(.225,.185,.150)*(.75+.5*ma.g),slab.x*.75);
#ifdef GRANITE_SLAB
     paving = mix(vec4(base,.8),paving,closeUp);
#else
     paving = vec4(base,.8);
#endif
   }
#endif
   d = mix(d,paving,hk);
   n = mix(n,vec4(slope,.6-.3*slab.x,1.),hk);
   mm = mix(mm,vec3(.150,.095,.075),hk);
  }
   if(lq>.01){ float bz=dot(p,vec2(.23,.973)),sb2=smoothstep(-.002-pxl*.1,.002+pxl*.1,abs(fract(bz/11.)-.5)-.29); vec4 e1,e2,n4,n5; marketPair(p,gx,gy,sb2,e1,n4,e2,n5); e1.rgb*=vec3(1.22,1.10,.98)*(.72+.56*mb.r); e2.rgb=mix(vec3(dot(e2.rgb,vec3(.4,.4,.2))),e2.rgb,.72)*vec3(1.62,1.72,1.72)*(.72+.5*ma.g)*(.8+.4*fine); float w_=lq*(1.-hk); d=mix(d,mix(e1,e2,sb2),w_); n=mix(n,mix(n4,n5,sb2),w_); mm=mix(mm,mix(LM[L_SETT]*1.08,LM[L_RED_CLINKER]*1.68,sb2),w_); }
   if(kf>.01){ vec4 e1,n4; lay1(p,L_SETT_FAN,gx,gy,e1,n4); vec2 gq_=abs(fract(mat2(.988,-.153,.153,.988)*p/7.6)-.5)*7.6; float ln2=1.-smoothstep(.16,.16+pxl*1.5,3.8-max(gq_.x,gq_.y)); e1.rgb=mix(e1.rgb*vec3(1.06,1.,.93)*(.78+.44*mb.r),vec3(.235,.225,.205)*(.7+.6*fine),ln2*.75); float w_=kf*(1.-hk); d=mix(d,e1,w_); n=mix(n,n4,w_); mm=mix(mm,LM[L_SETT]*.93,w_); }
  D+=d*G; N+=n*G; M+=mm*G; }
 if(B>.01){ float md=smoothstep(.44,.60,ma.g*.6+mb.g*.4),fk=clamp(mi.r*1.2-mid*.35,0.,.96); ${NATG.pre} lay2(p,L_LAWN,gx,gy,d,n); d.rgb*=vec3(1.12,1.,1.)*1.15*(.80+.40*texture2D(tW,p*.0117+.3).a)*mix(vec3(1.),vec3(1.16,1.03,.80),smoothstep(.5,.8,mb.r)*.8); mm=LM[L_LAWN]*1.15;
#ifdef HITEX
  md*=.25+.45*mi.r; ${NATG.md} if(md>.01){ lay2(p*1.9,L_MEADOW,gx*1.9,gy*1.9,d2,n2); d=mix(d,d2*vec4(1.15,1.15,1.1,1.),md); n=mix(n,n2,md); mm=mix(mm,LM[L_MEADOW]*1.15,md); }
#endif
  if(fk>.01&&!out_){ lay2(p*2.3,L_FOREST_FLOOR,gx*2.3,gy*2.3,d2,n2); d=mix(d,d2,fk); n=mix(n,n2,fk); mm=mix(mm,LM[L_FOREST_FLOOR],fk); }
  ${NATG.wood}
  if(out_&&max(mi.g,mi.b)>.4){ // green ground of the outer tiles: G = bare rock with moss in its hollows, B = field, dry stalks and earth between them
   rk_=smoothstep(.55,.72,mi.g+(mb.g-.5)*.34+(mid-.5)*.16); fi_=smoothstep(.55,.8,mi.b)*(1.-rk_)*step(nc_,2.5);
   if(fi_>.01){ lay2(p*1.35,L_MEADOW,gx*1.35,gy*1.35,d2,n2); float er2_=smoothstep(.52,.70,mb.r*.6+fine*.4); d2.rgb=mix(d2.rgb*vec3(1.28,1.10,.92),vec3(.115,.088,.060)*(.55+.9*fine),er2_*.45); d=mix(d,d2,fi_); n=mix(n,n2,fi_); mm=mix(mm,LM[L_MEADOW]*vec3(1.2,1.05,.95),fi_); }
   if(rk_>.01){ lay1(p*.62,L_BEDROCK,gx*.62,gy*.62,d2,n2); d2.rgb*=vec3(.98,.96,.96)*(.74+.52*ma.r); ${NATG.vein} float mo2_=smoothstep(.50,.66,mb.b*.55+(1.-n2.z)*.25+mid*.25); d2.rgb=mix(d2.rgb,d.rgb*.9,mo2_*.8); d=mix(d,d2,rk_); n=mix(n,n2*vec4(1.25,1.25,1.,1.),rk_); mm=mix(mm,mix(LM[L_BEDROCK],mm,mo2_*.8),rk_); rm_=rk_*mo2_; rk_*=1.-.75*mo2_; } }
  ${NATG.field}
  D+=d*B; N+=n*B; M+=mm*B; }
 if(Y>.01){ float gk=smoothstep(.3,.7,mi.b+(ma.r-.5)*.4); d=vec4(0.);n=vec4(0.);mm=vec3(0.); if(gk<.99){ lay2(p,L_ASPHALT,gx,gy,d2,n2); d+=d2*vec4(vec3(.865,.85,.835)*rp_,1.)*(1.-gk); n+=n2*(1.-gk); mm+=LM[L_ASPHALT]*.85*(1.-gk); } if(gk>.01){ lay2(p*1.9,L_GRAVEL,gx*1.9,gy*1.9,d2,n2); { vec4 as_=pdg(p*1.3,L_ASPHALT,gx*1.3,gy*1.3); d2.rgb=mix(LM[L_GRAVEL],d2.rgb,.26)*mix(vec3(1.),as_.rgb/LM[L_ASPHALT],.45); } n2.xy*=.45; n2.w=mix(1.,n2.w,.10); d+=d2*vec4(.505,.475,.475,1.)*(.84+.32*fine)*gk; gv_=gk*Y; n+=n2*gk; mm+=LM[L_GRAVEL]*.455*gk; if(out_&&gk>.01&&max(mi.r,mi.g)>.4){ // bare ground of the outer tiles: R as well = sand, G as well = ballast
    float sa_=smoothstep(.5,.75,mi.r+(fine-.5)*.2)*gk,bl_=smoothstep(.5,.75,mi.g+(fine-.5)*.2)*gk*(1.-sa_); if(sa_>.01){ lay2(p,L_SAND,gx,gy,d2,n2); d=mix(d,d2*vec4(.80,.78,.76,1.),sa_); n=mix(n,n2,sa_); mm=mix(mm,LM[L_SAND]*.78,sa_); ${NATG.sand} } if(bl_>.01){ lay2(p,L_BALLAST,gx,gy,d2,n2); d=mix(d,d2,bl_); n=mix(n,n2,bl_); mm=mix(mm,LM[L_BALLAST],bl_); } gv_*=1.-max(sa_,bl_); } } ${NATG.path} D+=d*Y; N+=n*Y; M+=mm*Y; }
  float kp_=smoothstep(14.,0.,max(abs(p.x-140.)-80.,abs(p.y+90.)-150.)); D.rgb*=1.+.72*kp_*gv_; M*=1.+.72*kp_*gv_;
  float hard=max(R,max(G,Y*.7)),st0_=smoothstep(.915,.86,vWN.y);
 float gut=smoothstep(.22,.03,abs(s.r-.64))*smoothstep(90.,30.,dist)*(1.-max(hk,kq)); // the gutter beside the kerb stones
 vec3 c=D.rgb; float ro=D.a;
 c*=mix(vec3(max(.3,1.+(ma.r+mb.r-1.)*mix(.8,.45,G+Y))),vec3(max(.4,1.+(ma.g+mb.g-1.)*.8))*vec3(1.+(ma.g-.5)*.35,1.,1.-(ma.g-.5)*.2),B); c*=mix(1.,N.w,.75);
 // the aerial picture: far off as it is; near the eye only its pattern (light over the mean of the place), without the bright paint and the shade it was taken with
 {
#ifdef GRANITE_SLAB
  // Fade out aerial tint and baked-in shadows on close slabs. Fully
  // covered pixels skip both the imagery and its local average.
  vec4 o=vec4(0.);
  if(bakedCover<.999){ o=ortho(p,gx,gy); o.w*=1.-bakedCover; }
#else
  vec4 o=ortho(p);
#endif
  if(o.w>.001){ const vec3 W3=vec3(.3,.59,.11); float l_=dot(o.rgb,W3),lm_=dot(orthoL(p,o.rgb,7.),W3),pt=l_/max(lm_,.004),far_=smoothstep(18.,120.,dist);
  vec3 og=mix(vec3(.118,.180,.044),vec3(.142,.200,.036),kp_)*clamp(.45*pt+.55*l_/.075,.72,1.3); og*=mix(vec3(1.),vec3(.70,.63,.62),rm_); if(fi_>.01){ vec3 oL_=orthoL(p,o.rgb,24.); og=mix(og,mix(og*vec3(1.08,1.02,.9),vec3(.235,.205,.078)*clamp(.6*pt+.4,.8,1.2),smoothstep(-.03,.06,(oL_.r-oL_.g)/max(oL_.r+oL_.g,.004))),fi_); } ${NATG.far} /* fields: what lay bare in May stands as corn in summer */ o.rgb=mix(o.rgb*mix(1.,min(1.,1.12/max(pt,.01)),smoothstep(70.,35.,dist)*hard),og,.85*B*(1.-rk_)); o.rgb=mix(o.rgb,dot(o.rgb,W3)*mix(vec3(1.,.99,.975),vec3(1.01,1.,.975),G)*mix(1.,.86,G+Y),.5*hard); o.rgb*=mix(1.,.66,R)*mix(vec3(1.),vec3(.78,.745,.75)*(1.+.72*kp_),gv_); 
  float near=smoothstep(60.,8.,dist)*uOk.z; vec3 hi=clamp(D.rgb/max(M,.004),.3,2.4); hi=mix(vec3(dot(hi,W3)),hi,.6)*mix(1.,N.w,.6); vec3 cf=o.rgb*mix(vec3(1.),hi,near); c*=mix(1.,.60,R*(1.-tb)); vec3 cn=c*mix(1.,clamp(pt,.64,1.16),hard*(1.-.6*gv_)*mix(1.,.35,G+Y)); c=mix(c,mix(cn,cf,max(mix(.12,1.,far_)*(1.-hk*.8),B*.85)*(1.-nt_*smoothstep(120.,45.,dist))),min(o.w,1.)); } else c*=mix(1.,.60,R*(1.-tb)); }
 if(B>.01&&dist<150.) c*=mix(vec3(1.),lawnv_(p)*vec3(.92,.96,.86),B*(1.-mi.r*.7)*smoothstep(150.,50.,dist)*(1.-uSnow));
 { float fr=smoothstep(.34,.47,sb)*smoothstep(.60,.50,sb)*(1.-R)*smoothstep(80.,25.,dist); c=mix(c,vec3(.110,.094,.062)*(.6+.8*fine),fr*mix(.42,.12,smoothstep(.40,.60,ma.b+(fine-.5)*.3))*lr_);
  float lg2_=length(vec2(dFdx(lb_),dFdy(lb_)))/pxl; if(dist<70.&&lr_<.9&&lg2_>.10&&R<.5){ float dm=(lb_-.5)/lg2_+.02+(fine-.5)*.03,px=pxl*.9,el=(1.-smoothstep(.045,.05+px,abs(dm)))*min(1.,.09/px)*smoothstep(.10,.2,lg2_)*smoothstep(.93,.97,vWN.y)*(1.-smoothstep(.34,.6,lr_))*(1.-max(max(hk,kq),max(lq,kf)))*smoothstep(70.,45.,dist)*(1.-uSnow); c*=1.-.30*(1.-smoothstep(.0,.05+px,abs(dm+.09)))*(1.-smoothstep(.34,.6,lr_))*smoothstep(.05,.015,pxl); float jc=dot(p,vec2(.71,.70)); c=mix(c,vec3(.185,.180,.170)*(.60+.45*fine+.22*h1(floor(jc))),el*.85); N.xy*=1.-el; } } // worn earth along the edge of a lawn, edging stones where it meets asphalt
 // a flush row of edge stones where the pavement ends, a strip of pebbles along the foot of a house, damp and moss at the wall
 if(dist<80.&&hw>.5&&s.r+s.g>.12&&s.r+s.g<.9&&s.g>.1){ float lv=log2(float(textureSize(tS,0).x)/uO.z); vec2 e_=vec2(1./uO.z,0.); vec4 T_=vec4(dot(textureLod(tS,su+e_.xy,lv).rg,vec2(1.)),dot(textureLod(tS,su-e_.xy,lv).rg,vec2(1.)),dot(textureLod(tS,su+e_.yx,lv).rg,vec2(1.)),dot(textureLod(tS,su-e_.yx,lv).rg,vec2(1.))); vec2 gA=vec2(T_.x-T_.y,T_.z-T_.w)*.66; float A_=(s.r+s.g)*.6+dot(T_,vec4(.1)),lg_=length(gA),dm=(A_-.5)/max(lg_,.18),px=pxl*.9;
  float el=(1.-smoothstep(.048,.05+px,abs(dm)))*min(1.,.10/px)*smoothstep(.15,.35,s.g)*smoothstep(.12,.25,lg_)*(1.-max(max(hk,kq),max(lq,kf)))*(1.-st0_)*smoothstep(80.,50.,dist); el*=mix(1.,smoothstep(.38,.56,mb.b*.6+fine*.4),smoothstep(.15,.4,s.b)*.9)*smoothstep(.16,.24,ma.r*.7+fine*.3);
  float jc=abs(gA.x)>abs(gA.y)?p.y:p.x,jt=smoothstep(.012,.004,abs(fract(jc)-.5)*1.-.0)*smoothstep(.03,.006,pxl); c*=1.-.35*(1.-smoothstep(.0,.03+px,abs(dm+.075)))*smoothstep(.15,.35,s.g)*smoothstep(.03,.012,pxl)*smoothstep(.12,.25,lg_)*(1.-max(max(hk,kq),max(lq,kf))); c=mix(c,vec3(.190,.184,.174)*(.62+.42*fine+.25*h1(floor(jc)))*(1.-.6*jt),el*.92); N.xy*=1.-el;
 }
#ifdef HITEX
  if(wd<.98&&st0_<.5){ float hard_=max(R,G),free_=(1.-R)*(1.-smoothstep(.25,.5,s.g))*(1.-hk)*step(.40,texture2D(tW,p*.0014+.13).a),w_=wd+(fine-.5)*.03,pb=smoothstep(.55+pxl,.55-pxl,wd)*free_; if(pb>.01){ vec4 a_=pdg(p*1.5,L_GRAVEL,gx*1.5,gy*1.5),b_=png(p*1.5,L_GRAVEL,gx*1.5,gy*1.5); c=mix(c,mix(vec3(dot(a_.rgb,vec3(.3,.59,.11))),a_.rgb,.5)*mix(.55,1.,b_.w)*(.62+.3*mb.g),pb); N=mix(N,b_,pb*.8); float ek=1.-smoothstep(.035,.035+pxl,abs(wd-.565)); c=mix(c,vec3(.21,.205,.195)*(.6+.6*fine),ek*free_*min(1.,.07/pxl)); }
   float dp_=smoothstep(.32,.0,w_+(ma.b-.5)*.12); c*=1.-.24*dp_*(1.-pb); float mo_=smoothstep(.075,.02,w_+(mb.r-.55)*.10+(fine-.5)*.10)*(1.-pb)*(1.-B); c=mix(c,mix(vec3(.062,.058,.050),vec3(.052,.060,.034),smoothstep(.42,.58,ma.g))*(.9+.9*fine),mo_*.5); ro=mix(ro,.95,mo_); }
#endif
 { float fo=mi.r*B*(1.-rk_)*(1.-fi_)*step(nc_,2.5)*smoothstep(110.,320.,dist)*(1.-uSnow); c=mix(c,vec3(.034,.050,.017)*(.75+.5*ma.g),fo*.82); }
 c*=1.-.20*gut*(.7+.6*fine); { float kd=
#ifdef HITEX
  smoothstep(95.,125.,dist);
#else
  smoothstep(48.,66.,dist);
#endif
  float k2=smoothstep(.13,.06,abs(s.r-.43))*smoothstep(.16,.3,s.r)*(1.-max(hk,kq))*kd*smoothstep(420.,250.,dist); c=mix(c,vec3(.215,.203,.186)*(.7+.6*ma.g),k2*.7); ro=mix(ro,.7,k2); float ke=hk*smoothstep(0.,.35,rd*(1.-rd)*4.)*(1.-kd); c=mix(c,vec3(.25,.235,.21)*(.8+.4*ma.g),ke*.7); } // far kerbs are a line only
 // Dust settles in the gutter and paving joints. Wheels and feet polish
 // the high spots, not the recesses. All fields are already in world metres.
 if(dist<58. && pxl<.12 && R+G>.98 && uSnow<1. && uWet<1.){
   float dry=(1.-uSnow)*(1.-uWet)*(1.-st0_)*(1.-smoothstep(18.,58.,dist))*(1.-smoothstep(.03,.12,pxl));
   float worn=dry*age(.28+.52*mid+.27*ma.g+.86*(mb.b-.5));
   float flecks=smoothstep(.33,.66,.48*groundNoise.x+.32*fine+.20*mb.g);
   float raised=smoothstep(.36,.56,N.z)*smoothstep(.78,.97,N.w);
   float soil=worn*flecks*max(R*gut,G*(1.-raised));
   c=roadDust(c,.17*soil);
   c*=1.-.25*soil*G;
   // Small exposed grains and traces of sand break up smooth paving.
   // Their contrast dies away before they can shimmer in the distance.
   float grit=(fine-.5)*.49+(groundNoise.x-.5)*.16;
   c*=1.+worn*grit*(.45+.55*G)*(1.-smoothstep(.005,.025,pxl));
   // Follow the footway about 1.5 m back from the kerb, allowing for
   // places where it widens into a square or leaves the mapped street.
   float side=abs(ld)-hw-1.5+(ma.g-.5);
   float walk=G*mix(.35,1.-smoothstep(.38,1.35,abs(side)),smoothstep(.5,1.5,hw));
   float rub=worn*raised*max(wt,walk);
   float asphalt=R*(1.-tb), seal=asphalt*smoothstep(.05,.23,1.-rp_);
   c*=1.+.11*rub+.16*asphalt*worn*(raised-.5)*(1.-seal);
   ro-=.115*rub+.065*dry*seal;
   N.xy*=1.-.19*rub;
 }
 // steep banks: dressed stone by the quays, bedrock in the woods
 float st=smoothstep(mix(.70,.80,hard),mix(.56,.68,hard),vWN.y)*(1.-R*smoothstep(.72,.82,vWN.y)); vec2 bn=vec2(0.); if(st>.01){ float vy=vW.y/max(.45,sqrt(max(0.,1.-vWN.y*vWN.y))); vec2 q1=vec2(p.y,vy),q2=vec2(p.x,vy); vec2 ax=dFdx(q1),ay=dFdy(q1),bx_=dFdx(q2),by_=dFdy(q2); bool xf=abs(vWN.x)>abs(vWN.z); if(xf){q2=q1;bx_=ax;by_=ay;} int l=B>.5?L_BEDROCK:L_GRANITE_ASHLAR; d=pdg(q2,l,bx_,by_); n=png(q2,l,bx_,by_); d.rgb*=(.62+.55*mb.r)*mix(1.,n.w,.7); c=mix(c,d.rgb*.86,st); ro=mix(ro,d.a,st); vec3 t=xf?vec3(0.,0.,1.):vec3(1.,0.,0.); vec3 bb=normalize(cross(cross(vWN,vec3(0.,1.,0.)),vWN)+1e-5); gN=normalize(gN+(t*n.x+bb*n.y)*st); N.xy*=1.-st; }
 c*=mix(.60+.40*ao,.82+.18*ao,B);
 float nk=1./(1.+dist*.004); vec2 nn=N.xy/max(.45,sqrt(max(0.,1.-dot(N.xy,N.xy)))); float hgt=N.z; { float cv=1.-smoothstep(.76,.95,N.w); nn*=1.-.85*cv; c*=1.-.45*cv; } // joints and pits lie in their own shade: a normal map alone would let them catch the low sun

#if defined(SURFACE_GRAIN) && !defined(REPLACE_SURFACES)
 if(R>.01 && tb<.999 && dist<9.){
   float roadDetail = R*(1.-tb)*(1.-st)*(1.-uSnow)*grainWeight(dist,gx,gy);
   if(roadDetail>.001){
     vec4 gr = grainAt(p,gx,gy,1.,.320)*roadDetail;
     c *= 1. + .55*gr.b;
     nn += .6*gr.xy;
     ro = clamp(ro + .24*gr.a,.04,1.);
   }
 }
#endif
 // Keep the wet film on slopes, but reserve mirror-flat pools for water
 // retained by the terrain, the gutter and the fine hollows in the surface.
 float wet=clamp(uWet*1.65-ma.b*.65,0.,1.)*(1.-st)*(1.-uSnow),pud=0.; if(wet>.01){ float wf=(.24+.10*wt+.12*gut+vRetention)*wet;
  float floorH=ma.b*.93+hgt*.09*smoothstep(60.,20.,dist);
  pud=(1.-smoothstep(wf-.03,wf+.015,floorH))*hard*(1.-B); c*=1.-mix(.22,mix(.42,.48,uNight),hard)*wet; ro=mix(ro,mix(ro,.22+.16*fine,hard),wet); c*=1.-.25*pud; ro=mix(ro,.02,pud); nn*=1.-pud;
  float rr=smoothstep(30.,6.,dist)*wet*uRain; if(pud*rr>.02){ for(int i=0;i<2;i++){ vec2 q=p*(2.6+float(i)*1.1)+float(i)*.37,ic=floor(q); float h=h2(ic+float(i)*17.),t=fract(uTime*1.1+h); vec2 f=fract(q)-.5-(vec2(h1(h*31.),h1(h*57.))-.5)*.5; float r=length(f),w=sin((r-t*.42)*70.)*smoothstep(.06,.0,abs(r-t*.42))*(1.-t); nn+=f/max(r,.01)*w*.35*rr*pud; } } }
 gN=normalize(gN+vec3(nn.x,0.,nn.y)*nk);
 // winter: clean snow off the paths, trodden grey on them, slush and brown wheel lanes on the streets
 if(uSnow>.01){ float sn=texture2D(tW,p*.021).a,shp=smoothstep(.72,.5,vWN.y); vec4 sd,sn_; vec3 wc,wN; float wr;
  // The compact 256 / 128 px tiles cover a smaller patch to keep the
  // snow crystalline. Scale gradients with the UVs for the correct mip.
#ifdef MIXED_GROUND
  const float snowScale=1.;
#else
  float snowScale=textureSize(tD,0).x<=256 ? 2.25 : 1.;
#endif
  lay2(p*snowScale,L_SNOW,gx*snowScale,gy*snowScale,sd,sn_); wc=sd.rgb*(.93+.14*ma.g)*vec3(.985,1.,1.02); vec2 wn=sn_.xy+(vec2(sn,mid)-.5)*.22; wr=sd.a; float cov=1.;
  float tr=max(G,max(Y*.85,R)); if(tr>.01){ lay1(p*vec2(1.,.93)*snowScale,L_SNOW_TRAMPLED,gx*snowScale,gy*snowScale,d,n); float gr=smoothstep(.35,.72,ma.g*.55+mb.r*.45); vec3 tc=d.rgb*mix(vec3(1.),vec3(.66,.61,.53),gr*.75)*(.92+.2*mb.g); tc=mix(tc,wc,smoothstep(.56,.66,mb.g)*.45*(1.-R)); tc*=mix(vec3(1.),vec3(.72,.70,.66),max(tb,(1.-smoothstep(hw-.6,hw+.3,abs(ld)))*step(1.,hw))*smoothstep(.25,.6,mb.r+.1)); wc=mix(wc,tc*.94,tr); wn=mix(wn,n.xy,tr); wr=mix(wr,.68,tr); cov=mix(cov,mix(1.,smoothstep(-.08,.10,hgt*.35+mb.b*.8-.12),.8),G); }

#ifdef HITEX
  float fw_=tr*(1.-R)*smoothstep(20.,9.,dist); if(fw_>.05) for(int i=0;i<3;i++){ // footprints: rows of steps in three directions, more of them where the snow is trodden
   float a_=float(i)*1.25+.35,ca=cos(a_),sa_=sin(a_); vec2 q=mat2(ca,-sa_,sa_,ca)*p/vec2(.60,.40)+float(i)*7.3; float ln=floor(q.y); q.x+=h1(ln*3.7+float(i))*9.; float sp=floor(q.x); vec2 id=vec2(sp,ln)+float(i)*31.,j=vec2(h2(id),h2(id+9.))-.5; if(h1(floor(ln*.5)*5.1+floor(sp/9.)*2.3+float(i))>.62-.25*ma.g) continue;
   vec2 f=(vec2(fract(q.x),fract(q.y))-.5)*vec2(.60,.40)-vec2(j.x*.10,(mod(sp,2.)-.5)*.15+j.y*.07); float fa=j.y*.5; f=mat2(cos(fa),-sin(fa),sin(fa),cos(fa))*f; float el=min(length(vec2((f.x-.035)/.080,f.y/.038)),length(vec2((f.x+.082)/.040,f.y/.031))),dp=smoothstep(1.25,.70,el),rim=smoothstep(.75,1.05,el)*smoothstep(1.4,1.1,el); wc*=1.-(.13*dp-.02*rim)*fw_; wn-=normalize(vec2(ca*f.x*.12+sa_*f.y,-sa_*f.x*.12+ca*f.y)+1e-5)*rim*.20*fw_; }
#endif
  if(R>.01){ vec2 dn=vec2(.1531,.9882); if(hk<.5&&hw>.5){ dn=vec2(texture2D(tLamp,luv(p+vec2(2.,0.))).g,texture2D(tLamp,luv(p+vec2(0.,2.))).g)-lm.g; float an=floor(atan(dn.y,dn.x+1e-5)/.1963+.5)*.1963; dn=vec2(cos(an),sin(an)); } vec2 dt=vec2(-dn.y,dn.x); // slush is dragged along the street
   vec2 drag=snowScale>1. ? vec2(1.45,2.4) : vec2(.33,1.);
   vec2 trackUV=vec2(dot(p,dt),dot(p,dn))*drag;
   vec2 trackDX=vec2(dot(gx,dt),dot(gx,dn))*drag,trackDY=vec2(dot(gy,dt),dot(gy,dn))*drag;
#if defined(ADAPTIVE_GROUND) && defined(REPLACE_SURFACES)
   // Near the eye the crust gives the slope. Retain the dragged slush color.
   float relief=snowScale>1. ? keepFeature(.043,max(length(gx),length(gy))) : 0.;
   if(relief>=1.){
     d=pdg(trackUV,L_SNOW_SLUSH,trackDX,trackDY);
     n=vec4(0.);
   } else {
     lay1(trackUV,L_SNOW_SLUSH,trackDX,trackDY,d,n);
     n.xy*=1.-relief;
   }
#else
   lay1(trackUV,L_SNOW_SLUSH,trackDX,trackDY,d,n);
#endif
   n.xy=n.x*dt+n.y*dn; float ln_=onr*(1.-.25*tb); float wob=(mb.g-.5)*.35; float wl=(1.-smoothstep(.22,.62,abs(abs(xl+wob*.6)-.78)))*ln_; float mdl=(1.-smoothstep(.25,.5,abs(xl)))*ln_; float edge=smoothstep(lw*.5-.75,lw*.5-.2,abs(xl));
   vec3 slc=d.rgb*mix(vec3(1.15,1.08,.98),vec3(.92,.80,.66),smoothstep(.4,.7,mb.r)); vec3 rc_=mix(slc,wc,mix(.30,.62,max(edge,1.-ln_))*(.7+.6*(ma.g-.2))); vec3 lnC=mix(c*vec3(.58,.50,.41),slc*vec3(.52,.43,.34),.25+.5*smoothstep(.35,.65,mb.g)); rc_=mix(rc_,lnC,wl); rc_=mix(rc_,mix(slc,rc_,.5),mdl*.6);
   wc=mix(wc,rc_*.76,R); wn=mix(wn,mix(n.xy*.8,nn*.6,wl),R); wr=mix(wr,mix(.55,.38,wl),R);
#if defined(ADAPTIVE_GROUND) && defined(REPLACE_SURFACES)
   if(snowScale>1.) winterRoad(p,gx,gy,dt,xl,ln_,wl,mb.g,wc,wn,wr);
#endif
#if defined(MIXED_GROUND) && defined(REPLACE_SURFACES)
   // Follow the existing ruts. Restore sparse impressions only where loose
   // snow can retain them, leaving exposed ice and the scanned crust alone.
   float trackWidth=abs(xl)-.78+wob*.60;
   float imprint=ln_*(1.-smoothstep(.074,.116,abs(trackWidth)))*(1.-smoothstep(.006,.02,pxl));
   if(imprint>.001){
     float tread=abs(fract((dot(p,dt)+.38*abs(trackWidth))/.050)-.5)*.050;
     float grooves=1.-smoothstep(.003-pxl,.004+pxl,abs(abs(trackWidth)-.047));
     float treadMask=max(grooves,1.-smoothstep(.003-pxl,.006+pxl,tread));
     float left=imprint*smoothstep(.15,.55,d.g+.35*(fine-.5)+.22*mb.g);
     wc+=left*(vec3(.087,.091,.095)*treadMask-.15*wc);
     wr+=.07*left*treadMask;
   }
#endif
  }
  wr=max(wr,.62-.14*R); // even packed snow is no mirror: smoother, a road into the low sun burns out white
  float sa=clamp(uSnow*cov*(1.-shp*.75)*(1.-st*.55),0.,1.); sa*=smoothstep(0.,.35,uSnow*1.35-(1.-hgt)*.35); c=mix(c,wc*(.62+.38*ao),sa); ro=mix(ro,wr,sa); gN=normalize(mix(gN,normalize(normalize(vWN)+vec3(wn.x,0.,wn.y)*nk),sa)); }
 diffuseColor.rgb=c; gR=ro; gE=c*lampL(vW,0.)*(1.-.12*wet*hard);`

// roads and quays on bridges and walls (pieces of the building mesh): the same surfaces as the ground beside them; comes after buildGLSL
export const deckGLSL = `
 if(vS.z>9.5&&vS.z<10.5&&vS.w<.5&&gN.y>.6){ vec2 p=vW.xz,gx=dFdx(p),gy=dFdy(p); vec4 lm=texture2D(tLamp,luv(p)),d,n; float px=sqrt(length(gx)*length(gy))+1e-4,dist=length(vW-cameraPosition),hk=smoothstep(.42,.58,lm.r),fine=texture2D(tW,p*1.3).b; vec3 ma=macrog(p,gx*max(1.,.13/max(length(gx),1e-5)),gy*max(1.,.13/max(length(gy),1e-5)),.02703); vec3 N0=normalize(vWN);
  lay2(p*1.7,L_ASPHALT,gx*1.7,gy*1.7,d,n); vec3 c=mix(LM[L_ASPHALT],d.rgb,.75)*mix(vec3(1.0,.99,.975),vec3(.72),smoothstep(.55,.65,lm.a)*(1.-hk))*max(.5,1.+(ma.r-.5)*.7)*mix(1.,n.w,.6); vec2 nn=n.xy*.6; float ro=d.a,rd=smoothstep(.293,.317,lm.a+uSnow*((texture2D(tW,p*.11).a-.5)*.10+(texture2D(tW,p*.43).b-.5)*.05));
  if(hk>.01){ vec3 b=slabs(vec2(dot(p,vec2(.1531,.9882)),dot(p,vec2(.9882,-.1531))),vec2(.215,.125),.0045,px),b1=slabs(vec2(dot(p,vec2(.9882,-.1531)),dot(p,vec2(.1531,.9882))),vec2(.42,.27),.005,px); float h=mix(.5,b.y,smoothstep(.12,.05,px)),h_=mix(.5,b1.y,smoothstep(.3,.12,px)); vec3 g=.6+.4*d.rgb/LM[L_ASPHALT],s1=vec3(.166,.157,.148)*(.74+.52*h)*g*(1.-.60*b.x),s2=mix(mix(mix(vec3(.108,.062,.048),vec3(.165,.100,.077),smoothstep(0.,.6,h_)),vec3(.196,.132,.106),smoothstep(.6,1.,h_))*(.86+.28*fract(h_*17.))*(.70+.60*fine)*g,vec3(.225,.185,.150),b1.x*.7); c=mix(c,mix(mix(s2,s1,rd),vec3(.27,.255,.23)*g,smoothstep(.03,.02,abs(lm.a-.305))),hk); nn=mix(nn,(vec2(b.y,fract(b.y*37.))-.5)*.07*rd,hk); ro=mix(ro,.80,hk); }
  float wt=uWet*(1.-uSnow); c*=1.-mix(.42,.48,uNight)*wt; ro=mix(ro,.22+.16*fine,wt); if(uSnow>.01){ vec4 t=pdg(p,L_SNOW_TRAMPLED,gx,gy); c=mix(c,t.rgb*mix(vec3(1.),vec3(.55,.50,.44),rd*hk),uSnow*mix(.55,.95,smoothstep(.3,.6,ma.g+fine*.2))); ro=mix(ro,.7,uSnow); }
  gN=normalize(N0+vec3(nn.x,0.,nn.y)/(1.+dist*.006)); diffuseColor.rgb=c; gR=ro; gM=0.; gE=c*lampL(vW,0.)*(1.-.12*wt); }`

// ---------------------------------------------------------------- walls: tint of the building times the scan divided by its mean
export const wallGLSL = `
void wallS(float st,float sd,vec2 m,vec3 col,out vec3 w,out vec3 wn,out float wr){
 int l=L_PLASTER; float own=0.; vec2 q=m+vec2(h1(sd+3.)*7.,0.);
 bool br=st>.5&&st<1.5||st>1.5&&st<2.5&&h1(sd+4.)>.6;
 if(br){ bool yl=col.g>col.r*.62&&col.g>col.b*1.18; l=yl?L_YELLOW_BRICK:L_RED_BRICK; own=.62; } else if(st>1.5&&st<3.5) l=h1(sd+8.)>.45?L_PLASTER:L_CONCRETE; else if(st>3.5&&st<4.5) l=L_PAINTED_WOOD; else if(st>4.5&&st<5.5) l=L_METAL_ROOF; else if(st>5.5&&st<6.5){ l=L_GRANITE_ASHLAR; own=.3; } else if(st>6.5) l=L_CONCRETE;
 vec4 d=pd(q,l),n=pn(q,l); vec3 r=d.rgb/LM[l]; float lr=dot(col,vec3(.3,.59,.11))/dot(LM[l],vec3(.3,.59,.11)); w=mix(col*r,d.rgb*lr,own)*mix(1.,n.w,.8); wn=vec3(n.xy,1.); wr=d.a;
 // slow stains and rain streaks
 vec3 a=macro(q*.027),b=macro(vec2(q.x*.21,q.y*.013)); w*=1.+(a.g+b.r-1.)*(br?.34:.26); if(l==L_RED_BRICK) w=mix(vec3(dot(w,vec3(.3,.59,.11))),w,.80)*.78; } // Tampere's mill brick is darker and duller than the map colour
`
export const buildGLSL = `
 float st=floor(vS.z+.5),sd=vS.w; vec3 col=vC.rgb*vC.rgb*(.35+.65*vC.rgb); { float l_=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l_),col,.78)*1.04; } vec3 N=gN; float dist=length(vW-cameraPosition),nk=1./(1.+dist*.006),dirt=texture2D(tW,vec2(dot(vW.xz,vec2(.021,.019)),vW.y*.012)).a; vec2 wx=dFdx(vW.xz),wy=dFdy(vW.xz); vec3 snowA=vec3(.80,.835,.87)*(.94+.12*texture2D(tW,vW.xz*.13).a);
 if(st<7.5){
  float fl=floor(vC.a*255.+.5),shop=step(127.5,fl),nf=fl-shop*128.; vec2 sz=vec2(vS.x/40.,vS.y/25.),m=vU*sz; vec3 T=normalize(cross(vec3(0.,1.,0.),N)+1e-5);
  vec3 V=cameraPosition-vW,vt=vec3(dot(V,T),V.y,max(dot(V,N),.02*dist)); vec2 pr=vt.xy/vt.z;
  vec2 fw=fwidth(vU); float far=smoothstep(.22,.75,max(fw.x,fw.y)); vec2 aw=fwidth(m)*.75+.001;
  float fs=sd*3.1+dot(N,vec3(3.,0.,7.)); vec2 ce=floor(vU),f=(fract(vU)-.5)*sz; float r=h2(ce+fs),r2=h1(r*91.7+ce.x),r3=h1(r2*57.3+ce.y*1.7+r);
  float wk=mod(ce.x*2.+ce.y*3.+floor(h1(fs)*7.),7.); // all eight neighbours of a pane get another kind
  vec2 hs=vec2(0.); float dp=.16,oy=0.; vec3 fr=vec3(.82,.81,.78); float mull=1.;
  if(st<.5){ hs=vec2(.56,.98); dp=.2; } else if(st<1.5){ hs=vec2(.72,1.28); dp=.28; fr=vec3(.5,.52,.5); mull=2.; if(sz.y<4.)hs=vec2(.6,.88); }
  else if(st<2.5){ hs=mix(vec2(1.15,.68),vec2(.72,.7),step(.5,h1(sd))); fr=mix(vec3(.75),vec3(.2,.19,.18),step(.5,h1(sd+1.))); }
  else if(st<3.5){ hs=sz*.5-vec2(.045,.05); dp=.05; fr=col*.7; mull=0.; if(h1(sd+2.)>.55) hs.y=sz.y*.5-.45; }
  else if(st<4.5){ hs=vec2(.48,.62); dp=.07; fr=vec3(.85); } else if(st>5.5&&st<6.5){ if(sz.y>8.){ hs=vec2(.62,2.7); dp=.5; fr=vec3(.2); mull=2.; } }
  hs=min(hs,sz*.5-.05); if(ce.y>=nf||vU.y<0.||sz.x<.5) hs=vec2(0.); if(st>4.5&&st<5.5||st>6.5) hs=vec2(0.);
  bool g0=ce.y<.5&&vU.y>=0.,isShop=shop>.5&&g0; if(isShop){ hs=vec2(sz.x*.5-.16,sz.y*.5-.42); oy=-.22; dp=.1; fr=vec3(.09,.09,.1); mull=0.; }
  bool door=!isShop&&g0&&st<4.5&&st!=3.&&h1(ce.x*7.3+sd)>.86; if(door){ hs=vec2(.62,1.12); oy=-sz.y*.5+1.12; dp=.25; }
  vec2 q=f-vec2(0.,oy);
  vec3 wall,wn; float wr; wallS(st,sd,m,col,wall,wn,wr);
  if(st>1.5&&st<2.5&&h1(sd+4.)<=.6){ vec2 jj=abs(fract(vec2(vU.x*.5,vU.y))-.5); float jn=1.-smoothstep(.0,.012,.5-jj.y)*smoothstep(.0,.006,.5-jj.x); wall*=1.-.35*jn*(1.-far); }
  if(st>6.5){ float b=fract(m.x*1.6); wall*=(.86+.14*smoothstep(0.,.08,b)); }
  if(st<.5){ float bd=smoothstep(.07,.03,abs(fract(vU.y)-.03)*sz.y-.02)*step(.5,vU.y)*step(ce.y,1.5); wall=mix(wall,col*1.18,bd*.8); vec2 a=abs(q)-hs; float su=max(a.x,a.y); wall=mix(wall,min(col*1.3+.05,vec3(.80)),(1.-smoothstep(.13,.15,su))*step(.01,hs.x)*(1.-far)); if(g0&&h1(sd+9.)>.4){ float ru=smoothstep(.0,.03,abs(fract(m.y*2.)-.5)-.45); wall*=1.-.3*ru; } }
  if(vU.y<0.||(st<2.5&&m.y<.55)){ vec4 d=pd(m,L_GRANITE_ASHLAR),n=pn(m,L_GRANITE_ASHLAR); wall=d.rgb*.95*mix(1.,n.w,.8); wn=vec3(n.xy,1.); wr=d.a; }
  // rain streaks below the sills, dust and splash at the foot of the wall
  if(hs.x>.01&&!isShop&&!door&&st<2.5){ float dr_=smoothstep(hs.x+.12,hs.x*.6,abs(q.x))*smoothstep(-hs.y-1.3,-hs.y-.1,q.y)*step(q.y,-hs.y); wall*=1.-.09*dr_*(1.-far)*texture2D(tW,vec2(m.x*.9,m.y*.03)).b*1.6; }
  wall*=mix(.80,1.05,smoothstep(.25,.7,dirt)); wall*=.84+.16*smoothstep(-.2,2.,m.y+dirt*.8);
  float wa=0.; vec3 em=vec3(0.); float gl=0.; vec2 tl=vec2(0.);
  if(hs.x>.01){
   float arch=0.; if(st>.5&&st<1.5&&!isShop&&!door) arch=q.x*q.x*.42; if(st>5.5&&!door) arch=abs(q.x)*abs(q.x)*2.2;
   vec2 qh=q; qh.y+=arch*step(0.,q.y); wa=bx(qh,hs,aw);
   vec2 g=q-pr*dp,gh=g; gh.y+=((st>.5&&st<1.5)?g.x*g.x*.42:0.)*step(0.,g.y); float ins=bx(gh,hs,aw);
   vec3 rev=wall*(q.y>hs.y-.02?.45:.7)*(g.y<-hs.y?1.15:.75);
   vec2 a=hs-abs(g); float fm=1.-smoothstep(.055,.055+aw.x,min(a.x,a.y)); if(mull>.5&&!door) fm=max(fm,1.-smoothstep(.028,.028+aw.x,abs(g.x))); if(mull>.5&&st<4.5&&st!=2.) fm=max(fm,1.-smoothstep(.024,.024+aw.y,abs(g.y-hs.y*.38))); if(mull>1.5){ fm=max(fm,1.-smoothstep(.02,.02+aw.y,abs(fract(g.y/.55)-.5)*.55)); fm=max(fm,1.-smoothstep(.02,.02+aw.x,abs(abs(g.x)-hs.x*.5))); } if(isShop) fm=max(fm,1.-smoothstep(.03,.03+aw.x,abs(abs(g.x)-hs.x*.33)));
   // a real room behind each pane
   vec3 rd=normalize(vec3(-pr,-1.)),ro_=vec3(g+vec2(0.,oy),0.),bs=vec3(sz*.5,isShop?7.:3.4+1.6*r3),t1=(sign(rd)*vec3(bs.xy,bs.z)-ro_)/rd; float tz=(-bs.z)/rd.z,tt=min(min(t1.x,t1.y),tz); vec3 hp=ro_+rd*tt;
   vec3 wp=r3<.4?vec3(.66,.63,.57):r3<.6?vec3(.60,.52,.40):r3<.8?vec3(.47,.55,.55):vec3(.56,.40,.34),rc=wp*.95; float up_=clamp(hp.y/bs.y*.5+.5,0.,1.);
   if(tt==t1.y) rc=rd.y<0.?mix(vec3(.27,.17,.10),vec3(.33,.32,.30),step(.6,r2)):vec3(.76); else if(tt==tz){ float pic=bx(hp.xy-vec2((r-.5)*2.,.25),vec2(.28+.4*r2,.22+.25*r3),vec2(.02)); rc=mix(rc,vec3(r,r2,.4)*.55,pic*step(.35,r2)); float fu=step(hp.y,-bs.y+.7+r2*1.3)*step(abs(hp.x-(r2-.5)*2.4),.5+r3*.7); rc=mix(rc,mix(vec3(.14,.10,.08),vec3(.45,.40,.33),step(.6,r)),fu); }
   rc*=1.-.5*clamp(-hp.z/bs.z,0.,1.); float dayl=.16*(1.-.55*clamp(-hp.z/bs.z,0.,1.))*(1.25-.5*up_);
   // what hangs in the window
   float cv=0.,tr=0.; vec3 cc=vec3(.7); bool off=st==3.;
   if(!isShop&&!door){ float fold=.5+.5*sin(g.x*(46.+20.*r)+sin(g.y*3.+r*9.)*.6),kk=off?(r3<.45?4.:r3<.65?2.:0.):wk; vec3 cA=r2<.35?vec3(.78,.76,.71):r2<.55?vec3(.62,.53,.41):r2<.7?vec3(.34,.40,.45):r2<.85?vec3(.55,.30,.24):vec3(.40,.44,.32);
    if(kk<.5){} else if(kk<1.5){ cv=smoothstep(hs.x*(.42+r2*.34),hs.x*(.42+r2*.34)+.02,abs(g.x+(r3-.5)*.12)); cc=cA*(.62+.38*fold); tr=.30; }
    else if(kk<2.5){ float lw_=hs.y*(1.-2.*mix(.12,.92,r*r2+.2*r3)); cv=smoothstep(lw_-aw.y,lw_+aw.y,g.y); cc=mix(vec3(.72,.70,.64),cA,.35)*(g.y<lw_+.03?.6:1.); tr=.22; }
    else if(kk<3.5){ cv=.80; cc=vec3(.80,.80,.77)*(.80+.20*fold); tr=.62; }
    else if(kk<4.5){ float lw_=hs.y*(1.-2.*mix(.35,1.,r2)),sl=smoothstep(.18,.30,abs(fract(g.y/.05+pr.y*.4)-.5)),sf=smoothstep(.02,.008,aw.y); cv=step(lw_,g.y)*mix(.62,sl,sf); cc=vec3(.70,.70,.68)*(.8+.2*r); tr=.35; }
    else if(kk<5.5){ float sg=sign(r-.5); cv=smoothstep(hs.x*(.1+r2*.4),hs.x*(.1+r2*.4)+.02,g.x*sg); cc=cA*(.62+.38*fold); tr=.30; float pl=length((g-vec2(-sg*hs.x*.45,-hs.y+.24))/vec2(.19,.26+.1*r3))+(texture2D(tW,g*.7+r).b-.5)*1.1; if(pl<.8&&cv<.5){ cv=1.; cc=vec3(.07,.13,.05)*(.6+r); tr=.05; } }
    else { float it=bx(g-vec2((r-.5)*hs.x,-hs.y+.10+.08*r2),vec2(.05+.09*r3,.10+.08*r2),aw); cv=max(it,step(hs.y*(.72-.3*r3),g.y)*step(.5,r2)); cc=it>.5?vec3(r2,.5*r3+.2,r)*.5:vec3(.74,.72,.67); tr=.2; } }
   if(isShop){ float ps=bx(g-vec2((r-.5)*hs.x*1.2,-hs.y*.3),vec2(.3+.3*r2,.42+.3*r3),aw)*step(.4,r3); cv=ps*.92; cc=mix(vec3(.75),vec3(r,r2,r3)*.75,.7); tr=.25; }
   float occ=isShop?.88:(off?.42:.40),lit=step(1.-occ,h1(r*37.+floor(uTime*.004+r*9.)))*uNight; vec3 lc=isShop?mix(vec3(1.,.86,.66),vec3(.90,.96,1.),step(.45,r2)):off?vec3(.86,.95,1.):r2<.45?vec3(1.,.60,.28):r2<.8?vec3(1.,.73,.44):r2<.93?vec3(.95,.93,.86):vec3(.42,.58,1.);
   float lm_=.18+1.1*h1(r*53.)*h1(r*19.+1.); vec3 inC=rc*dayl,inE=rc*lc*lit*lm_*(1.6-.9*up_*.5)*(isShop?1.1:.85); if(isShop) inE+=rc*lc*.05*(1.-uNight);
   inC=mix(inC,cc*(isShop?.45:.40),cv); inE=mix(inE,cc*lc*lit*lm_*tr*1.1,cv); if(door){ inC=mix(vec3(.13,.07,.04),vec3(.08,.1,.09),r2); inE=vec3(0.); fm=max(fm,0.); }
   inC=mix(inC,fr*.8,fm); inE*=1.-fm; gl=(1.-fm)*ins*wa*(door?.15:1.); em=inE*ins*wa; wall=mix(wall,mix(rev,inC,ins),wa);
   if(st<2.5&&!isShop&&!door){ float sil=bx(q-vec2(0.,-hs.y-.05),vec2(hs.x+.08,.045),aw); wall=mix(wall,mix(vec3(.42,.42,.41),snowA,uSnow),sil*(1.-far)); }
   float cov=4.*hs.x*hs.y/(sz.x*sz.y),kd=.03+.05*r; vec3 av=mix(col,vec3(kd),cov); float sm=h2(floor(vU*.5)+fs); vec3 ae=vec3(1.,.72,.44)*uNight*cov*occ*.16*(.3+1.4*sm)*(1.+3.*step(250.,vW.z)*smoothstep(180.,380.,dist)); wall=mix(wall,av,far); em=mix(em,ae,far); gl=mix(gl,cov*.8,far);
   tl=(vec2(r2,r3)-.5)*vec2(.050,.040)+(texture2D(tW,m*.23+r).rg-.5)*(st<1.5?.05:.022); }
  if(isShop&&vU.y>0.&&f.y>hs.y+oy+.04&&f.y<hs.y+oy+.5){ wall=mix(vec3(.05,.055,.06),vec3(h1(sd+5.),h1(sd+6.),h1(sd+7.))*.16,.6); em+=wall*uNight*1.6; }
  diffuseColor.rgb=wall; gR=mix(wr,.045,gl); gM=0.; if(gl>.01) gF=mix(.04,st==3.?.16:.10,gl);
  N=normalize(N+(T*wn.x+vec3(0.,1.,0.)*wn.y)*nk*(1.-max(wa,far*.6))); if(gl>.05) N=normalize(N+(T*tl.x+vec3(0.,1.,0.)*tl.y)*(1.-far*.5));
  gG=gl; gT=T; gQ=vec3(m,h1(sd+fs*.13));
  if(N.y>.55) diffuseColor.rgb=mix(diffuseColor.rgb,snowA,uSnow*smoothstep(.55,.8,N.y));
  diffuseColor.rgb*=1.-.22*uWet*(1.-gl)*(1.-uSnow); gE=em+diffuseColor.rgb*(1.-gl)*lampL(vW+N*2.,m.y);
 } else if(st<8.5){ vec2 hq=vec2(vW.x+vW.z,vW.y)*.9; vec4 d=pd(N.y>.5?vW.xz:hq,L_MEADOW); vec3 lf=d.rgb*vec3(.72,.92,.8); diffuseColor.rgb=lf*(.55+.9*h2(floor(vW.xz*14.)+floor(vW.y*14.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.07,.055),uSnow*.7); N=normalize(N+(vec3(h2(floor(vW.xz*18.+vW.y*18.)),.5,h2(floor(vW.zx*18.+vW.y*9.)))-.5)*1.1); if(N.y>.5)diffuseColor.rgb=mix(diffuseColor.rgb,snowA,uSnow*.8); gR=.9; gE=diffuseColor.rgb*lampL(vW,0.);
 } else if(st<9.5){ float x=vU.x/.13; float w=fwidth(x); x*=exp2(-max(0.,ceil(log2(max(w,1e-4)*5.)))); float bar=step(abs(fract(x)-.5),.09); float rail=step(.93,vU.y)+step(vU.y,.12)*step(.07,vU.y); float post=step(fract(vU.x/2.),.03); float a=max(max(bar,rail),post); if(a<.5) discard; diffuseColor.rgb=mix(col,snowA,uSnow*step(.985,vU.y)); gR=.5; gM=.4;
 } else if(st<10.5){ vec2 p=vW.xz; vec4 d,n; vec3 ma=macrog(p,wx,wy,.02703); float hs_=0.;
  if(sd<.5){ lay2(p,L_ASPHALT,wx,wy,d,n); d.rgb*=max(.4,1.+(ma.r-.5)*1.1); hs_=mix(.35,.75,ma.g); }
  else if(sd<1.5){ lay2(p,L_BALLAST,wx,wy,d,n); d.rgb*=mix(vec3(.50,.40,.32),vec3(.66,.59,.52),smoothstep(.25,.7,ma.g))*mix(1.,.62,smoothstep(.36,.2,abs(vU.y-.5))); float sx=fract(vU.x/.61),sw_=fwidth(vU.x)/.61,sl=smoothstep(-sw_,sw_,.21-abs(sx-.42))*smoothstep(.405,.395,abs(vU.y-.5))*step(vU.x,1e5)*step(.001,fwidth(vU.y)); sl=mix(sl,.42*step(abs(vU.y-.5),.40),smoothstep(.18,.5,sw_)); vec4 cs_=pd(vU*vec2(1.,3.),L_CONCRETE); d=mix(d,vec4(cs_.rgb*vec3(.50,.455,.41)*(.75+.5*h1(floor(vU.x/.61)))*(.7+.6*ma.g),.9),sl); n=mix(n,vec4(0.,0.,.5,1.),sl); hs_=.75; }
  else if(sd<3.5){ float tp=smoothstep(.6,.9,N.y)*smoothstep(90.,25.,dist); d=mix(vec4(.105,.072,.052,.85),vec4(.34,.33,.32,.30),tp); n=vec4(0.,0.,1.,1.); gM=.85*tp; }
  else if(sd<4.5){ vec4 a_=pdg(p,L_ASPHALT,wx,wy); n=png(p,L_ASPHALT,wx,wy); float wear=smoothstep(.30,.62,n.z*.45+ma.r*.45+texture2D(tW,p*.06).a*.25); d=vec4(mix(col*.80,a_.rgb*1.1,wear*.62),mix(.55,a_.a,wear)); hs_=.93; }
  else if(sd>5.5){ d=vec4(mix(vec3(.050,.075,.030),vec3(.58),clamp(1.5/(fwidth(vU.y)+.5),0.,1.)),.9); n=png(p,L_ASPHALT,wx,wy); hs_=1.; }
  else { float q_=vU.y,aw_=max(fwidth(q_),1e-4),ln_=step(4000.,vU.x)*step(-.4,q_)*step(q_,8.4)*clamp((.028-abs(q_-floor(q_+.5)))/aw_+.5,0.,min(1.,.056/aw_)); // running track: lane lines from the distance to the inner edge
   d=vec4(mix(vec3(.150,.054,.047)*(.8+1.4*pdg(p,L_ASPHALT,wx,wy).g)*(.78+.44*ma.r),vec3(.56),ln_*.88),.9); n=png(p,L_ASPHALT,wx,wy); hs_=1.; }
  diffuseColor.rgb=d.rgb*mix(1.,n.w,.7); gR=d.a; N=normalize(N+vec3(n.x,0.,n.y)*nk*step(.5,N.y));
  if(uSnow>.01&&hs_>0.&&N.y>.4){ vec4 t=pdg(p,sd>1.5&&sd<4.5?L_SNOW_SLUSH:L_SNOW_TRAMPLED,wx,wy); diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb*(sd>1.5&&sd<4.5?vec3(1.05,.98,.9):vec3(1.)),uSnow*hs_); gR=mix(gR,.7,uSnow*hs_); gM*=1.-uSnow*hs_; }
  float wet=uWet*(1.-uSnow); diffuseColor.rgb*=1.-.42*wet; gR=mix(gR,.32,wet); gE=diffuseColor.rgb*lampL(vW,0.);
 } else { vec2 sl=N.xz; float fl=length(sl); vec2 dr=fl>.02?sl/fl:vec2(1.,0.); vec3 Ta=vec3(-dr.y,0.,dr.x),Up=normalize(vec3(-dr.x*N.y,fl,-dr.y*N.y)+vec3(0.,1e-4,0.)); vec2 q=vec2(dot(vW.xz,Ta.xz),-dot(vW.xz,dr)/max(N.y,.3))+h1(sd)*3.; vec3 c=col; vec4 d,n; vec3 ma=macrog(vW.xz,wx,wy,.05); float lr;
  int l=st<20.5?L_METAL_ROOF:st<21.5?L_BITUMEN_ROOF:L_CLAY_TILE; if(fl<=.02) q=vW.xz; d=pd(q,l); n=pn(q,l); vec3 r=d.rgb/LM[l]; if(st<20.5){ c=col*r*.95; gR=clamp(.52+.35*d.a,.58,.85); gF=mix(.018,.04,smoothstep(.03,.22,dot(col,vec3(.3,.59,.11)))); gM=0.; } /* painted steel is matt: a dark roof stays dark against the sun */ else if(st<21.5){ c=mix(col*r,d.rgb*2.,.35); gR=d.a; } else { lr=dot(col,vec3(.3,.59,.11))/dot(LM[l],vec3(.3,.59,.11)); c=mix(col*r,d.rgb*lr,.5); gR=d.a; } c*=mix(1.,n.w,.8)*max(.4,1.+(ma.g-.5)*.8);
  vec4 o=uOk.x>.5&&N.y>.25?ortho(vW.xz):vec4(0.); bool own_=abs(vC.a*255.-253.)<.5; if(o.w>.01&&!own_){ float lc=dot(r,vec3(.333)); c=mix(c,o.rgb*mix(1.,clamp(lc,.4,1.8),.8*smoothstep(120.,20.,dist)),min(o.w,1.)); }
  { float l_=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l_),c,1.18)*(min(l_,.08)+max(l_-.08,0.)*(own_?.62:.30))/max(l_,.004); } // felt and tin as the towers see them: the picture from the air is lit far brighter
  if(st>20.5&&st<21.5){ n.xy*=.25; gR=max(gR,.9); } N=normalize(N+(Ta*n.x+Up*n.y)*nk*(1.-uSnow*.8)); float sc=uSnow*smoothstep(.35,.62,N.y)*(st<20.5?.93:1.); c*=1.-.35*uWet*(1.-uSnow); diffuseColor.rgb=mix(c,snowA,sc); gR=mix(mix(gR,.4,uWet*.6),.75,sc); if(st>20.5&&st<21.5) gE=diffuseColor.rgb*lampL(vW,0.)*smoothstep(4.,1.5,vS.x*.1); }
 { float k_=smoothstep(120.,1100.,dist),l_=dot(diffuseColor.rgb,vec3(.3,.59,.11)),r_=max(0.,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*1.1); { float g_=uGold*smoothstep(.012,.075,diffuseColor.r-max(diffuseColor.g,diffuseColor.b)*1.12); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,.95,.87),g_); k_*=1.-.75*g_; } diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(l_),diffuseColor.rgb,.70)*vec3(.97,1.,1.05)*mix(1.,.54,smoothstep(.14,.50,l_))*(1.-.9*r_),k_*(1.-uSnow*.5)); } // brick and white plaster grow calmer with distance
 gN=N;`
// Glass: the sky only shows above the roof line across the street; below it the pane mirrors that facade.
export const buildPost = `if(gG>.01){ vec3 V_=normalize(vW-cameraPosition),R_=reflect(V_,gN); float rn=max(dot(R_,normalize(cross(gT,vec3(0.,1.,0.)))),.06),D_=16.+14.*gQ.z,hs_=gQ.z*99.; bool op_=false; vec3 oc_=vec3(0.);
 #ifdef OPP
 if(gO.x>0.){ D_=gO.x; op_=true; hs_=gO.z*.00137; oc_=gO.z>.5?rgb_(gO.z):vec3(0.); } // the house that really stands opposite (walls_out.py)
 #endif
 vec2 u_=gQ.xy+vec2(dot(R_,gT),R_.y)/rn*D_; vec2 ul_=u_+(texture2D(tW,gQ.xy*.31+hs_).rg-.5)*2.2*uNight; float k_=floor(u_.x/27.),H_=9.+13.*h1(k_+floor(hs_)); 
 #ifdef OPP
 if(op_) H_=gO.z>.5?gO.y+(h1(k_+hs_)-.5)*1.5:gO.y-1.+9.*texture2D(tW,vec2(u_.x*.0061,hs_*.37)).a+2.5*texture2D(tW,vec2(u_.x*.047,hs_)).a+.8*texture2D(tW,vec2(u_.x*.21,u_.y*.13)).a; u_.y-=op_?gO.w:0.; H_-=op_?gO.w:0.;
 #endif
 float hw_=max(fwidth(u_.y),.05),sk=smoothstep(H_-.2-hw_,H_+.2+hw_,u_.y)*step(0.,rn);
 vec2 c_=vec2(fract(u_.x/3.1),fract(u_.y/3.4)); vec2 a_=min(fwidth(u_)/3.2,vec2(.4))+.006,b_=abs(c_-vec2(.5)); float hs1_=h1(floor(u_.x/3.1)*3.3+floor(u_.y/3.4)*7.1+hs_),fr1_=smoothstep(.245+a_.x,.245-a_.x,b_.x)*smoothstep(.235+a_.y,.235-a_.y,b_.y)*step(3.4,u_.y),pn1_=smoothstep(.215+a_.x,.215-a_.x,b_.x)*smoothstep(.205+a_.y,.205-a_.y,b_.y)*smoothstep(.012-a_.x*.3,.02+a_.x,abs(c_.x-.38-.24*step(.5,h1(hs_*7.))))*fr1_,w_=smoothstep(.29-a_.x,.29+a_.x,c_.x)*smoothstep(.71+a_.x,.71-a_.x,c_.x)*smoothstep(.24-a_.y,.24+a_.y,c_.y)*smoothstep(.76+a_.y,.76-a_.y,c_.y)*step(3.4,u_.y); vec3 fc=mix(vec3(.42,.38,.31),vec3(.30,.16,.11),step(.6,h1(k_*3.7+gQ.z))); if(op_) fc=dot(oc_,vec3(1.))>.01?oc_:vec3(.055,.085,.03);
 if(dot(oc_,vec3(1.))>.01||!op_){ fc=mix(fc,fc*.45+vec3(.26),fr1_*.8); fc=mix(fc,mix(vec3(.05,.065,.085),vec3(.24,.27,.31),hs1_*hs1_),pn1_); fc*=1.-.30*smoothstep(.10,.0,abs(c_.y-.24))*(1.-fr1_)*smoothstep(.27,.23,b_.x)*step(3.4,u_.y); fc*=mix(.80,1.,smoothstep(0.,9.,u_.y)); } else fc*=(.45+1.3*texture2D(tW,u_*.045+hs_).a*texture2D(tW,u_*.21).b*2.)*smoothstep(-2.,9.,u_.y); fc=mix(vec3(dot(fc,vec3(.3,.59,.11))),fc,.72)*mix(.5,.9,smoothstep(2.9,3.5,u_.y)); fc=mix(vec3(.10,.099,.096),fc,smoothstep(.2,.5+hw_,u_.y+.25*h1(floor(u_.x/2.3)+hs_)));
 float F_=gF+(1.-gF)*pow(1.-max(dot(-V_,gN),0.),5.); vec3 fr_=fc*irradiance*.3183*1.5; if(uNight>.01&&u_.y>3.4&&(oc_.x>0.||!op_)) { vec2 lc_=floor(ul_/vec2(3.1,3.4)),lq_=abs(fract(ul_/vec2(3.1,3.4))-.5); float e1_=h2(lc_+hs_),e2_=h1(e1_*77.+.3); fr_+=mix(vec3(1.,.62,.30),vec3(1.,.86,.66),e2_)*smoothstep(.26,.12,lq_.x)*smoothstep(.27,.12,lq_.y)*step(.74,e1_)*(.10+.30*e2_*e2_)*uNight; } outgoingLight+=(fr_*F_-reflectedLight.indirectSpecular)*(1.-sk)*gG*.92; }`
