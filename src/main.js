import './preferences.js'
import './steady.js'
import { card, fault, guard, keepPlace, notice, watchCard } from './guard.js'
import { read, readJSON, write } from './store.js'
import { open } from './later.js'
import * as THREE from 'three'
import { plainShadows } from './plaindepth.js'
import { seenShadows } from './shadowview.js'
import { tenBit } from './tenbit.js'
import { installSunFilter, sunRadius } from './sunside.js'
import { AirLight } from './air.js'
import { oneStep } from './onestep.js'
import { lateOrder } from './order.js'
import { FirstUse } from './firstuse.js'
import './spheres.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { square } from './corners.js'
import { N8AOPass } from 'n8ao'
import { U, coverGLSL } from './shared.js'
import { Footprints } from './footprints.js'
import { Drainage } from './drainage.js'
import { COVER } from './cover.js'
import { buildTextures } from './textures.js'
import { loadMaterials, PH } from './materials.js'
import { loadWater } from './water.js'
import { Sky } from './sky.js'
import { LAMPS } from './lamps.js'
import { loadWorld } from './world.js'
import { Outer } from './outer/index.js'
import { Trees, cells, lampGeo, benchGeo, stopGeo, signalGeo, propMat, personGeo, personMat, carGeo } from './models.js'
import { Traffic, People } from './actors.js'
import { Sound } from './audio.js'
import { initRadio } from './radiohud.js'
import { TileStream } from './ortho.js'
import { Reflect } from './reflect.js'
import { EYE } from './eye.js'
import { FROST, rime, nextSeason } from './frost.js'
import { SeatView } from './seatview.js'
import { leanAO, leanUniforms } from './cheap.js'
import { QUAL, TOUCH, DISTANCE } from './quality.js'
import { saveGraphics } from './graphics.js'
import { graphicsMenu } from './settings.js'
import { initTouch, input } from './touch.js'
import { initFullscreen } from './fullscreen.js'
import { initPad } from './gamepad.js'
import { ARRIVE } from './arrive.js'
import { Landmarks } from './landmarks.js'
import { Facades, balcGeo, balcList, balcKind, balcTint } from './facades3d.js'
import { Crowd } from './crowd.js'
import { Wreck } from './wreck.js'
import { Trees3D } from './trees3d.js'
import { saddleFov, saddlePitch } from './cycleview.js'
import { barAngle } from './cyclefit.js'
import { Props3D } from './props3d.js'
import { Birds } from './life.js'
import { River } from './river3d.js'
import { FarRound as Far3D } from './outer/far.js'
import { Roofs } from './roofs.js'
import { Solids, POST, BOX, LIGHT, CAR } from './solids.js'
import { GQ, pause } from './gpuq.js'
import { warm, warmPost } from './warm.js'
import { Pace } from './pace.js'
import { LowScene, lens, tight } from './post.js'
import { Assist } from './assist.js'
import { DashCam } from './dashcam.js'
import { WHEEL } from './cockpit.js'
import { Splash } from './splash.js'
import { photo, slimShadow } from './texgpu.js'
import { Crash } from './crash.js'
import { Tramway } from './tramway.js'
import { Kerbs } from './kerbs.js'
import { Flora } from './flora.js'
import { Marks } from './marks.js'
import { finer } from './lids.js'
import { Ride, TRAMS } from './tramride.js'
import { Show } from './tramshow.js'
import { Transport } from './transport.js'
import { Driving, under } from './driving.js'
import { Trains } from './trains.js'
import { HallGate } from './hallgate.js'
import { PhotoMode } from './photomode.js'
import { Sights } from './sights.js'
import { Chart } from './outer/chart.js'
import { BigMap } from './outer/map.js'
import { signposts } from './outer/signpost.js'
import { CityWalk } from './citywalk.js'
import { Ferry } from './lakeferry.js'
import { BoatTrip } from './boatride.js'
import { Park } from './park.js'
import { Theatre } from './theatre.js'
import { key } from './keyname.js'
import { Parkour, walkInput } from './parkour.js'
import { ParkourMap } from './parkourmap.js'
import { ParkourFX } from './parkourfx.js'
import { ChaseCam } from './chasecam.js'
import { curtain } from './curtain.js'
import { coming } from './packed.js'
import { StartPage, mobileStart } from './startpage.js'
import { intro, introProgress, introEnd } from './intro/index.js'
import { initControls, helpOn, toggleHelp, watch } from './controls.js'
import { notch, dayText, button } from './screen.js'
import { driving } from './motion.js'
import { iceSkating } from './skate/index.js'
import { skateLink } from './skate/landing.js'
import { wallet, euros, reward } from './wallet.js'
import { concert } from './laikku.js'
import { moments } from './moments/index.js'
import { momentLink } from './moments/list.js'
import { switchLanguage } from './language.js'
import { kiosk } from './kiosk.js'
import { streetSpeech } from './speech.js'
import './speech.css'
import { greetingOffer } from './greetings.js'
import { cityHour } from './clock.js'
import { Drone, pilotSpot, sticks } from './drone.js'
import { shareView, startView, viewLink } from './viewlink.js'
import './drone.css'
import './touch.css'
import { Swoop } from './swoop.js'
const $ = (s) => document.querySelector(s)
if (TOUCH) document.body.classList.add('touch')
initControls()
const Q = new URLSearchParams(location.search),
  prog = (v, k = 0.62) => {
    prog.top = Math.max(prog.top || 0, v * k)
    $('#bar i').style.width = prog.top * 100 + '%'
    introProgress(prog.top)
  },
  tick = () => new Promise((r) => setTimeout(r, 0))
// Optional test drives use the usual world streaming, vehicle and controls.
// Explicit coordinates (e.g. after changing graphics settings) take priority.
// Old parkour links open the normal city in third person.
const sharedView = startView(Q)
const skateStart = skateLink(Q)
const momentStart = momentLink(Q)
if (Q.has('parkour')) Q.set('third', '')
const testDrive = !Q.has('x') && Q.get('physics')
const driveStart =
  testDrive === 'ice' ? { x: -435, z: -1330, a: 2.24 } : testDrive === 'drive' ? { x: -145.55, z: -6, a: 0.153 } : null
if (testDrive === 'ice') {
  Q.set('winter', '')
  if (!Q.has('h')) Q.set('h', '12.5')
}
if (driveStart) {
  Q.set('x', driveStart.x)
  Q.set('z', driveStart.z)
}
const renderer = card(
  () =>
    new THREE.WebGLRenderer({
      canvas: $('#c'),
      powerPreference: 'high-performance',
      antialias: false,
      depth: false /* everything with a depth is drawn into pictures of its own; the screen gets the last step only */
    })
)
let reloadPlace = () => new URL(location.href)
watchCard($('#c'), (low) => {
  const url = reloadPlace()
  location.replace(low ? saveGraphics(url, { preset: 'low', distance: 'preset', scale: 'adaptive' }, write) : url)
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.shadowMap.autoUpdate = false
/* once a frame, not again for the see-through parts */ renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.info.autoReset = false
leanUniforms(renderer.getContext())
const fresh = new FirstUse(renderer)
plainShadows(renderer)
renderer.debug.checkShaderErrors = import.meta.env.DEV && !Q.has('lean') // asking for errors waits for every shader: only while developing (?lean = as published)
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 16000)
camera.rotation.order = 'YXZ'
coming.on = (part) => prog(0.05 + 0.25 * part, 1)
async function boot() {
  await tick()
  GQ.pump()
  const ovs =
    QUAL.low && !(import.meta.env.DEV && Q.has('dev'))
      ? photo(renderer, import.meta.env.BASE_URL + 'photo/aerial/overview.webp', 1920, 1536, {
          srgb: true,
          an: 8,
          p: 1,
          light: true
        })
      : null
  ovs?.catch(() => {})
  const an = Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    scans = loadMaterials(renderer, an),
    loops = loadWater(renderer),
    setTx = (tx) => Object.entries(tx).forEach(([k, v]) => (U[k].value = v))
  setTx(buildTextures(an, false))
  prog(0.08)
  await tick()
  // sky, lights and world come side by side; their shaders are translated while the pictures still arrive
  const contactShadows = installSunFilter(!QUAL.low) && !QUAL.low
  const sky = new Sky(renderer, scene, U.tW.value),
    Wi = Q.has('winter') ? 1 : 0,
    hr = +(Q.get('h') || 17.2),
    head = new THREE.SpotLight(0xfff0d8, 0, 75, 0.62, 0.55, 1.4),
    rig = new THREE.Group()
  slimShadow(sky.sun)
  seenShadows(sky.sun, camera)
  lateOrder(renderer, sky)
  rig.add(head, head.target)
  scene.add(rig) // the lamp has a place of its own: hidden with the car (or by the AO pass) it would change the number of lights and with it every shader
  U.uSnow.value = Wi
  const skyOk = sky.photo(Wi ? 45 : 196, hr, [0.32, 0.72, 0.97][+(Q.get('w') || 0)], Wi).then((ok) => {
    sky.update(Wi ? 45 : 196, hr, [0.32, 0.72, 0.97][+(Q.get('w') || 0)], true)
    return ok
  })
  const drainage = new Drainage(U) // uniforms must exist before the first terrain warm-up
  const W = await loadWorld(
      scene,
      prog,
      renderer,
      Q.has('x') ? { x: +Q.get('x'), z: +Q.get('z') } : { x: -104, z: 27 }
    ),
    M = W.meta,
    outer = new Outer(renderer, scene, camera, W) /* the world round the centre */
  W.drainage = drainage
  W.tramway = new Tramway(W, scene)
  const marks = new Marks(W, scene),
    kerbs = new Kerbs(W, scene)
  kerbs.W = finer(W)
  const flora = new Flora(W, scene, kerbs, renderer)
  const ready = [
    skyOk.then(() => warm(renderer, scene, camera)),
    scans.then((t) => {
      setTx(t || buildTextures(an))
      if (!t) scene.traverse((o) => o.material && (o.material.needsUpdate = true))
    }),
    loops,
    ...W.wait
  ]
  for (const p of ready) p.catch(() => {})
  const DEV = import.meta.env.DEV && Q.has('dev'),
    AB = import.meta.env.BASE_URL + (DEV ? 'photo/_dev/' : 'photo/aerial/'),
    EX = DEV ? 'jpg' : 'webp'
  let oa = null,
    ob = null
  // the tile arrays take up to 470 MB on the graphics card, so they are only made when there are pictures to put in them
  try {
    const t = ovs
      ? await ovs
      : new THREE.Texture(
          await createImageBitmap(await (await fetch(`${AB}overview.${EX}`)).blob(), {
            colorSpaceConversion: 'none',
            ...(QUAL.low ? { resizeWidth: 1920, resizeHeight: 1536, resizeQuality: 'high' } : {})
          })
        )
    if (!ovs) {
      t.flipY = false
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.needsUpdate = true
    }
    const hs =
      QUAL.hi && !DEV
        ? await fetch(AB + 'index.json')
            .then((r) => r.json())
            .then((J) => new Set(J.hi.cells.map((c) => c[0] + '_' + c[1])))
            .catch(() => null)
        : null // which close-up tiles exist
    oa = new TileStream(renderer, {
      x0: M.x0,
      z0: M.z0,
      size: 256,
      nx: 15,
      nz: 12,
      px: QUAL.low ? 1024 : 2048,
      layers: QUAL.low ? 6 : 12,
      url: (i, j) => `${AB}t_${i}_${j}.${EX}`
    })
    ob = QUAL.hi
      ? new TileStream(renderer, {
          x0: M.x0,
          z0: M.z0,
          size: 64,
          nx: 60,
          nz: 48,
          px: 2048,
          layers: 9,
          url: (i, j) => `${AB}hi_${i}_${j}.${EX}`,
          has: hs && ((i, j) => hs.has(i + '_' + j))
        })
      : null
    U.tOv.value = t
    U.tOa.value = oa.tex
    U.tOaI.value = oa.lut
    U.uOa.value.set(M.x0, M.z0, 256, 0)
    U.uOk.value.x = 1
    U.uOk.value.z = 1
    if (DEV) U.uOg.value.set(0.3, 0.72, 1)
    if (ob) {
      U.tOb.value = ob.tex
      U.tObI.value = ob.lut
      U.uOb.value.set(M.x0, M.z0, 64, 0)
      U.uOk.value.y = 1
    } else {
      U.tOb.value = oa.tex
      U.tObI.value = oa.lut
    }
  } catch (e) {
    console.warn('no aerial photos', e)
  }
  $('#msg').textContent = 'Planting 25,000 trees and parking the cars…'
  await tick()
  const trees = new Trees(renderer, scene, W)
  prog(0.93)
  await tick()
  const up = new THREE.Vector3(0, 1, 0),
    q0 = new THREE.Quaternion(),
    v0 = new THREE.Vector3(),
    one = new THREE.Vector3(1, 1, 1),
    pm = propMat(),
    place = (v, m) => m.compose(v0.set(v[0], W.ground(v[0], v[1]), v[1]), q0.setFromAxisAngle(up, v[2] || 0), one)
  M.balc = await balcList(M.balc)
  const props = [
    ...cells(scene, lampGeo(), pm, M.lamps, 650, true, place),
    ...cells(scene, benchGeo(), pm, M.bench, 160, true, place),
    ...cells(
      scene,
      stopGeo(),
      pm,
      [...M.stops, ...M.tstops.map(([x, z, a]) => [x - Math.sin(a) * 0, z, a])],
      420,
      true,
      place
    ),
    ...cells(scene, signalGeo(), pm, M.signals, 300, true, place),
    ...[0, 1, 2, 3].flatMap((k) =>
      cells(
        scene,
        balcGeo(k),
        pm,
        M.balc.filter((v) => balcKind(v) === k),
        QUAL.low ? 400 : 750,
        true,
        (v, m) => m.compose(v0.set(v[0], v[1], v[2]), q0.setFromAxisAngle(up, v[3]), new THREE.Vector3(v[4], 1, 1)),
        (v, i, c) => (v[6] ? c.setRGB(...v[6].map((x) => x * 1.3)) : c.setRGB(...balcTint(v)))
      ).map((q) => ((q.userData.lod = [q.geometry, balcGeo(k, true)]), q))
    )
  ]
  // signal lamps
  const sg = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.095, 10, 8),
    new THREE.MeshBasicMaterial({ toneMapped: true }),
    M.signals.length
  )
  {
    const m = new THREE.Matrix4()
    M.signals.forEach((s, i) => {
      m.makeTranslation(0, -50, 0)
      sg.setMatrixAt(i, m)
      sg.setColorAt(i, new THREE.Color(1, 0, 0))
    })
    sg.frustumCulled = false
    scene.add(sg)
  }
  let sgP = -1
  const sigUpd = (ph) => {
    if (ph === sgP) return
    sgP = LAMPS.ph = ph
    const m = new THREE.Matrix4(),
      c = new THREE.Color()
    M.signals.forEach((s, i) => {
      const ew = Math.abs(Math.sin(s[2])) > Math.abs(Math.cos(s[2])),
        red = ew === !!ph
      m.makeTranslation(
        s[0] + Math.sin(s[2]) * 0.2,
        W.ground(s[0], s[1]) + (red ? 3.13 : 2.57),
        s[1] + Math.cos(s[2]) * 0.2
      )
      sg.setMatrixAt(i, m)
      sg.setColorAt(i, red ? c.setRGB(6, 0.25, 0.1) : c.setRGB(0.2, 5, 1.6))
    })
    sg.instanceMatrix.needsUpdate = sg.instanceColor.needsUpdate = true
  }
  const traffic = new Traffic(scene, W, { cars: QUAL.cars, trams: TRAMS }),
    people = new People(scene, W, QUAL.people),
    sound = new Sound(),
    land = new Landmarks(renderer, scene, camera, W),
    facades = new Facades(renderer, scene, camera, W),
    trees3d = new Trees3D(renderer, scene, W, sky.sun, trees),
    props3d = new Props3D(renderer, scene, W, props, sg),
    river3d = new River(scene, W, land, props, props3d)
  const far3d = new Far3D(renderer, scene, camera, W, trees3d),
    roofs = new Roofs(scene, camera, W, land)
  const solids = (W.solid = new Solids(W, scene)) // railings, furniture, trunks, cars
  solids.rails = (x, z) => kerbs.rail(x, z)
  const trains = new Trains(renderer, scene, camera, W)
  // player avatar and car
  const pg = personGeo(),
    aw = new THREE.InstancedBufferAttribute(new Float32Array(2), 2)
  pg.setAttribute('aW', aw)
  const av = new THREE.InstancedMesh(pg, personMat(), 1)
  av.setColorAt(0, new THREE.Color(0x7a2320))
  av.castShadow = av.receiveShadow = true
  av.frustumCulled = false
  scene.add(av)
  const mine = new THREE.Mesh(carGeo(1), traffic.mat.clone())
  {
    const c = mine.geometry.attributes.color,
      e = mine.geometry.attributes.aE
    for (let i = 0; i < c.count; i++)
      if (c.getX(i) === 1 && c.getY(i) === 1 && !e.getX(i)) c.setXYZ(i, 0.42, 0.03, 0.025)
  }
  mine.material = propMat({ r: 0.2, m: 0.3 })
  mine.castShadow = mine.receiveShadow = true
  scene.add(mine)
  head.position.set(0, 0.8, -2.1)
  head.target.position.set(0, 0, -14)
  // precipitation
  // rain and snow: points in two boxes round the eye, a dense near one and a wide one. Real sizes: far drops thin out into haze, lamps light them at night
  const rn = QUAL.low ? 9000 : 26000,
    mkP = (pts) => {
      const n = pts ? rn : (rn * 0.36) | 0,
        k = pts ? 1 : 2,
        a = new Float32Array(n * k * 4),
        g = new THREE.BufferGeometry()
      for (let i = 0; i < n; i++) {
        const q = [Math.random(), Math.random(), Math.random(), Math.random()]
        for (let j = 0; j < k; j++) a.set([q[0], q[1], q[2], q[3] * 0.98 + j], (i * k + j) * 4)
      }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * k * 3), 3))
      g.setAttribute('q', new THREE.BufferAttribute(a, 4))
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: U.uTime,
          uC: { value: new THREE.Vector3() },
          uA: { value: 0 },
          uL: { value: new THREE.Color() },
          uPx: { value: 600 },
          uLp: U.uLp,
          uLc: U.uLc,
          uNight: U.uNight,
          uRf: U.uRf,
          uRy: U.uRy,
          tCv: U.tCv,
          uCv: U.uCv
        },
        vertexShader: `attribute vec4 q; ${coverGLSL} uniform float uTime,uPx,uNight,uRy; uniform vec4 uRf; uniform vec3 uC,uL; uniform vec4 uLp[${U.uLp.value.length}]; uniform vec3 uLc[${U.uLp.value.length}]; varying float vA; varying vec3 vL;
 void main(){ float r=fract(q.w),e=step(1.,q.w),near=step(.55,r),h=fract(r*37.7); vec3 b=mix(vec3(46.,26.,46.),vec3(15.,11.,15.),near),p=q.xyz*b; ${pts ? 'p.y-=uTime*(.9+.7*h); p.x+=sin(uTime*(.5+h)+q.z*40.)*.5+uTime*.7; p.z+=cos(uTime*(.4+.8*h)+q.x*40.)*.5;' : 'p.y-=uTime*(7.+2.*h); p.x+=uTime*.9;'} p=mod(p-uC,b)-b*.5+uC; vec3 c=p; ${pts ? '' : 'float ln=.12+.2*h; p.y+=e*ln; p.x-=e*ln*.12;'}
  vec4 m=viewMatrix*vec4(p,1.); float d=max(-m.z,.1); gl_Position=projectionMatrix*m; vec3 o=vec3(0.); if(uNight>.02) for(int i=0;i<${U.uLp.value.length};i++){ vec3 l=uLp[i].xyz-c; o+=uLc[i]*uLp[i].w/(1.2+dot(l,l))*smoothstep(.0,3.,l.y+1.5); } vL=uL+o*uNight*${pts ? '1.6' : '.85'};
  float R=b.x*.5; vA=smoothstep(R,R*.6,d)*smoothstep(${pts ? '.5,1.5' : '1.2,4.'},d)*mix(1.,smoothstep(5.,9.,d),1.-near); ${pts ? 'float s=(.009+.021*h*h*h)*uPx/d; gl_PointSize=clamp(s,1.6,13.); vA*=min(1.,s*s/2.56)*mix(1.,.55,smoothstep(6.,13.,s));' : 'vA*=clamp(.0022*uPx/d,.0,1.)*(.5+.5*h)*(1.-e*.7);'} vec2 rf=c.xz-uRf.xy; if(c.y<uRy&&abs(rf.x*uRf.z-rf.y*uRf.w)<2.1&&abs(rf.x*uRf.w+rf.y*uRf.z+3.65)<6.05) vA=0.; if(coverF(c+vec3(0.,1.4,0.))>.5) vA=0.; }`,
        fragmentShader: `uniform float uA; varying float vA; varying vec3 vL; void main(){ ${pts ? 'float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vL,uA*vA*smoothstep(.5,.12,d));' : 'gl_FragColor=vec4(vL,uA*vA);'} }`
      })
      const o = pts ? new THREE.Points(g, m) : new THREE.LineSegments(g, m)
      o.frustumCulled = false
      o.renderOrder = 5
      scene.add(o)
      return o
    }
  const rain = mkP(false),
    flakes = mkP(true),
    splash = new Splash(scene, W)
  // post
  const comp = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType,
        depthBuffer: false /* the scene has its own; these only hold pictures */
      })
    ),
    ao = QUAL.ao ? new N8AOPass(scene, camera, innerWidth, innerHeight) : null
  let bloom,
    smaa,
    op10,
    lite = 0
  if (ao) {
    ao.configuration.aoRadius = 2.6
    ao.configuration.distanceFalloff = 1
    ao.configuration.intensity = 2.6
    ao.configuration.gammaCorrection = false
    ao.configuration.halfRes = true
    ao.configuration.depthAwareUpsampling = true
    ao.setQualityMode(QUAL.aoMode)
    comp.addPass(ao)
    leanAO(ao, scene, camera)
    ao.air = new AirLight(ao, sky, head)
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.22, 0.6, 1.15)
    comp.addPass(tight(bloom))
    const op = (op10 = new OutputPass())
    op.uniforms.uWB = U.uWB
    op.uniforms.uTn = U.uTn
    comp.addPass(op)
    if (QUAL.smaa) comp.addPass((smaa = square(new SMAAPass())))
  } else comp.addPass((bloom = new LowScene(renderer, scene, camera, U.uWB)))
  const refl = QUAL.ao ? new Reflect(camera) : null,
    grade = new ShaderPass(lens())
  grade.uniforms.tn = U.uTn
  comp.addPass(grade)
  if (op10) {
    oneStep(ao, op10, comp)
    tenBit(comp, op10, smaa, grade)
  }
  fresh.start(scene, camera, comp)
  // the picture is drawn at pr and grown to the screen's own size (at most twice the page's) in the last step
  let pr = Math.min(devicePixelRatio, QUAL.pr)
  let renderWidth, renderHeight, renderScale
  const buf = new THREE.Vector2(),
    size = () => {
      if (!innerWidth || !innerHeight) return // a window that is folded away has no size
      const out = Math.max(pr, Math.min(devicePixelRatio, 2)),
        g = grade.uniforms
      // A fullscreen transition can deliver several identical resize events.
      const changed = innerWidth !== renderWidth || innerHeight !== renderHeight
      if (!changed && renderScale === pr && renderer.getPixelRatio() === out) return
      camera.aspect = innerWidth / innerHeight
      camera.updateProjectionMatrix()
      if (
        renderer.getPixelRatio() !== out ||
        renderer.domElement.width !== Math.floor(innerWidth * out) ||
        renderer.domElement.height !== Math.floor(innerHeight * out)
      ) {
        renderer.setPixelRatio(out)
        renderer.setSize(innerWidth, innerHeight, false)
      }
      // EffectComposer.setPixelRatio already resizes every pass.
      if (renderScale !== pr) comp.setPixelRatio(pr)
      if (changed) comp.setSize(innerWidth, innerHeight)
      renderWidth = innerWidth
      renderHeight = innerHeight
      renderScale = pr
      buf.set(Math.floor(innerWidth * pr), Math.floor(innerHeight * pr))
      renderer.hpx = buf.y
      g.sc.value.set(comp.renderTarget1.width, comp.renderTarget1.height)
      g.up.value = out > pr * 1.02 ? 1 : 0
      g.sh.value = QUAL.low ? 0.1 : 0.05
      refl?.size(innerWidth * pr, innerHeight * pr)
    }
  renderer.getDrawingBufferSize = (v) => v.copy(buf)
  addEventListener('resize', size)
  size()
  outer.pool()
  ready.push(warm(renderer, scene, camera), warmPost(renderer, camera, comp.passes))
  const MS = 0.5,
    chart = new Chart() // the drawn map of the whole area (outer/chart.js); MS: pixels a metre of the round map
  const found = new Set(readJSON('tre-found', []))
  let sights = null
  // ---------------------------------------------------------------- state
  const S = {
    mode: 'walk',
    cam: Q.has('third') ? 1 : 0,
    yaw: 0,
    pitch: 0,
    p: new THREE.Vector3(),
    vy: 0,
    on: true,
    v: 0,
    steer: 0,
    car: { x: 0, y: 0, z: 0, a: 0, p: 0, r: 0 },
    hour: +(Q.get('h') || 17.2),
    snow: Q.has('winter') ? 1 : 0,
    weather: +(Q.get('w') || 0),
    speed: 0,
    ph: 0,
    play: false,
    time: 0,
    bob: 0
  }
  const WE = [
    ['clear', 0.32, 0],
    ['cloudy', 0.72, 0],
    ['wet', 0.97, 1]
  ]
  let cloud = WE[S.weather][1],
    wet = 0,
    damp = 0 // wet: what falls now, damp: what lies on the ground
  const spot = (x, z, dry) => {
    if (W.inside(x, z) || (dry && W.ground(x, z) < W.water(x, z)))
      for (let r = 4; r < 90; r += 3)
        for (let a = 0; a < 6.28; a += 0.4) {
          const X = x + Math.cos(a) * r,
            Z = z + Math.sin(a) * r
          if (!W.inside(X, Z) && W.height(X, Z) > W.water(X, Z)) return [X, Z]
        }
    return [x, z]
  }
  const surfaces = (outer.parkourMap = new ParkourMap(W))
  const drone = (S.drone = new Drone(W, surfaces, outer)),
    swoop = (outer.swoop = new Swoop(camera, (x, z) => W.height(x, z)))
  let transport, freerun, parkourFX
  const tp = (x, z, yaw, dry) => {
    S.skate?.travel()
    S.moments?.travel()
    S.concertSeat = null
    if (outer.far(x, z))
      return outer.go(x, z, () => {
        tp(x, z, yaw, dry)
        if (!S.car.kt && S.mode === 'walk') parkMine()
      })
    outer.stay() // on the way to a far place, but now it is this one
    freerun?.reset()
    parkourFX?.reset()
    transport?.travel()
    S.park?.drop()
    ;[x, z] = spot(x, z, dry)
    if (S.mode === 'tram' || S.mode === 'lift' || S.mode === 'boat' || S.mode === 'park') {
      S.ride && (S.ride.riding = false)
      if (S.mode === 'boat') S.cam = 0
      S.mode = 'walk'
    }
    const q = solids.land(people.net, x, z)
    q ? S.p.set(...q) : S.p.set(x, W.ground(x, z), z)
    S.vy = 0
    S.dry = S.dry1 = S.climb = null
    S.wet = 0
    if (yaw !== undefined) S.yaw = yaw
    if (S.mode === 'drive') {
      const c = S.car
      c.x = x
      c.z = z
      c.y = S.p.y
      S.v = S.steer = 0
      if (!solids.room(traffic, x, z, c.y, c.a)) {
        const b = solids.park(traffic, x, z, c.y)
        if (b) {
          Object.assign(c, b, { p: 0, r: 0 })
          S.p.set(c.x, c.y, c.z)
          S.yaw = c.a
        }
      }
    } else if (S.mode === 'fly') {
      drone.launch(S)
      S.p.y += 58
    }
    trees.update(S.p, true)
    traffic.dirty = true
  }
  const parkMine = () => {
    const b = solids.park(traffic, S.p.x, S.p.z, S.p.y)
    if (b) Object.assign(S.car, b, { p: 0, r: 0, autoPark: true })
  }
  tp(-104, 27, 2.5)
  parkMine()
  const launchSite = mobileStart(TOUCH, Q, M.sights)
  const framed = !!launchSite || Q.has('x')
  if (launchSite) {
    // Look across the square towards Vanha kirkko and Tammerkoski. Use the same lens before and after Start.
    const [, x, z] = launchSite
    S.p.set(x, W.ground(x, z) + 64, z)
    S.mode = 'fly'
    S.yaw = -0.62
    S.pitch = -0.56
    drone.reset(S.yaw, null, S.pitch)
  }
  /* the market and the city hall in front, clear of the stalls */ if (Q.has('x')) {
    await outer.reach(+Q.get('x'), +Q.get('z'))
    tp(+Q.get('x'), +Q.get('z'), +(Q.get('yaw') || 0))
    S.pitch = +(Q.get('pitch') || 0)
    if (skateStart) {
      // Walking puts the feet on the ice, but it doesn't run behind the start page.
      S.p.y = W.water(S.p.x, S.p.z) + 0.03
      if (!Q.has('auto') && !TOUCH) S.yaw += 0.42
    }
    if (Q.has('y')) {
      // Keep the exact lens position, even over a roof or a lake.
      S.mode = 'fly'
      S.p.set(+Q.get('x'), +Q.get('y'), +Q.get('z'))
      drone.reset(S.yaw, sharedView, S.pitch)
      camera.fov = drone.fov
      camera.updateProjectionMatrix()
    }
    parkMine()
  }
  const toast = (h, p, t = 5200) => {
    const e = $('#toast')
    e.children[0].textContent = h
    e.children[1].textContent = p
    e.classList.add('on')
    clearTimeout(toast.t)
    toast.t = setTimeout(() => e.classList.remove('on'), t)
  }
  // Geometry, textures and post-processing are allocated at boot. Keep the view when rebuilding them.
  let settings,
    slowHint = false
  const here = () => {
    const u = new URL(location.href),
      s = u.searchParams
    if (S.play) {
      // Indoor coordinates are in a separate room underneath the city.
      if (hall.in || S.mode === 'fly') {
        const view = new URL(viewLink(location.href, S, camera, hall.in ? hall.at.doors[0] : null))
        for (const k of ['x', 'z', 'yaw', 'view', 'y', 'pitch', 'roll', 'fov', 'h', 'w', 'winter', 'frost']) s.delete(k)
        view.searchParams.forEach((v, k) => s.set(k, v))
        return u
      }
      for (const [k, v] of [
        ['x', S.p.x],
        ['z', S.p.z],
        ['yaw', S.yaw],
        ['pitch', S.pitch]
      ])
        s.set(k, v.toFixed(4))
      for (const k of ['view', 'y', 'roll', 'fov']) s.delete(k)
      s.set('w', S.weather)
    }
    s.set('h', String(Math.floor(S.hour * 1e5) / 1e5))
    S.snow ? s.set('winter', '') : s.delete('winter')
    S.frost ? s.set('frost', '') : s.delete('frost')
    return u
  }
  reloadPlace = here
  const mapOn = () => $('#map').classList.contains('on')
  // the mouse pointer: caught while one plays, free on every page that has something to click
  const lock = () => {
    if (S.play && S.mode !== 'skate' && !input.touch && !input.pad && !document.pointerLockElement)
      $('#c')
        .requestPointerLock?.()
        ?.catch?.(() => {})
  }
  // what the player steers stands still while the map or the page of keys is open; whoever is carried rides on
  const resting = () =>
    !!outer.flight.phase ||
    ((mapOn() || helpOn() || (input.menu && (S.mode !== 'fly' || drone.acro))) &&
      !['tram', 'boat', 'park'].includes(S.mode))
  const letGo = () => {
    Object.keys(K).forEach((k) => (K[k] = false))
    S.skate?.release()
  }
  watch.help = (open) => {
    letGo()
    open ? document.exitPointerLock?.() : lock()
    if (open && !S.play) $('#help .close').focus()
  }
  const PAGE = { ArrowUp: -60, ArrowDown: 60, PageUp: -400, PageDown: 400 },
    QUIET = /^(Shift|Control|Alt|Meta|Caps|Tab|F\d)/
  const fpv = $('#fpv')
  const share = () =>
    shareView(S, camera, hall, (title, detail) => {
      if (foto.on) foto.say(title)
      else toast(title, detail, 3600)
    })
  // out of the drone: on foot right under it, on the street or on the roof there
  const land_ = () => {
    const { x, z } = S.p,
      y = drone.floor(x, S.p.y, z),
      yaw = S.yaw
    swoop.down(undefined, 0, 0, 0.9)
    S.mode = 'walk'
    S.cam = 0
    drone.acro = drone.home = null
    S.speed = S.vy = S.wet = S.pitch = 0
    if (W.inside(x, z) && y > W.ground(x, z) + 2 && y > W.water(x, z) + 1) {
      S.p.set(x, y + 0.05, z)
      S.on = true
      S.climb = S.dry = S.dry1 = null
      trees.update(S.p, true)
      traffic.dirty = true
      return
    }
    const at = pilotSpot(W, people.net, solids, S.p, yaw)
    at && Math.hypot(at[0] - x, at[1] - z) < 60 ? tp(at[0], at[1], yaw, true) : tp(x, z, yaw, true)
  }
  const toggleDrone = () => {
    if (S.mode === 'fly') return land_()
    if (S.down || S.climb || S.parkour || hall.busy) return
    const high = S.mode === 'drive' ? (crowd.cars.me?.kt?.bus ? 3.4 : 2) : trains.driver ? 5 : S.mount ? 2.5 : 0 // clear of the vehicle
    if (S.mount || trains.driver || S.mode === 'drive') {
      transport.travel()
      S.mode = 'walk'
      S.v = 0
      tp(S.p.x, S.p.z, S.yaw, true)
    }
    if (S.mode !== 'walk') return
    freerun.reset()
    parkourFX.reset()
    S.p.y += high
    drone.launch(S)
    toast(
      'Camera drone',
      input.pad
        ? `Left stick to fly, right to aim. ${button(input.pad, 'R2')} / ${button(input.pad, 'L2')} for height, D-pad up / down to zoom. ${key('F')} to get out here.`
        : input.touch
          ? 'Drag left to fly and right to aim. Choose Walk in the menu to land.'
          : 'WASD to fly, Space / C for height. Mouse to aim, wheel to zoom. Z looks down, X locks course. V for FPV, F to get out here, B for a vehicle.',
      5700
    )
  }
  const radio = (S.radio = initRadio(S, input, sound))
  // The trip uses Escape for skates and departure. Keep F1 available,
  // and avoid opening Graphics when the trip releases the mouse.
  const canConfigure = (code) =>
    settings &&
    (S.mode !== 'skate' || code === 'F1') &&
    !S.moments?.active &&
    !helpOn() &&
    !mapOn() &&
    !transport.open &&
    !radio.open &&
    !hall.busy &&
    !foto.on &&
    !$('#halt,dialog[open]')
  const K = {},
    press = (c) => {
      if (settings?.open) return
      if (c === 'KeyI' && !Q.has('edit')) return switchLanguage()
      if (speech.select(c)) return
      if ((c === 'KeyL' || c === 'F1' || c === 'Escape') && canConfigure(c)) return settings.toggle()
      if (helpOn() && c !== 'KeyH') {
        // the page of keys can be moved; every other key closes it and does what the page says
        if (PAGE[c]) return $('#help').scrollBy(0, PAGE[c])
        if (QUIET.test(c)) return
        toggleHelp(false)
        if (c === 'Escape') return
      }
      if (S.moments.key(c)) return
      if (S.mode === 'skate' && !mapOn() && !['KeyM', 'KeyH', 'KeyT', 'KeyG', 'KeyR'].includes(c)) return S.skate.key(c)
      if (hall.in && hall.key(c)) return // inside the market hall
      if (transport.open) return transport.key(c)
      if (!mapOn() && c === 'KeyY') return share()
      if (!mapOn() && foto.press(c)) return
      if (S.concertSeat && !mapOn() && (c === 'KeyB' || c === 'KeyF')) show.seating.stand()
      if (c === 'KeyB' && !hall.in && !$('#map').classList.contains('on')) return transport.toggle()
      if (c === 'KeyM' || (c === 'Escape' && mapOn())) {
        map.toggle()
        if (mapOn()) {
          document.exitPointerLock?.()
          letGo()
        }
        return
      }
      if (mapOn()) return // the other keys rest while one reads the map
      if (radio.press(c)) return
      // Latch short taps through the next physics update, even on a slow frame.
      if (S.mode === 'walk' && !hall.in) {
        if (c === 'Space') K.jumpTap = true
        if (c === 'ControlLeft' || c === 'ControlRight') K.lowerTap = true
      }
      if (S.mode === 'fly') {
        if (c === 'KeyV') {
          drone.toggleAcro(S)
          if (!drone.acro) return toast('Camera drone', 'Braking to a hover with the gimbal stabilised.', 2200)
          return toast(
            'FPV · Manual',
            input.pad || input.touch
              ? 'Left stick for throttle and yaw, right for pitch and roll. ' +
                  (input.pad ? 'Use X or □ to recover.' : 'Open Camera in the menu to recover.')
              : 'W / S pitch, A / D roll, Q / E yaw. Space thrust, C cut. Wheel tilts the lens. V to recover.',
            5200
          )
        }
        if (c === 'NumpadAdd' || c === 'NumpadSubtract') return drone.adjustLens(c === 'NumpadAdd' ? 1 : -1)
        if (!drone.acro) {
          if (c === 'KeyZ') return drone.aimDown(S)
          if (c === 'KeyX')
            return drone.lockCourse()
              ? toast('Course locked', 'Pan the camera freely. Forward keeps the same heading.', 2400)
              : toast('Following camera', 'Forward follows the camera heading.', 1800)
        }
        if (c === 'KeyE') return // yaw is continuous, never interact from the air
      }
      if (c === 'KeyV') {
        if (S.mode === 'tram') ride.cycle()
        else if (S.mode === 'boat') vessel().cycle()
        else if (S.mode === 'park') park.cycle()
        else if (S.mode !== 'fly' && S.mode !== 'lift') {
          S.cam = (S.cam + 1) % 2
          if (S.mount || trains.driver) {
            S.yaw = S.mount?.a ?? S.roof?.a ?? trains.a
            S.pitch = S.cam ? (S.mount?.land ? -0.17 : -0.26) : S.mount?.fit ? saddlePitch(S.mount) : -0.075
            S.idle = 5
            S.td = null
          }
        }
      }
      if (c === 'KeyH') toggleHelp()
      if (c === 'KeyF' && !hall.in) return toggleDrone()
      if (c === 'KeyN') {
        if (!S.snow && (S.mode === 'helm' || S.mount?.kind === 'scooter')) {
          transport.riding.leave()
          if (S.mount) return
        }
        nextSeason(S)
        toast(
          S.snow ? 'Winter' : S.frost ? FROST.name : 'Summer',
          S.frost
            ? FROST.text
            : S.snow
              ? 'The lakes are frozen and safe to walk on. The rapids never freeze.'
              : 'Long evenings and green ridges.'
        )
      }
      if (c === 'KeyR') {
        S.weather = (S.weather + 1) % 3
        toast(['Clear sky', 'Overcast', S.snow ? 'Snowfall' : 'Rain'][S.weather], '', 2200)
      }
      if (c === 'KeyT' || c === 'KeyG') S.hour = (S.hour + (c === 'KeyT' ? 1 : 23)) % 24
      if (c === 'KeyX') toast(sound.mute() ? 'Sound off' : 'Sound on', '', 1600)
      if (c === 'KeyO') assist.toggle()
      if (c === 'KeyC' && S.mode !== 'fly') dash.toggle()
      if (c === 'KeyJ') job.start()
      if (c === 'KeyK') tour.toggle()
      if (c === 'KeyE') use()
    }
  addEventListener('keydown', (e) => {
    // Leave Tab, arrows, Space and Enter to the native settings dialog.
    const menuKey = e.code === 'F1' || e.code === 'Escape'
    if (e.code === 'F1') e.preventDefault()
    if (settings?.open) {
      if (menuKey) {
        e.preventDefault()
        if (!e.repeat) settings.toggle()
      }
      return
    }
    if (menuKey && canConfigure(e.code) && (S.play || e.code === 'F1' || document.activeElement === document.body)) {
      // Otherwise the same Escape can dismiss a dialog it just opened.
      e.preventDefault()
      if (!e.repeat) settings.toggle()
      return
    }
    // a Mac does not tell when a key is let go while Cmd is down: everything is let go when Cmd comes
    if (e.metaKey) return letGo()
    // Ctrl lowers from a ledge and flies down, so the keys that move must work beside it
    if (e.ctrlKey && !e.code.startsWith('Control') && !(S.play && MOVES.test(e.code))) return
    if (radio.open && (e.code === 'Enter' || e.code === 'NumpadEnter')) e.preventDefault()
    // The volume keys are in different positions on Finnish and US keyboards.
    const volume = e.key === '+' || e.key === '=' ? 'NumpadAdd' : e.key === '-' ? 'NumpadSubtract' : null
    if ((!e.repeat || volume) && S.play) press(volume || e.code)
    if (S.play) K[e.code] = !settings?.open && !mapOn() && !helpOn() && !transport.open
    else if (e.code === 'Escape') toggleHelp(false)
    else if (
      e.code === 'Enter' &&
      !e.repeat &&
      document.activeElement === document.body &&
      !helpOn() &&
      !$('dialog[open]') &&
      $('#go').style.display === 'flex'
    )
      return $('#trip').requestSubmit()
    // Tab would leave the picture for the bars of the browser, and then no key works
    if (S.play && (MOVES.test(e.code) || ['Tab', 'Slash', 'Quote'].includes(e.code))) e.preventDefault()
  })
  const MOVES = /^(Key[WASD]|Space|Arrow.*)$/
  addEventListener('keyup', (e) => {
    K[e.code] = false
    if (/^(Meta|OS)/.test(e.code)) letGo() // a Mac does not tell of keys that are let go while Cmd is down
  })
  addEventListener('blur', () => {
    letGo()
    drag = false
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return
    letGo()
    drag = false
  })
  // Ctrl + W closes the window and cannot be caught: ask first when Ctrl is held for climbing or flying down
  addEventListener('beforeunload', (e) => {
    if (S.play && (K.ControlLeft || K.ControlRight) && (S.mode === 'walk' || S.mode === 'fly')) e.preventDefault()
  })
  // the pointer is gone (Esc, another window) or the browser did not give it: say how to look around
  const free = $('#free')
  let lost = 0,
    drag = false
  // Some browsers consume Escape to release the mouse without dispatching a key event.
  let locked = false
  document.addEventListener('pointerlockchange', () => {
    const wasLocked = locked
    locked = !!document.pointerLockElement
    lost = locked ? 0 : 1
    if (wasLocked && !locked && S.moments?.active) return S.moments.pause()
    if (wasLocked && !locked && S.play && document.hasFocus() && !document.hidden && canConfigure()) settings.toggle()
  })
  document.addEventListener('pointerlockerror', () => (lost = 2))
  const pointer = () => {
    const on =
      lost && !S.moments.asking && !input.touch && !input.pad && !mapOn() && !helpOn() && !transport.open && !foto.on
    free.classList.toggle('on', !!on)
    if (on)
      free.textContent =
        lost > 1 ? 'Hold the mouse button and move the mouse to look around' : 'Click to look around with the mouse'
  }
  const look = (x, y) => {
    if (S.mode === 'skate' || S.moments?.look(x, y)) return
    if (S.mode === 'fly' && !foto.on) {
      if (!resting() && !transport.open) drone.look(S, x, y)
      return
    }
    S.yaw -= x * 0.0021
    S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - y * 0.0021))
    S.idle = 0
  }
  addEventListener('mousemove', (e) => {
    if (settings?.open) return
    if (drag && !e.buttons) drag = false // let go outside the window
    if (document.pointerLockElement || drag) look(e.movementX, e.movementY)
  })
  $('#c').addEventListener('mousedown', () => {
    drag = true
    toggleHelp(false)
    lock()
  })
  $('#c').addEventListener('contextmenu', (e) => S.play && e.preventDefault())
  addEventListener('mouseup', () => (drag = false))
  addEventListener(
    'wheel',
    (e) => {
      if (settings?.open) return
      if (S.play && e.ctrlKey) e.preventDefault() // two fingers on a trackpad would enlarge the page
      if (
        !radio.wheel(e) &&
        S.play &&
        S.mode === 'fly' &&
        !resting() &&
        !foto.on &&
        !transport.open &&
        !$('dialog[open]')
      )
        drone.adjustLens(-notch(e))
    },
    { passive: false }
  )
  initTouch({ K, S, press, look })
  const startFullscreen = initFullscreen()
  const pad = initPad({ K, S, M, press, toast, sound, look })
  // ---------------------------------------------------------------- interaction
  const LIFT = [
    ['Näsinneula', 119.6, 13.4],
    ['Pyynikin näkötorni', 25, 2.25, -1626.3, 236.39],
    ['Hotelli Torni', 91.5, 13]
  ].map(([n, h, r, x, z]) => {
    const s = M.sights.find((q) => q[0] === n)
    return { n, h, r, x: x ?? s[1], z: z ?? s[2] }
  })
  const nearest = () => {
    const o = hall.offer()
    if (o || hall.in) return o
    if (S.moments.active || speech.active) return null
    if (transport.open || S.down || S.climb || S.parkour) return null
    if (S.mount || trains.driver || S.mode === 'drive') return transport.offer()
    if (S.mode === 'tram') return ride.offer()
    if (S.mode === 'boat') return vessel().offer()
    if (S.mode === 'park') return park.offer()
    if (S.mode === 'lift') return { t: 'down', s: 'take the lift down' }
    if (S.mode !== 'walk') return null
    const moment = S.moments.offer()
    if (moment) return moment
    const ice = S.skate.offer()
    if (ice) return ice
    const snack = stall.offer()
    if (snack?.t === 'buy') return snack
    const bench = show.seating.offer()
    if (bench) return bench
    const vehicle = transport.offer()
    if (vehicle?.fleet || vehicle?.kind === 'sail') return vehicle
    const tr = ride.offer() || boat.offer() || ferry.offer() || park.offer() || vehicle
    if (tr) return tr
    for (const l of LIFT)
      if (Math.hypot(l.x - S.p.x, l.z - S.p.z) < l.r + 16) return { t: 'lift', l, s: `go up ${l.n}` }
    return snack || greetingOffer(crowd.folk, S)
  }
  const exitTo = (x, y, z, a, hw, side) => {
    let q = null
    if (S.snow && W.ground(x, z, y) < y - 0.3 && solid(x, z, y) > y - 0.4)
      for (const k of [-1.5, 1.5]) {
        const X = x + Math.cos(a) * k,
          Z = z - Math.sin(a) * k,
          g = solid(X, Z, y)
        if (!q && Math.abs(g - y) < 0.5 && solids.free(X, Z, g)) q = [X, g, Z]
      } // on the ice of a lake
    q ||= solids.leave(x, z, y, a, hw, side) || [x, W.ground(x, z), z]
    S.p.set(...q)
    S.vy = 0
    S.on = true
    S.wet = 0
    S.climb = null
  }
  const use = () => {
    const n = nearest()
    if (!n) {
      if (driving(S) && !hall.in && Math.abs(transport.speed) > 0.85)
        toast('Stop first', `You can get out when the vehicle stands still. ${key('Space')} brakes.`, 2600)
      return
    }
    if (n.t === 'moment') return S.moments.use(n)
    if (n.t === 'skate') return S.skate.use(n)
    if (n.t === 'concertSeat') {
      if (S.concertSeat) return show.seating.stand()
      freerun.reset()
      parkourFX.reset()
      return show.seating.sit(n.place)
    }
    if (n.t === 'hall') return hall.use(n)
    if (n.t === 'buy' || n.t === 'bite') return stall.use()
    if (n.t === 'greet') return speech.open(n)
    if (n.t === 'transport') return transport.use(n)
    if (n.t === 'ride') ride.use(n)
    if (n.t === 'boat') boat.use(n)
    if (n.t === 'ferry') ferry.use(n)
    if (n.t === 'park') park.use(n)
    if (n.t === 'lift') {
      S.mode = 'lift'
      S.lift = n.l
      S.la = -Math.PI / 2
      S.lb = W.height(n.l.x, n.l.z)
      S.yaw = -0.6
      S.pitch = -0.2
    }
    if (n.t === 'down') {
      S.mode = 'walk'
      tp(S.lift.x, S.lift.z + S.lift.r + 6)
    }
  }
  const money = wallet((value) => {
    $('#wallet').textContent = value
  }, toast)
  window.addEventListener('game-language', money.refresh)
  S.skate = iceSkating({ S, scene, W, camera, input, K, sound, toast, lock, letGo, money, night: U.uNight })
  // the small games at their places (src/moments)
  S.moments = moments({
    S,
    W,
    K,
    M,
    input,
    scene,
    camera,
    renderer,
    sound,
    toast,
    money,
    lock,
    letGo,
    tp,
    solids,
    traffic,
    people,
    trees,
    outer,
    busy: () =>
      !!job.st ||
      !!S.mount ||
      !!S.concertSeat ||
      !!tour?.on ||
      mapOn() ||
      helpOn() ||
      !!transport.open ||
      !!foto?.on ||
      hall.busy,
    get crowd() {
      return crowd
    },
    get transport() {
      return transport
    },
    get hall() {
      return hall
    },
    get dv() {
      return dv
    },
    get solid() {
      return solid
    },
    get exitTo() {
      return exitTo
    },
    get props3d() {
      return props3d
    }
  })
  // delivery job
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 160, 24, 1, true).translate(0, 80, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'varying float h; void main(){h=position.y/160.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float h; void main(){gl_FragColor=vec4(vec3(1.,.25,.16)*pow(1.-h,2.2)*.8,1.);}'
    })
  )
  beam.visible = false
  scene.add(beam)
  const job = {
    st: 0,
    n: 0,
    start() {
      if (this.st) {
        this.st = 0
        beam.visible = false
        $('#job').textContent = ''
        toast('Job cancelled', `Press ${key('J')} to start again.`)
        return
      }
      this.n = 0
      const l = M.sights.find((s) => s[0] === 'Laukontori')
      this.set(l[1], l[2] - 14, 1)
      toast('Mustamakkara run', 'Pick up hot black sausage at Laukontori, then deliver it before it goes cold.', 7000)
      S.told = performance.now() + 7000
    },
    set(x, z, st) {
      ;[x, z] = spot(x, z)
      this.x = x
      this.z = z
      this.st = st
      beam.visible = true
      beam.position.set(x, W.ground(x, z) - 2, z)
    },
    next() {
      let r
      do {
        r = M.roads[(Math.random() * M.roads.length) | 0]
        this.d = Math.hypot(r.p[0] - S.p.x, r.p[1] - S.p.z)
      } while (!r.n || r.t || this.d < 350 || this.d > 1500)
      this.name = r.n
      this.t = 22 + this.d / 7.2
      this.set(r.p[0], r.p[1], 2)
    },
    update(dt) {
      if (!this.st) return
      const d = Math.hypot(this.x - S.p.x, this.z - S.p.z)
      if (this.st === 2) {
        if (!S.rest && !transport.open) this.t -= dt // nobody can move meanwhile
        if (this.t < 0) {
          const b = Math.max(this.n, +read('tre-best') || 0)
          write('tre-best', b)
          this.st = 0
          beam.visible = false
          $('#job').textContent = ''
          toast('It went cold', `${this.n} delivered. Best run: ${b}.`, 7000)
          return
        }
      }
      $('#job').textContent =
        this.st === 1
          ? `Pick up at Laukontori, ${Math.round(d)} m`
          : `${this.name}, ${Math.round(d)} m, ${Math.ceil(this.t)} s left · +${euros(reward(this.d))}`
      if (d < 9) {
        sound.bell(0.1, [880, 1320])
        if (this.st === 2) {
          this.n++
          toast('Delivered', `+${money.earn(this.d)} · ${this.n} so far. Next address coming up.`, 2600)
        }
        this.next()
      }
    }
  }
  // ---------------------------------------------------------------- map
  let map = null
  const drawMap = () => map?.draw() // outer/map.js
  sights = S.sights = new Sights({
    S,
    W,
    M,
    still: () => crowd.folk?.still,
    ways: () => traffic.trams.map((t) => t.w),
    found,
    toast,
    bell: () => sound.bell(0.05, [660, 990]),
    redraw: () => drawMap()
  })
  const tour = (S.tour = new CityWalk({
    S,
    W,
    M,
    scene,
    toast,
    bell: () => sound.bell(0.08, [523, 784]),
    line: (t) => ($('#job').textContent = t),
    busy: () => !!job.st,
    net: () => people.net,
    found: (n) => {
      found.add(n)
      write('tre-found', JSON.stringify([...found]))
    },
    day: () => 1 - Math.min(1, Math.abs(S.hour - 13) / 9)
  }))
  const boat = (S.boat = new BoatTrip({
    S,
    W,
    K,
    input,
    scene,
    sound,
    toast,
    folk: () => crowd.folk,
    day: () => 1 - Math.min(1, Math.abs(S.hour - 13) / 9),
    quay: (x, z) => [x, W.ground(x, z, 78.6), z]
  }))
  const ferry = (S.ferry = new Ferry({
      S,
      W,
      K,
      input,
      scene,
      sound,
      toast,
      folk: () => crowd.folk,
      day: () => 1 - Math.min(1, Math.abs(S.hour - 13) / 9),
      quay: (x, z) => [x, W.ground(x, z, 78.6), z]
    })),
    vessel = () => (S.vessel === ferry ? ferry : boat) // lakeferry.js
  const park = (S.park = new Park({
    S,
    W,
    K,
    input,
    scene,
    sound,
    toast,
    props3d,
    trees3d,
    river: river3d,
    folk: () => crowd.folk
  }))
  const stage = new Theatre({ W, scene })
  sights.next = () => tour.next
  sights.quiet = (n) => tour.next === n
  const mini = $('#mini').getContext('2d'),
    drawMini = () => {
      const g = mini,
        z = 1.5
      g.save()
      g.clearRect(0, 0, 380, 380)
      g.beginPath()
      g.arc(190, 190, 188, 0, 7)
      g.clip()
      g.fillStyle = '#26444f'
      g.fillRect(0, 0, 380, 380)
      g.translate(190, 190)
      g.rotate(S.yaw)
      g.scale(z, z)
      chart.near(g, S.p.x, S.p.z, MS, 264)
      sights.mini(g, MS)
      tour.mini(g, MS)
      boat.mini(g, MS)
      ferry.mini(g, MS)
      const aim = S.moments.goal || (job.st && [job.x, job.z])
      if (aim) {
        let x = (aim[0] - S.p.x) * MS,
          y = (aim[1] - S.p.z) * MS
        const l = Math.hypot(x, y)
        if (l > 112) {
          x *= 112 / l
          y *= 112 / l
        }
        g.fillStyle = '#ffd23c'
        g.beginPath()
        g.arc(x, y, 6, 0, 7)
        g.fill()
      }
      trams.mini(g, MS)
      g.fillStyle = '#6db6ff'
      g.fillRect((S.car.x - S.p.x) * MS - 3, (S.car.z - S.p.z) * MS - 3, 6, 6)
      g.restore()
      g.fillStyle = '#fff'
      g.beginPath()
      g.moveTo(190, 174)
      g.lineTo(200, 202)
      g.lineTo(190, 196)
      g.lineTo(180, 202)
      g.fill()
    }
  const named = [...(M.names || []), ...M.roads, ...M.walk.filter((r) => r.n && !/alikulku/.test(r.n))]
  const street = () => {
      let b = 34,
        n = ''
      for (const r of named) {
        if (!r.n) continue
        const p = r.p
        if (Math.abs(p[0] - S.p.x) > 420 || Math.abs(p[1] - S.p.z) > 420) continue
        for (let i = 0; i + 3 < p.length; i += 2) {
          const dx = p[i + 2] - p[i],
            dz = p[i + 3] - p[i + 1],
            t = Math.max(0, Math.min(1, ((S.p.x - p[i]) * dx + (S.p.z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))),
            d = Math.hypot(S.p.x - p[i] - dx * t, S.p.z - p[i + 1] - dz * t)
          if (d < b) {
            b = d
            n = r.n
          }
        }
      }
      return outer.names?.street(S.p, b, n) ?? n
    },
    hereIs = () => W.place?.(S)
  // ---------------------------------------------------------------- simulation
  const tmpEuler = new THREE.Euler(),
    cp = new THREE.Vector3(),
    tmp = new THREE.Vector3()
  const footprints = (people.footprints = new Footprints(scene, kerbs.W, COVER.at, QUAL.low ? 96 : 320))
  const wl = (x, z) => W.water(x, z)
  const solid = (x, z, y) => {
    const g = W.ground(x, z, y),
      w = wl(x, z)
    if (S.snow && w > -90 && !river(x, z) && g < w) return w + 0.03
    return g
  }
  const river = W.river // running water never freezes; the picture uses the same flag
  const walk = (dt) => {
    if (S.concertSeat) return show.seating.input(walkInput(S.yaw, K, input))
    if (S.down) {
      freerun.reset()
      crash.falls.tumble(dt)
      return
    }
    if (S.climb) {
      freerun.reset()
      climb(dt)
      return
    }
    const p = S.p,
      ox = p.x,
      oz = p.z,
      w = wl(ox, oz),
      prev = S.parkour
    const u = walkInput(S.yaw, K, input)
    const swim = w > solid(ox, oz, p.y) + 1.3 && p.y < w - 1.1
    if (swim) {
      freerun.reset()
      S.speed += ((u.moving ? 1.3 : 0) - S.speed) * Math.min(1, dt * (u.moving ? 5.5 : 8))
      if (u.moving) {
        S.mx = u.x
        S.mz = u.z
        S.face = Math.atan2(-u.x, -u.z)
      }
      p.x += (S.mx || 0) * S.speed * dt
      p.z += (S.mz || 0) * S.speed * dt
      body(p, dt)
      W.collide(p, 0.38, p.y)
      // a pier that lies low on the water stops a swimmer, and pressing against it climbs up (way); from under one the way out is free
      const pier = (x, z) => {
        const g = W.ground(x, z, w - 0.3)
        return g > w + 0.15 && g > W.height(x, z) + 0.5
      }
      if (W.inside(p.x, p.z, p.y + 0.4) || (pier(p.x, p.z) && !pier(ox, oz))) {
        p.x = ox
        p.z = oz
      }
      outer.hold(p, ox, oz)
      const g = solid(p.x, p.z, p.y)
      p.y = Math.max(g, p.y + (Math.max(g, w - 1.5 + Math.sin(S.time * 2) * 0.05) - p.y) * Math.min(1, dt * 4))
      S.vy = 0
      S.on = false
      if (river(p.x, p.z)) {
        p.z += dt * 1.6
        p.x += dt * 0.4
      }
    } else freerun.step(dt, u)
    const moved = Math.hypot(p.x - ox, p.z - oz)
    if (!S.parkour || swim) way(dt, moved, u.moving, w, swim)
    if (prev || S.parkour || !S.on) return
    // One footfall per half-cycle of the avatar. Shorten the stride at walking speed.
    const pp = S.ph,
      stride = 0.8 + 0.16 * S.speed
    S.ph += (Math.min(S.speed * dt, Math.hypot(p.x - ox, p.z - oz)) * Math.PI) / stride
    if (S.on && Math.floor(S.ph / Math.PI) !== Math.floor(pp / Math.PI) && S.speed > 0.6) {
      if (S.snow && !swim) footprints.step(p, p.x - ox, p.z - oz, Math.floor(S.ph / Math.PI) % 2 ? 1 : -1)
      sound.step(S.snow, { x: p.x, y: p.y, z: p.z, W, speed: S.speed, damp })
    }
  }
  // Nobody stays in the water or in a corner: pressing against a quay climbs out, the river soon puts one ashore, and who is shut in on all sides is let out.
  const climb = (dt) => {
    const c = S.climb,
      p = S.p
    c.t = Math.min(1, c.t + dt / 0.75)
    const k = Math.min(1, c.t * 1.6),
      f = Math.max(0, c.t * 1.7 - 0.7)
    p.set(c.x0 + (c.x - c.x0) * f, c.y0 + (c.y + 0.1 - c.y0) * k, c.z0 + (c.z - c.z0) * f)
    S.speed = 0
    if (c.t === 1) {
      p.y = c.y
      S.climb = null
      S.on = true
      S.vy = 0
      S.wet = 0
    }
  }
  // from inside a house, where nobody can walk, to the street beside it
  const outside = () => {
    const p = S.p,
      q = solids.stand(p.x, p.z, W.ground(p.x, p.z), 0.32, 0.5, 90, 60)
    if (q) p.set(...q)
    S.vy = 0
  }
  const way = (dt, moved, on, w, swim) => {
    const p = S.p,
      wet = !S.snow || river(p.x, p.z) ? w - p.y : 0,
      held = on && moved < S.speed * dt * 0.45
    S.held = held ? (S.held || 0) + dt : 0
    if (wet > 0.35 && S.held > 0.25)
      for (const d of [0.6, 1, 1.5, 2.2]) {
        const x = p.x + S.mx * d,
          z = p.z + S.mz * d,
          g = W.ground(x, z, w + 0.7)
        if (g > w - 0.3 && g < w + 2.6 && solids.free(x, z, g, 0.27)) {
          S.climb = { x0: p.x, y0: p.y, z0: p.z, x, y: g, z, t: 0 }
          S.held = 0
          return
        }
      }
    S.wet = swim || (wet > 0.9 && S.on) ? (S.wet || 0) + dt : S.on ? 0 : S.wet || 0
    let q = null
    if (S.wet > (river(p.x, p.z) ? 5 : 25)) {
      q = S.dry && Math.hypot(S.dry[0] - p.x, S.dry[2] - p.z) < 90 ? S.dry : solids.shore(people.net, p.x, p.z)
      toast('Back on dry land', 'Somebody gave you a hand.', 2600)
    } else if (S.held > 1 && freerun.blocked(p.x, p.y, p.z)) {
      S.held = 0
      outside()
    } else if (S.held > 3) {
      S.held = 0
      let open = false,
        deep = solid(p.x, p.z, p.y)
      for (let i = 0; i < 8; i++) {
        const x = p.x + Math.sin(i * 0.785) * 0.8,
          z = p.z + Math.cos(i * 0.785) * 0.8
        open ||= solids.way(p.x, p.z, x, z, p.y)
        if (solid(x, z, p.y) < p.y + 0.61) deep = 0
      }
      if (deep > p.y + 0.61)
        q = [p.x, deep, p.z] // the ground lies over him on all sides
      else if (!open) q = solids.stand(p.x, p.z, p.y, 0.32, 0.5, 30, 2.5)
    }
    if (q) {
      p.set(...q)
      S.wet = S.vy = 0
      S.on = true
    }
    if (S.on && wet < 0.2 && (S.dryT = (S.dryT || 0) - dt) < 0) {
      S.dryT = 1.5
      if (solids.free(p.x, p.z, p.y, 0.25)) {
        S.dry = S.dry1
        S.dry1 = [p.x, p.y, p.z]
      }
    }
  }
  // what a walker cannot go through: railings, furniture, trunks, cars. Things that hold him from two sides let go after a moment.
  const body = (p, dt) => {
    crash.falls.foot(p, dt)
    const s = solids
    if (S.squeeze > 0) {
      S.squeeze -= dt
      s.hit(p, 0.12, p.y, (1 << POST) | (1 << BOX) | (1 << LIGHT) | (1 << CAR))
    } else s.hit(p, 0.28, p.y)
    const c = S.car,
      t = crowd.cars.me?.kt
    s.box(p, 0.28, p.y, c.x, c.z, c.a, (t?.W || 1.8) / 2 - 0.1, (t?.L || 4.4) / 2 - 0.1, c.y - 0.3, 1.7)
    for (const o of traffic.cars) {
      const x = o.mx ?? o.x,
        z = o.mz ?? o.z
      if (o.e && Math.abs(x - p.x) < 9 && Math.abs(z - p.z) < 9)
        s.box(p, 0.28, p.y, x, z, o.a, (o.kt?.W || 1.8) / 2 - 0.05, (o.kt?.L || 4.4) / 2 - 0.05, o.y - 0.3, 1.8)
    }
    if (ride.body(p)) return
    S.wedge = s.wedged && S.speed > 0.8 ? (S.wedge || 0) + dt : 0
    if (S.wedge > 0.5) {
      S.wedge = 0
      S.squeeze = 0.8
    }
  }
  // under a wheel: a slit in a deck or a ditch of less than 2.4 m across the way is passed over, the car does not fall into it
  const over = (x, z, y, s, q) => {
    const g = solid(x, z, y)
    if (g > y - 0.04) return g
    const m = Math.min(solid(x + s * 1.2, z + q * 1.2, y), solid(x - s * 1.2, z - q * 1.2, y))
    return m > g && m > y - 0.5 ? m : g
  }
  const drive = (dt) => {
    outer.brake(S)
    dv.step(dt)
  } // driving.js
  const cam = (dt) => {
    if (S.mode === 'skate') return // the trail has positioned the camera
    if (S.moments.view(dt)) return
    const p = S.p
    let eye = 1.68,
      roll = 0
    if (S.mount) roll = transport.riding.eye(cp, third)
    else if (trains.driver) trains.eye(S, cp, third)
    else if (S.concertSeat) {
      cp.set(p.x, p.y + 1.22, p.z)
      if (S.cam) chase.update(cp, dt, 2.1, 1.47, 0.55)
    } else if (S.mode === 'walk') {
      const b = S.on ? Math.min(1, S.speed / 5) : 0
      cp.set(p.x, p.y + eye + Math.abs(Math.sin(S.ph)) * 0.045 * b, p.z)
      if (S.cam) chase.update(cp, dt, 3.4, 1.62, 0.45)
      roll = parkourFX.update(cp, mapOn() || transport.open ? 0 : dt)
      if (parkourFX.distance !== undefined) S.close = false // on walls and roofs that camera finds its own place
    } else if (S.mode === 'drive') {
      if (seat.eye(cp)) roll = 0
      else if (!S.cam && crowd.cars.me?.kt?.bus)
        cp.set(-0.62, 1.65, -5.42)
          .applyEuler(tmpEuler.set(S.car.p, S.car.a, S.car.r, 'YXZ'))
          .add(S.p)
      else if (!S.cam)
        cp.set(
          S.car.x - Math.sin(S.car.a) * 0.15 - Math.cos(S.car.a) * 0.36,
          S.car.y + 1.24,
          S.car.z - Math.cos(S.car.a) * 0.15 + Math.sin(S.car.a) * 0.36
        )
      else dv.chase(cp, dt)
    } else if (S.mode === 'fly') {
      cp.copy(p)
      roll = drone.bank
    } else if (S.mode === 'tram') ride.eye(cp, dt, third)
    else if (S.mode === 'boat') vessel().eye(cp, dt, third)
    else if (S.mode === 'park') park.eye(cp, dt)
    else if (S.mode === 'lift') {
      const l = S.lift
      const lx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + (input.pad ? input.x : 0)
      S.la += lx * dt * 0.6
      S.yaw -= lx * dt * 0.6
      cp.set(l.x + Math.cos(S.la) * l.r, S.lb + l.h + 1.7, l.z + Math.sin(S.la) * l.r)
      p.copy(cp)
    }
    camera.position.copy(cp)
    if (S.shake > 0.001) {
      camera.position.y += (Math.random() - 0.5) * S.shake * 0.4
      S.shake *= Math.exp(-dt * 7)
    }
    camera.rotation.set(
      S.mode === 'fly'
        ? drone.angle(S.pitch)
        : S.pitch +
            (S.mount
              ? transport.riding.extraPitch
              : S.mode === 'walk'
                ? S.concertSeat && S.cam
                  ? -0.12
                  : parkourFX.pitch
                : S.mode === 'drive' && S.cam === 1
                  ? dv.flat || 0
                  : 0),
      S.mode === 'fly' ? drone.yaw : S.yaw + (S.mode === 'walk' ? parkourFX.yaw : 0),
      S.mode === 'tram' ? ride.roll : S.mode === 'boat' ? boat.roll : roll
    )
    if (S.mode === 'park') park.aim(camera, dt)
    crowd.cars.cockpit?.view(camera)
    const fv =
      S.mode === 'fly'
        ? drone.fov
        : S.mode === 'drive'
          ? 62 + Math.min(14, Math.abs(S.v) * 0.45)
          : S.concertSeat
            ? S.cam
              ? 51
              : 43
            : S.mode === 'walk' && S.speed > 4
              ? 67
              : S.mount?.land && !S.cam
                ? saddleFov(S.mount, camera.aspect)
                : S.mode === 'park' && !S.cam
                  ? S.park.on?.fov || 62
                  : 62
    if (Math.abs(camera.fov - fv) > (S.mode === 'fly' ? 0.001 : 0.05)) {
      camera.fov = S.mode === 'fly' ? fv : camera.fov + (fv - camera.fov) * Math.min(1, dt * 4)
      camera.updateProjectionMatrix()
    }
  }
  const chase = new ChaseCam({ S, W, solids })
  // vehicles from outside; on foot: chasecam.js
  const third = (d, h, side) => {
    const cx = Math.cos(S.pitch),
      dx = Math.sin(S.yaw) * cx,
      dy = -Math.sin(S.pitch),
      dz = Math.cos(S.yaw) * cx,
      ox = S.p.x + Math.cos(S.yaw) * side,
      oz = S.p.z - Math.sin(S.yaw) * side,
      oy = S.p.y + h,
      hall = !!W.house(S.p.x, S.p.z, oy)
    let k = 0.5
    for (; k < d; k += 0.25) {
      const x = ox + dx * k,
        y = oy + dy * k,
        z = oz + dz * k,
        g = W.ground(x, z, S.p.y + 1)
      if (g > y - 0.25 || under(W, x, z, y, g) || W.inside(x, z, y - 0.3) || !!W.house(x, z, y - 0.3) !== hall) break
    }
    k = Math.max(0.5, k - 0.25)
    S.td = Math.min(k, (S.td ?? k) + 0.12)
    cp.set(ox + dx * S.td, oy + dy * S.td + 0.1, oz + dz * S.td)
  }
  const crowd = new Crowd({ renderer, scene, camera, W, traffic, people, land, S, K, av, mine }) // real people and vehicles
  const speech = streetSpeech(S, sound, trains, crowd.folk)
  const stall = kiosk(scene, camera, W, solids, S, crowd.folk, speech, money, sound)
  const show = concert(scene, W, solids, S, crowd.folk, sound, toast)
  const crash = (traffic.crash = new Crash({ W, S, solids, traffic, people, crowd, sound, solid, toast })) // what happens when things meet
  const ride = new Ride({
      W,
      S,
      K,
      input,
      traffic,
      crowd,
      people,
      sound,
      toast,
      scene,
      camera,
      spot: (x, z, y) => solids.park(traffic, x, z, y)
    }),
    trams = new Show(ride, { S, W, M, sound, crowd, solids, renderer, scene, toast, camera })
  trams.redraw = () => drawMap() // trams on their lines, with the player as a passenger
  const dv = new Driving({
    W,
    S,
    K,
    input,
    crash,
    crowd,
    sound,
    over,
    solid,
    wet: () => (S.snow ? 0 : damp),
    frost: () => Math.min(1, U.uSnow.value / 0.24),
    materials: PH
  })
  freerun = new Parkour({ S, W, map: surfaces, handholds: facades.handholds, solids, solid, body, outer })
  parkourFX = new ParkourFX({ S, W, roofs: surfaces, sound, damp: () => damp, input })
  let telemetry
  if (Q.has('physics'))
    import('./telemetry.js').then(({ createTelemetry }) => {
      telemetry = createTelemetry()
    })
  transport = new Transport({
    S,
    W,
    K,
    input,
    dv,
    crowd,
    crash,
    traffic,
    props3d,
    scene,
    solids,
    solid,
    sound,
    toast,
    exitTo,
    ride,
    trains,
    boat,
    wet: () => damp
  })
  const seat = new SeatView({
    S,
    W,
    M,
    MS,
    map: chart,
    scene,
    renderer,
    camera,
    sky,
    crowd,
    trains,
    boat: () => boat,
    ride: () => transport.riding,
    speed: () => transport.speed || 0
  })
  transport.riding.seat = trains.seat = dv.seat = seat // seatview.js: the driver's place of ships, trains, bus and truck
  const hall = new HallGate({
    money,
    W,
    S,
    K,
    input,
    renderer,
    scene,
    camera,
    crowd,
    sound,
    toast,
    sky,
    comp,
    ao,
    bloom,
    grade,
    rig,
    job,
    tp,
    drawMini,
    low: QUAL.low
  }) // the market hall from inside
  const foto = new PhotoMode({
    share,
    S,
    W,
    K,
    renderer,
    comp,
    ao,
    camera,
    grade,
    refl,
    buf,
    sound,
    toast,
    size,
    frame: (dt) => frame(dt),
    street: () => street(),
    sky: () => {
      cloud = WE[S.weather][1]
      wet = damp = WE[S.weather][2]
      U.uSnow.value = rime(S, sky.alt ?? 10)
      skyF = performance.now() + 5000
    },
    hall
  })
  S.photo = foto // photomode.js
  const assist = (S.assist = new Assist({ S, K, input, traffic, crowd, toast, sights: M.sights, tour: () => tour })) // assist.js: follows the street by itself
  const dash = new DashCam({ S, crowd, camera, wheels: WHEEL, where: () => street() }) // dashcam.js: the picture of a small camera behind the windscreen
  map = S.map = new BigMap({
    S,
    W,
    M,
    chart,
    input,
    sights,
    trams,
    tour,
    found,
    tp,
    toast,
    quit: () => hall.quit(),
    closed: lock,
    goal: () => S.moments.goal || (job.st && [job.x, job.z, job.st === 1 ? 'Pick up' : 'Deliver']),
    park: parkMine
  })
  signposts(scene, W)
  let skyF = 0,
    veil = true // skyF: until then a new sky does not fade in but is there at once; veil: the start page still covers the picture
  let last = performance.now(),
    acc = 0,
    slow = 0,
    ft = 16,
    hudT = 0,
    freeT = 0,
    orbit = 0
  // off the streets of the centre: the sight one stands at
  const atSight = (fallback = 'City centre') => {
    const target = map.arrival
    if (target && S.mode === 'fly' && S.p.distanceToSquared(target.p) < 100) return target.name
    let n = fallback,
      d = 90
    for (const q of M.sights) {
      const e = Math.hypot(q[1] - S.p.x, q[2] - S.p.z)
      if (e < d) {
        d = e
        n = q[0]
      }
    }
    return n
  }
  const doy = () => (S.snow ? 45 : S.frost ? FROST.doy : 196)
  if (Q.has('frost') && !S.snow) S.frost = 1
  let birds = null
  const wreck = new Wreck({ renderer, scene, camera, W, S, K, crowd, traffic, solids, props3d, sound, sky }) // dents, debris and noise of a crash
  crash.on((e) => {
    if (crowd.cars.me) {
      crash.wreck = wreck
      wreck.hit(e)
    }
  }) // not before the cars are there, or without them
  let community = null // details that people have added to the map (src/community)
  const frame = (dt) => {
    EYE.read()
    if (S.mode !== 'walk') {
      K.jumpTap = K.lowerTap = false
      if (S.parkour || freerun.holding) freerun.reset()
      if (parkourFX.move || parkourFX.caption?.classList.contains('on')) parkourFX.reset()
    }
    pad.update(dt)
    S.rest = resting()
    if ((freeT -= dt) < 0) {
      freeT = 0.2
      pointer()
    }
    radio.update()
    show.update(dt, hall.in)
    S.moments.update(dt)
    speech.update(
      S.moments.active ||
        S.mode === 'skate' ||
        show.near ||
        foto.on ||
        mapOn() ||
        transport.open ||
        helpOn() ||
        !!hall.in
    )
    if (hall.frame(dt)) return
    if (foto.on)
      dt = foto.tick(dt) // the world stands still
    else if (S.slow) dt *= S.slow // a moment that wants to be seen: moments/bus
    beam.visible = !!job.st && !foto.on
    S.time += dt
    U.uTime.value = S.time
    if (S.play) S.hour = cityHour(S.hour, dt)
    {
      const sn = rime(S, sky.alt ?? 10) // how much snow lies there
      U.uSnow.value += (sn - U.uSnow.value) * Math.min(1, dt * 1.5)
      if (Math.abs(sn - U.uSnow.value) < 0.01) U.uSnow.value = sn
    }
    const we = WE[S.weather]
    cloud += (we[1] - cloud) * Math.min(1, dt * 0.6)
    wet += (we[2] - wet) * Math.min(1, dt * 0.4)
    damp = Math.max(wet, damp - dt * (0.008 + 0.022 * (1 - cloud)))
    U.uWet.value = damp * (1 - Math.max(0, U.uSnow.value - 0.25) / 0.75) // rain dries and snow falls at the same pace
    U.uRain.value = S.snow ? 0 : wet
    footprints.update(dt, S.snow && U.uSnow.value > 0.45, wet, sky.dir)
    U.uWind.value = 0.6 + cloud * 0.9
    if (S.play && !foto.on && !transport.open && !S.rest && !S.moments.hold) {
      if (S.mount) transport.riding.step(dt)
      else if (trains.driver) trains.drive(dt, S, K, input)
      else if (S.mode === 'walk') walk(dt)
      else if (S.mode === 'drive') drive(dt)
      else if (S.mode === 'tram') ride.walk(dt)
      else if (S.mode === 'boat') vessel().walk(dt)
      else if (S.mode === 'fly') drone.step(S, sticks(K, input), dt)
      job.update(dt)
      boat.update(dt)
      ferry.update(dt)
      park.update(dt, camera.position)
      tour.update(dt)
      stage.update(dt, S)
    }
    foto.on ||
      traffic.update(
        dt,
        S.mode === 'drive' ? S.car : S.mode === 'tram' ? ride.above() : S.p,
        S.mode === 'drive',
        S.time
      )
    foto.on || people.update(dt, S.p)
    sigUpd(traffic.phase)
    S.skate.update(dt)
    if (foto.on) foto.cam()
    else if (S.play || veil || framed) cam(dt)
    else {
      orbit += dt * 0.025 * Math.min(1, Math.max(0, performance.now() - intro.ended - 1500) / 3000) // still while the model of the loading screen fades (intro)
      const a = -0.75 + Math.sin(orbit) * 0.5
      camera.position.set(40 + Math.sin(a) * 330, 178, 60 + Math.cos(a) * 420)
      camera.lookAt(-20, 96, -190)
      S.yaw0 = 1
    }
    if (!foto.on) dash.view(dt)
    crash.view(camera, dt)
    seat.update(dt)
    foto.on ? swoop.stop() : swoop.update(dt)
    outer.flight.update(dt)
    const cpos = camera.position,
      high = Math.max(0, cpos.y - W.height(cpos.x, cpos.z))
    sky.goal = we[1]
    sky.update(doy(), S.hour, cloud, !!sky.ph?.busy && (foto.on || performance.now() < skyF), dt)
    renderer.toneMappingExposure = sky.exposure * (S.snow && !sky.ph ? 0.86 : 1)
    sky.mesh.position.copy(cpos)
    if (!sky.ph) scene.fog.density = 0.000075 + cloud * cloud * 0.00016 + wet * 0.00045
    // In a locked shot the shadow map and detail levels cover a fixed part
    // of the city. Projection, frustum culling and reflections follow the eye.
    const forward = tmp.set(0, 0, -1).applyEuler(camera.rotation),
      // Warm street detail around the landing site while the camera is overhead.
      detail = outer.flight.landing ? S.p : DISTANCE.track(cpos, S.mode === 'fly', forward),
      altitude = detail === cpos ? high : Math.max(0, detail.y - W.height(detail.x, detail.z)),
      fw = DISTANCE.direction ?? forward,
      ff = Math.min(300, 45 + altitude * 1.6)
    sky.follow({ x: detail.x + fw.x * ff, y: W.height(detail.x, detail.z), z: detail.z + fw.z * ff }, altitude)
    GQ.step()
    outer.update(S.play || veil || framed ? S.p : cpos, dt)
    COVER.update(W, cpos)
    drainage.update(W, cpos, S.time, U.uWet.value)
    community?.update(S.p, dt)
    U.uDetail.value.copy(detail)
    W.maps.update(detail)
    kerbs.update(detail, altitude)
    marks.update(detail, altitude, traffic.parked)
    land.update(detail)
    facades.update(S.play || veil || framed || DISTANCE.focus ? detail : S.p, dt, land)
    /* the flight over the start page keeps the large fronts of the start point */ trees3d.update(camera, S.snow)
    flora.update(detail, camera, trees3d.idle)
    props3d.update(camera, traffic.phase, S.snow, S.hour)
    if (S.mount) transport.riding.model?.draw(camera, S.mount, S.time)
    if (props3d.state === 'ready') (birds ||= new Birds(scene, W)).update(dt, camera, S, null, traffic.cars)
    stall.update()
    river3d.update(detail)
    far3d.update()
    trains.update(dt)
    roofs.update()
    trees.update(altitude > DISTANCE.paintHeight ? { x: 1e5, y: 0, z: 1e5 } : detail)
    for (const o of props) {
      const b = o.boundingSphere
      const d = (Math.hypot(b.center.x - detail.x, b.center.z - detail.z) - b.radius) / DISTANCE.props,
        l = o.userData.lod
      o.visible = d < o.userData.d
      if (l) ((o.geometry = l[d > 45 ? 1 : 0]), (o.castShadow = d < 130))
    }
    av.visible = S.mode === 'walk' && S.cam === 1 && !S.close && S.play && crowd.folk.state === 'none'
    /* only when the real people cannot be had */ if (av.visible) {
      const m = new THREE.Matrix4().compose(S.p, q0.setFromAxisAngle(up, S.face ?? S.yaw), one)
      av.setMatrixAt(0, m)
      av.instanceMatrix.needsUpdate = true
      aw.setXY(0, S.ph, Math.min(1.35, S.speed / 2.2))
      aw.needsUpdate = true
    }
    mine.position.set(S.car.x, S.car.y + 0.02, S.car.z)
    mine.rotation.set(S.car.p, S.car.a, S.car.r, 'YXZ')
    mine.visible = !(S.mode === 'drive' && S.cam === 0)
    // Share the existing spotlight, so changing vehicles never recompiles
    // the lighting shaders. Aim along the steering assembly, not the camera.
    const cycle = S.mount?.fit && !S.mount.fit.deck && S.mount
    if (cycle) {
      rig.position.set(cycle.x, cycle.y, cycle.z)
      rig.rotation.set(cycle.pitch, cycle.a + barAngle(cycle), cycle.roll, 'YXZ')
      head.position.set(0, 0.8, cycle.fit.peg ? -0.69 : -0.55)
      head.intensity = U.uNight.value * (cycle.fit.peg ? 118 : 40)
    } else {
      rig.position.copy(mine.position)
      rig.rotation.copy(mine.rotation)
      head.position.z = -(crowd.cars.me?.kt?.L || 4.4) / 2 + 0.1
      head.intensity = S.mode === 'drive' ? U.uNight.value * 260 : 0
    }
    solids.season(!!S.snow)
    crowd.update(dt)
    foto.on || wreck.update(dt)
    for (const [o, k] of [
      [rain, S.snow ? 0 : 1],
      [flakes, S.snow && !S.skate.indoors ? 1 : 0]
    ]) {
      const u = o.material.uniforms
      u.uC.value.copy(cpos)
      u.uA.value = wet * k
      u.uPx.value = renderer.hpx * 0.5 * camera.projectionMatrix.elements[5]
      if (sky.ph) {
        const E = sky.ph.Eh,
          f = S.snow ? 0.42 : 0.36
        u.uL.value.setRGB(E[0] * f, E[1] * f, E[2] * f)
      } else u.uL.value.setScalar(0.25 + sky.exposure * 0.6 * (1 - sky.night * 0.75))
      o.visible = u.uA.value > 0.02
    }
    splash.update(cpos, S.yaw, S.snow ? 0 : wet, rain.material.uniforms.uL.value)
    if (ao) bloom.enabled = sky.night > 0.02 || (lite < 1 && sky.dir.y < 0.34)
    /* under a high sun the glow changes no pixel anybody could see and costs 1 ms */ bloom.strength =
      0.16 + sky.night * 0.26
    if (sky.ph) {
      bloom.threshold = (2.4 + 2.6 * (1 - sky.night)) / sky.exposure
      bloom.strength = 0.1 + sky.night * 0.2
      grade.uniforms.k.value =
        0.38 - 0.21 * sky.night - 0.14 * Math.min(1, Math.max(0, (cloud - 0.5) * 3)) * (1 - sky.night) * (1 - S.snow)
    }
    grade.uniforms.t.value = S.time % 10
    if (contactShadows) sky.sun.shadow.radius = lite < 2 && sky.sun.intensity > 0.4 ? sunRadius(sky.sun.shadow) : 1
    ao?.air.prepare(high, lite, wet, U.uSnow.value, crowd.cars.me?.kt?.W || 1.8)
    const flying = S.mode === 'fly'
    const instruments = flying && (!input.touch || !!input.pad || !!drone.acro)
    if (fpv.hidden === instruments) fpv.hidden = !instruments
    if (!fpv.hidden && hudT <= dt) {
      const [kmh, agl, heading] = drone.readout()
      $('#fpv-kind').textContent = drone.acro ? 'FPV' : drone.course !== null ? 'CAM · LOCK' : 'CAM'
      $('#fpv-lens').textContent = drone.acro
        ? Math.round(drone.acro.tilt) + '°  ' + drone.acro.rpmPercent + '% RPM'
        : Math.round((drone.gimbal * 180) / Math.PI) + '°  ' + drone.zoom.toFixed(1) + '×'
      $('#fpv-speed').textContent = kmh
      $('#fpv-height').textContent = agl
      $('#fpv-dir').textContent = heading
    }
    hudT -= dt
    if (hudT < 0 && S.play) {
      hudT = 0.2
      const at = hereIs()
      const name =
          (input.touch && flying && atSight('')) ||
          street() ||
          (wl(S.p.x, S.p.z) > S.p.y - 1 ? at?.lake || (S.p.z < 0 ? 'Näsijärvi' : 'Pyhäjärvi') : at?.area || atSight()),
        up = S.mode === 'fly' ? `${Math.round(S.p.y)} m above sea level, ` : '',
        area = at?.area && at.area !== name ? at.area + ', ' : ''
      $('#street').textContent = name
      const sub = `${area}${up}${found.size} of ${M.sights.length} sights found`
      $('#sub').textContent = sub[0].toUpperCase() + sub.slice(1)
      const h = Math.floor(S.hour),
        m = Math.floor((S.hour % 1) * 60)
      $('#clock b').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
      $('#clock span').textContent = `${dayText(S)}, ${['clear', 'overcast', S.snow ? 'snow' : 'rain'][S.weather]}`
      const n = nearest(),
        e = $('#prompt')
      e.classList.toggle('on', !!n)
      if (n)
        e.innerHTML =
          input.touch && !input.pad ? n.s[0].toUpperCase() + n.s.slice(1) : `<kbd>${input.pad || 'E'}</kbd>${n.s}`
      transport.hud()
      drawMini()
      sights.look(0.2)
    }
    const wd = Math.max(
      0,
      1 -
        Math.min(
          ...[
            [-265, -590],
            [-150, -430],
            [-15, -205],
            [105, 262]
          ].map(([x, z]) => Math.hypot(x - cpos.x, z - cpos.z))
        ) /
          170
    )
    foto.on ||
      sound.update({
        birds,
        damp,
        drone: flying ? drone : null,
        high: Math.min(1, high / 120),
        wind: cloud,
        water: wd * wd,
        rain: S.snow ? 0 : wet,
        drive: S.mode === 'drive',
        v: S.v,
        thr: S.thr || 0,
        S,
        dt,
        pos: cpos,
        yaw: camera.rotation.y,
        pitch: camera.rotation.x,
        hour: S.hour,
        snow: S.snow,
        mode: S.mode,
        W,
        traffic
      })
    if (U.uOk.value.x) {
      oa.update(detail, dt, altitude > 200 ? 900 : 620)
      ob && altitude < DISTANCE.plates && ob.update(detail, dt, 72)
    }
    telemetry?.(S, dv, dt)
    renderer.info.reset()
    if (outer.flight.drawCity) {
      renderer.shadowMap.needsUpdate = true
      S.moments.draw()
      refl?.begin()
      comp.render(dt)
      refl?.end(renderer, ao.beautyRenderTarget.texture, ao.beautyRenderTarget.depthTexture)
      if (sky.ph)
        EYE.look(renderer, refl ? refl.rt.texture : bloom.rt?.texture, refl ? null : bloom.rt?.depthTexture, dt) // eye.js
    }
    outer.flight.render(renderer, sky, cloud)
  }
  U.uSnow.value = rime(S, sky.alt ?? 10)
  if (await skyOk) grade.uniforms.k.value = 0.38
  sky.update(doy(), S.hour, cloud)
  wet = WE[S.weather][2]
  trees.update(S.p, true)
  // everything that is loaded for the place where the player stands, and the page stays closed until that is there (at most 14 s)
  const begin = () => {
    outer.start({
      S,
      M,
      K,
      wreck,
      Q,
      U,
      traffic,
      people,
      sound,
      land,
      facades,
      trees3d,
      props3d,
      river: river3d,
      far: far3d,
      roofs,
      solids,
      trains,
      crowd,
      kerbs,
      marks,
      flora,
      crash,
      transport,
      dv,
      sky,
      renderer,
      camera,
      toast,
      tp,
      sights,
      job,
      sigUpd
    })
    land.start(S.p)
    facades.start(S.p)
    trees3d.start(S.p, S.snow)
    props3d.start(S.p)
    river3d.start(S.p)
    far3d.start()
    crowd.go = true
    crowd.start()
    solids
      .start({ river: river3d, props3d, trees3d, cars: crowd.cars, traffic, people, at: { x: S.p.x, z: S.p.z } })
      .then(() => {
        roofs.start()
        const c = S.car
        traffic.mine = c
        if (S.mode !== 'drive' && !solids.room(traffic, c.x, c.z, c.y, c.a)) parkMine()
      })
  }
  const near = Promise.all(W.wait)
    .catch(() => {})
    .then(() => {
      begin()
      return curtain({
        facades,
        folk: crowd.folk,
        cars: crowd.cars,
        props3d,
        land,
        prog,
        say: (t) => ($('#msg').textContent = t),
        picture: () => frame(0.016)
      })
    })
  await Promise.all(ready)
  await near
  if (Q.has('x')) await outer.reach(S.p.x, S.p.z, 12000, true)
  veil = false
  prog(1, 1)
  frame(0) // the city stands behind the model before that fades
  introEnd()
  $('#start').classList.remove('load')
  $('#bar').style.display = 'none'
  $('#go').style.display = 'flex'
  open()
  warmPost(renderer, camera, outer.flight.materials())
  if (driveStart) {
    const ice = testDrive === 'ice',
      { x, z, a } = driveStart
    const y = ice ? W.water(x, z) + 0.03 : W.ground(x, z)
    // Keep the usual parking spot if traffic occupies the start of the straight.
    const occupied = !ice && traffic.cars.some((c) => c.e && Math.hypot((c.mx ?? c.x) - x, (c.mz ?? c.z) - z) < 6)
    if (ice || (!occupied && solids.room(traffic, x, z, y, a))) Object.assign(S.car, driveStart, { y, p: 0, r: 0 })
    transport.road({ own: true })
    $('#start h1').textContent = ice ? 'Ice drive on Näsijärvi' : 'City drive from Keskustori'
    $('#play').textContent = 'Start driving'
    $('#msg').textContent = TOUCH
      ? 'Push up to accelerate. Steer and tap Brake to slide.'
      : 'Accelerate with W and steer with A or D. ' +
        (ice ? 'Tap Space mid-turn to slide on the ice.' : 'Brake with S and watch the load shift to the front tyres.')
  }
  const page = (S.startPage = new StartPage({
    S,
    touch: TOUCH,
    mobileFlight: !!launchSite,
    W,
    map,
    transport,
    toast,
    press,
    here: Q.has('x'),
    skateStart,
    drive: !!driveStart
  }))
  page.offer()
  const play = () => {
    S.play = true
    if (momentStart) setTimeout(() => S.moments.open(momentStart), 900)
    if (!framed) swoop.down(undefined, 0, 0, 2.8) // from the view of the start page down to the street
    toggleHelp(false)
    page.begin()
    $('#tips').classList.add('on')
    setTimeout(() => $('#tips').classList.remove('on'), 40e3)
    $('#start').classList.add('off')
    $('#hud').classList.add('on')
    try {
      sound.start()
    } catch (e) {
      console.warn('no sound', e)
      sound.x = null // half of it would throw in every picture
    }
    lock()
  }
  $('#trip').onsubmit = (e) => {
    e.preventDefault()
    if (!S.play) {
      // Fullscreen needs the original Start gesture. Loading a ride or station can take several seconds.
      if (input.touch && !input.pad) startFullscreen()
      play()
    }
  }
  if (import.meta.env.DEV && Q.has('feedback') && Q.has('resumeFeet') && Q.has('x') && S.mode === 'walk') {
    const x = +Q.get('x'),
      z = +Q.get('z'),
      y = +Q.get('resumeFeet')
    if (y > 0 && y < 900) {
      const floor = freerun.under(x, y, z)
      if (Math.abs(floor - y) < 0.6 && !freerun.blocked(x, floor, z)) S.p.set(x, floor, z)
    }
  }
  if (import.meta.env.DEV && Q.has('feedback') && Q.has('resumeCar') && Q.has('x') && S.mode === 'walk') {
    const a = Number(Q.get('resumeCar')),
      { x, y, z } = S.p
    if (Number.isFinite(a) && solids.room(traffic, x, z, y, a)) {
      Object.assign(S.car, { x, y, z, a, p: 0, r: 0 })
      const { yaw, pitch, cam } = S
      transport.road({ own: true })
      Object.assign(S, { yaw, pitch, cam })
    }
  }
  if (Q.has('auto')) {
    S.play = true
    if (momentStart) setTimeout(() => S.moments.open(momentStart), 900)
    $('#start').classList.add('off')
    $('#hud').classList.add('on')
  }
  settings = graphicsMenu({
    snapshot: () => ({
      pixels: buf.x + ' × ' + buf.y,
      fps: S.play && ft > 0 ? Math.round(1000 / ft) : null,
      note: hall.in
        ? 'Reloading returns you to the entrance.'
        : S.play && S.mode === 'fly'
          ? 'Reloading keeps your drone view and the weather.'
          : S.play
            ? 'Reloading keeps your location and ends any ride or job.'
            : 'The game reloads to apply changes on this device.'
    }),
    pause(on) {
      S.settingsOpen = on
      sound.sleep(on)
      radio.update()
      if (on) {
        dispatchEvent(new Event('blur'))
        document.exitPointerLock?.()
      } else {
        letGo()
        last = performance.now()
        if (!$('#halt')) lock()
      }
    },
    apply: (choice) => location.replace(saveGraphics(here(), choice, write))
  })
  $('#gfx').onclick = () => settings.toggle()
  const top = () =>
      Math.min(
        devicePixelRatio,
        Math.max(QUAL.pr, Math.min(QUAL.prMax, Math.sqrt((QUAL.mpix * 1e6) / (innerWidth * innerHeight))))
      ),
    pace =
      Q.has('fixed') || !QUAL.adaptive
        ? null
        : new Pace(renderer.getContext(), {
            pr,
            min: QUAL.prMin,
            max: top,
            fps: QUAL.fps,
            set: (v) => {
              pr = v
              size()
            },
            light:
              ao &&
              ((k) => {
                lite = k
                ao.setQualityMode(k ? 'Performance' : QUAL.aoMode)
                if (smaa) smaa.enabled = k < 2
                if (k > 2 && !slowHint) {
                  slowHint = true
                  toast(
                    'The game is running slowly',
                    TOUCH
                      ? 'Choose a lower graphics preset in Menu → Graphics.'
                      : 'Press F1 or Esc to choose a lower graphics preset.',
                    12000
                  )
                }
              }),
            loading: () =>
              land.state === 'loading' ||
              trees3d.state === 'loading' ||
              props3d.state === 'loading' ||
              facades.state === 'loading' ||
              n0 + 3000 > performance.now()
          }),
    n0 = performance.now()
  let feedback
  if (import.meta.env.DEV && Q.has('feedback') && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    const { initFeedback } = await import('./feedback.js')
    feedback = initFeedback({
      here,
      S,
      camera,
      depth: () => (ao ? ao.beautyRenderTarget : bloom.rt)?.depthTexture,
      renderer,
      lock,
      toast,
      release() {
        drag = false
        letGo()
      }
    })
  }
  const loop = () => {
    requestAnimationFrame(loop)
    if (feedback?.dialog.open) {
      last = performance.now()
      return
    }
    const n = performance.now()
    if (settings.open) {
      last = n
      return
    }
    if (pace && !pace.tick(n)) return
    const dt = Math.min(0.05, (n - last) / 1000)
    ft += (n - last - ft) * 0.05
    last = n
    if (!window.__hold && !renderer.getContext().isContextLost())
      try {
        frame(dt)
        feedback?.afterRender()
      } catch (e) {
        fault('frame', e)
      } finally {
        placed()
      }
    pace?.done(n)
  }
  // what can be left out of a picture when it fails (guard.js)
  for (const [n, o, k] of [
    ['traffic', traffic],
    ['people', people],
    ['job', job],
    ['boat', boat],
    ['ferry', ferry],
    ['park', park],
    ['tour', tour],
    ['theatre', stage],
    ['dashcam', dash, 'view'],
    ['crash', crash, 'view'],
    ['seat', seat],
    ['outer', outer],
    ['ground maps', W.maps],
    ['kerbs', kerbs],
    ['marks', marks],
    ['landmarks', land],
    ['fronts', facades],
    ['trees', trees3d],
    ['plants', flora],
    ['furniture', props3d],
    ['river', river3d],
    ['far land', far3d],
    ['trains', trains],
    ['roofs', roofs],
    ['crowd', crowd],
    ['damage', wreck],
    ['splashes', splash],
    ['sound', sound],
    ['sights', sights, 'look']
  ])
    guard(n, o, k)
  const placed = keepPlace(S, (at) => {
    dv.reset()
    tp(at.x, at.z, at.yaw)
  })
  GQ.on = true
  fresh.on = true
  loop()
  // shared test build: offer a reload when a newer version is published
  {
    let v0 = null
    const chk = async () => {
      try {
        const r = await fetch('version.txt', { cache: 'no-store' })
        if (!r.ok) return
        const v = (await r.text()).trim()
        if (!/^\d+$/.test(v)) return
        if (v0 === null) v0 = v
        else if (v !== v0) $('#upd').classList.add('on')
      } catch {}
    }
    chk()
    setInterval(chk, 30000)
    $('#upd').onclick = () => location.replace(here())
  }
  import('./community/index.js')
    .then(({ Community }) => {
      community = window.G.community = new Community({ scene, W, outer })
      if (Q.has('edit')) import('./community/edit.js').then((m) => m.openEditor({ camera, S, W, community, toast }))
    })
    .catch((e) => console.warn('no added details:', e.message))
  window.G = {
    speech,
    distance: DISTANCE,
    get uploads() {
      return GQ.length
    },
    drone,
    freerun,
    parkourFX,
    outer,
    kerbs,
    footprints,
    marks,
    flora,
    assist,
    dash,
    park,
    fresh,
    transport,
    seat,
    get birds() {
      return birds
    },
    hall,
    pm: foto,
    map,
    chart,
    sights,
    tour,
    boat,
    trains,
    dv,
    crash,
    ride,
    trams,
    solids,
    far: far3d,
    roofs,
    crowd,
    wreck,
    land,
    trees3d,
    props3d,
    facades,
    river: river3d,
    sound,
    oa,
    ob,
    S,
    W,
    K,
    tp,
    press,
    traffic,
    people,
    trees,
    sky,
    scene,
    camera,
    renderer,
    frame,
    job,
    comp,
    ao,
    get ft() {
      return ft
    },
    get pr() {
      return pr
    },
    pace,
    U,
    parkMine,
    walk,
    drive,
    use,
    nearest
  }
}
boot().catch((e) => {
  console.error(e)
  $('#msg').textContent = 'Could not start: ' + e.message
  if (renderer.getContext().isContextLost()) return // watchCard has said so
  notice(
    'The city could not be loaded',
    navigator.onLine === false
      ? 'There is no connection to the network.'
      : 'Something was missing on the way. What has arrived already will not be loaded again.',
    'Try again',
    () => location.reload()
  )
})
