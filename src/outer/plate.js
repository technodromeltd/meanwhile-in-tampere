// The one shader part of all signs: name plates, distance boards, shop signs, pylons, petrol stations (marks.js, outer/signpost.js, outer/signs.js). Same key = one program.
// The alpha of the picture says what kind of place it is: under .22 nothing (loose letters), 1 paint, down to .55 a face that is lit from inside at night.
export const PLATE =
  'if(diffuseColor.a<.22||(!gl_FrontFacing&&vMapUv.x>1.5)) discard; float li_=clamp((1.-diffuseColor.a)/.45,0.,1.),up_=smoothstep(.55,.8,gN.y)*uSnow; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.88),up_); gE=diffuseColor.rgb*(min(lampL(vW,2.),vec3(.5))+li_*uNight*1.6/(1.+2.6*dot(diffuseColor.rgb,vec3(.3,.55,.15))));'
