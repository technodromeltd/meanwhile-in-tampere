// Lawns are never one green: dry straw-coloured patches, blue-green clover, the grain of single tufts. The ground (materials.js) and the
// blades standing on it (kerbs.js) ask the same question, so that they always agree. Needs tW.
export const LAWNV = `
#ifndef LAWNV_
#define LAWNV_
vec3 lawnv_(vec2 p){ float a=texture2D(tW,p*.021+.13).a,b=texture2D(tW,p*.093+.37).a,c=texture2D(tW,p*.057+.71).a,e=texture2D(tW,p*.31).b,f=texture2D(tW,p*1.13+.2).b;
 float dry=smoothstep(.50,.68,a*.45+b*.40+e*.15),clo=smoothstep(.55,.64,c*.75+e*.25)*(1.-dry); vec3 v=mix(vec3(1.),vec3(1.46,1.12,.98),dry*.62); v=mix(v,vec3(.62,.80,.84),clo*.55); return v*(.74+.28*e+.24*f); }
#endif
`
