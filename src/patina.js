// Feed a stable per-object or per-surface seed, never a camera or clock value.
// Most surfaces are lightly weathered. Leave some almost new.
export const patina = `
#ifndef TRE_PATINA
#define TRE_PATINA
float age(float seed){
  float t=clamp((seed-.08)/.92,0.,1.);
  return t*(.68+.32*t);
}
// Mineral dust in linear colour. Keep a little of the substrate's brightness
// so white paint stays light and dark rubber doesn't turn beige.
vec3 roadDust(vec3 base,float amount){
  float value=dot(base,vec3(.2126,.7152,.0722));
  vec3 dust=vec3(1.,.916,.786)*(.114+.38*value);
  return mix(base,dust,clamp(amount,0.,1.));
}
#endif
`
