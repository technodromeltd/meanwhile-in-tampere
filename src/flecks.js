// Under closed crowns the shadow map shows one dark sheet: the holes between twigs are far smaller than its pixels. In a real wood the sun comes through them in round patches, drawn out along its way,
// that wander a little with the wind. They lie on the forest floor and on the plants there, only where the map says shade. p: place, L: towards the sun
export const fleckFD = `
float fleck_(vec3 p,vec3 L,float dist){ if(L.y<.05) return 0.; vec2 a=normalize(L.xz+1e-5),q=p.xz-L.xz/max(L.y,.12)*p.y; q+=vec2(sin(uTime*.9+p.x*.2),cos(uTime*.7+p.z*.2))*.05; q=vec2(dot(q,a)*mix(1.,L.y,.75),dot(q,vec2(-a.y,a.x)));
 float g=texture2D(tW,q*.021+.13).a, n=texture2D(tW,q*.115).b*.55+texture2D(tW,q*.31+.7).b*.45, t=mix(.66,.50,smoothstep(.32,.60,g)); return mix(smoothstep(t,t+.07,n),.10+.16*smoothstep(.35,.65,g),smoothstep(35.,120.,dist)); }
vec3 fleckL(vec3 p,vec3 N,vec3 c,vec3 sun,vec3 L,vec3 has,float k){ if(k<.02||uNight>.5) return vec3(0.); vec3 d=sun*c*(.3183*max(dot(N,L),0.)*k*.85*fleck_(p,L,length(p-cameraPosition))); return max(d-has,vec3(0.)); }`
const call = (k) =>
  `outgoingLight+=fleckL(vW,gN,diffuseColor.rgb,directionalLights[0].color,normalize((vec4(directionalLights[0].direction,0.)*viewMatrix).xyz),reflectedLight.directDiffuse,${k});`
export const groundPost = '\n#ifdef PHOTO\n' + call('smoothstep(.35,.75,mi.r)*(1.-uSnow)') + '\n#endif\n'
export const floraPost = call('step(up_,0.)*(1.-uSnow)')
