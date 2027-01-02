// Look up nearby scenery in the previous view. A miss leaves the physical
// material's filtered environment lighting alone, as does the low preset.
export const vehicleReflection = `
uniform sampler2D tPrev;
uniform mat4 uPV;
uniform float uSSR;
vec4 vehicleHit(vec3 p, vec3 ray){
  float range=length(p-cameraPosition);
  if(uSSR<.5 || range>=32.) return vec4(0.);
  vec4 origin=uPV*vec4(p,1.), dir=uPV*vec4(ray,0.);
  // Only trace away from the previous eye. A surface facing the eye
  // hides anything that could be reflected behind the camera.
  if(origin.w<=0. || dir.w<=0.) return vec4(0.);
  float last=0., t=.35;
  bool clear=false;
  for(int i=0;i<16;i++){
    vec4 c=origin+dir*t;
    vec2 uv=.5+.5*c.xy/c.w;
    vec2 edge=min(uv,1.-uv);
    float margin=min(edge.x,edge.y);
    if(margin<=0.) break;
    vec4 sampleColor=texelFetch(tPrev,ivec2(uv*vec2(textureSize(tPrev,0))),0);
    float gap=sampleColor.a-c.w;
    // Leave the vehicle silhouette first. Reject depth discontinuities
    // and samples on the reflecting surface itself.
    if(gap>.08) clear=true;
    if(clear && gap<=0.){
      if(sampleColor.a<=origin.w+.15 || -gap>(t-last)*dir.w+.12) break;
      // Refine the crossing so a long step cannot split a painted line
      // into separate bands as the eye moves along the vehicle.
      for(int j=0;j<4;j++){
        float mid=.5*(last+t);
        vec4 q=origin+dir*mid;
        vec2 st=.5+.5*q.xy/q.w;
        vec4 surface=texelFetch(tPrev,ivec2(st*vec2(textureSize(tPrev,0))),0);
        if(surface.a>q.w) last=mid;
        else {
          t=mid;
          uv=st;
          sampleColor=surface;
        }
      }
      float error=origin.w+dir.w*t-sampleColor.a;
      if(error>.14+.01*sampleColor.a || sampleColor.a<=origin.w+.15) break;
      vec4 filtered=textureLod(tPrev,uv,0.);
      if(abs(filtered.a-sampleColor.a)<.12) sampleColor=filtered;
      float weight=smoothstep(0.,.08,margin)*smoothstep(0.,.25,dir.w)*(1.-smoothstep(16.,32.,range));
      return vec4(min(sampleColor.rgb,vec3(8.)),weight);
    }
    last=t;
    t=t*1.22+.24;
  }
  return vec4(0.);
}`

// Replace only indirect specular light. Direct highlights, grime and snow
// still use the material's normal lighting on every quality setting.
export const vehiclePost = (enabled, glass) =>
  enabled
    ? `
 if(${glass ? '1.-gS' : 'gC'}>.01){
   vec3 V=normalize(cameraPosition-vW);
   vec4 hit=vehicleHit(vW,reflect(-V,gN));
   float F=.04+.96*pow(1.-clamp(abs(dot(V,gN)),0.,1.),5.);
   outgoingLight+=${glass ? '(1.-gS)' : 'gC'}*hit.a*(hit.rgb*F-${glass ? 'reflectedLight.indirectSpecular' : 'clearcoatSpecularIndirect'});
 }`
    : ''
