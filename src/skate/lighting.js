import { Vector3 } from 'three'

import { canvas } from './textiles.js'

// Light only the ice props. Adding and removing scene lights at the shore
// would recompile materials across the entire city when changing seasons.
export function winterLight(root, cafe, depot, player, night) {
  const local = (o, ...xyz) => ({ value: o.localToWorld(new Vector3(...xyz)) })
  const lights = {
    lakeNight: night,
    lampScale: { value: 1 },
    lakeFlicker: { value: 1 },
    lakeRim: local(cafe, 1.24, 2.98, -18.04),
    lakeStage: local(cafe, 0, 3.02, -15.86),
    lakeFire: local(cafe, -1.71, 1.01, -13.85),
    lakeCandle: local(cafe, 0.81, 1.238, -11.45),
    lakeLamp: local(cafe, -3.13, 1.06, -13.82),
    lakeCounter: local(cafe, 4.09, 1.36, -12.17),
    lakeDoor: local(cafe, 0, 2.8, -3.16),
    lakeTent: local(cafe, 0, 3.5, -13.6),
    lakeHut: local(depot, -3.65, 2.44, 2.4),
    lakePlayer: { value: player }
  }
  function light(shader, fly = false) {
    Object.assign(shader.uniforms, lights)
    shader.fragmentShader =
      `
      uniform float lakeNight, lakeFlicker, lampScale;
      uniform vec3 lakeStage, lakeRim, lakeFire, lakeCandle, lakeLamp, lakeCounter, lakeHut, lakePlayer, lakeDoor, lakeTent;
      // Soft sources light the nearby grain and fall off with distance.
      float wick(vec3 ray, vec3 n){
        float d2 = dot(ray,ray);
        return (.075+.925*max(0.,dot(n,ray)*inversesqrt(d2+.002)))/(.055+d2);
      }
      float lamp(vec3 ray,vec3 n){
        float d2=dot(ray,ray);
        return (0.32+0.68*max(0.,dot(n,ray)*inversesqrt(d2+.06)))/(2.+d2);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      {
        vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 n=normal*mat3(viewMatrix);
        vec3 dusk=vec3(.014,.028,.052)*(.64+.36*n.y);
        vec3 gold=vec3(1.,.61,.3)*(6.6*lamp(lakeDoor-p,n)+3.6*lamp(lakeHut-p,n));
        vec3 moon=vec3(.32,.54,.88)*lamp(lakePlayer+vec3(0.,3.2,0.)-p,n);
        outgoingLight+=lakeNight*diffuseColor.rgb*(gold+dusk+moon);
        float room=${fly ? '(gl_FrontFacing ? 0. : 1.)' : '1.-smoothstep(8.,8.45,length(p.xz-lakeTent.xz)+.76*(p.y-lakeTent.y+3.5))'};
        // Sky reflected off the snow fills the sign and the shaded side of the tent.
        float bounce=1.-smoothstep(8.,15.,length(lakeTent-p));
        outgoingLight+=diffuseColor.rgb*bounce*(1.-lakeNight)*.23*lampScale;
        if(room>0.){
          // A narrow patch of cool daylight from the flap. The ceiling
          // and perimeter stay dark even in full sun on the lake.
          vec3 fromDoor=lakeDoor-p;
          vec3 cool=vec3(.008,.012,.017)*(.56+.44*n.y);
          cool+=vec3(.29,.51,.84)*2.1*lamp(fromDoor,n);
          vec3 fire=lakeFire-p;
          vec3 warm=vec3(.009,.005,.003)+vec3(.37,.17,.066)*lamp(lakeTent-p,n);
          warm+=lakeFlicker*vec3(4.5,1.46,.344)*wick(fire,n);
          warm+=vec3(.219,.093,.033)*(.91+.09*lakeFlicker)*wick(lakeCandle-p,n);
          warm+=vec3(.34,.129,.04)*(wick(lakeLamp-p,n)+.35*wick(lakeCounter-p,n));
          vec3 focus=lakeStage-p;
          vec3 aim=normalize(lakeTent-lakeStage+vec3(0.,1.16,0.));
          float pool=smoothstep(.22,.84,dot(normalize(focus),aim));
          warm+=vec3(3.35,2.46,1.73)*lamp(focus,n)*(.36+.64*pool);
          vec3 viewDir=normalize(cameraPosition-p);
          // A rim on hair, shoulders and the tops of the boards.
          vec3 back=lakeRim-p;
          float edge=pow(1.-clamp(dot(viewDir,n),0.,1.),2.);
          warm+=vec3(1.6,.79,.37)*(.28+edge)*max(0.,dot(n,normalize(back)))/(.73+dot(back,back));
          float glint=max(0.,dot(n,normalize(viewDir+normalize(fire))));
          float shine=pow(glint,26.)*lakeFlicker/(1.+dot(fire,fire));
          vec3 indoor=diffuseColor.rgb*(warm+cool*(1.-.91*lakeNight)) + vec3(.34,.119,.021)*shine;
          outgoingLight=mix(outgoingLight,outgoingLight*.001+indoor*lampScale,room);
        }
      }
      #include <opaque_fragment>
    `
      )
  }
  // Match the camera's current HDR exposure in this shelter only. The
  // sky system can raise exposure several stops on a snowy afternoon.
  const adapt = (renderer) => {
    lights.lampScale.value = 1.94 / Math.max(0.15, renderer.toneMappingExposure)
  }
  const materials = new Set()
  cafe.traverse((o) => {
    if (o.material) materials.add(o.material)
  })
  for (const mat of materials) {
    if (mat.isMeshStandardMaterial) mat.onBeforeRender = adapt
    else if (mat.isShaderMaterial && mat.uniforms.heat) mat.uniforms.lampScale = lights.lampScale
    else if (
      mat.color &&
      (mat.isPointsMaterial || mat.isSpriteMaterial || (mat.isMeshBasicMaterial && !mat.transparent))
    ) {
      const tint = mat.color.clone()
      mat.onBeforeRender = (renderer) => {
        adapt(renderer)
        mat.color.copy(tint).multiplyScalar(lights.lampScale.value)
      }
    }
  }
  root.traverse((o) => {
    const mat = o.material
    if (!mat?.isMeshStandardMaterial) return
    mat.onBeforeCompile = mat === canvas ? (shader) => light(shader, true) : (shader) => light(shader)
  })
  return (time) => {
    lights.lakeFlicker.value =
      1 +
      0.143 * Math.sin(10 * time) +
      0.073 * Math.sin(17 * time + 0.56) +
      0.092 * Math.sin(6.7 * time) +
      0.11 * Math.sin(2.49 * time)
  }
}
