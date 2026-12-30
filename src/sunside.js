import { ShaderChunk as H } from 'three'
// For the orthographic sun map, 1/40 of its depth is about 40 m. Pass the
// radius of the penumbra at that separation in texels. Zooming the map out
// must not change the angle of the light. Radius 1 keeps the fast filter.
const span = 0.025
export function sunRadius({ camera: c, mapSize }) {
  const metres = (c.far - c.near) * span
  return Math.max(1, Math.min(4.25, (metres * 0.0075 * mapSize.x) / (c.right - c.left)))
}

// Find an occluder near a shadow edge. The native depth texture is in
// comparison mode, so bisect the depth of the most covered tap, keeping the
// hardware's bilinear comparisons. No second 4K texture or shadow render.
const contact = `
float contactSun(highp sampler2DShadow sm, vec3 p, vec2 texel, float extent, float angle) {
  float centre = texture(sm, p);
  vec2 hit = p.xy;
  float darkest = centre, brightest = centre;
  vec2 offset = texel * extent * .69;
  for (int k = 0; k < 4; ++k) {
    vec2 uv = p.xy + offset * vec2((k & 1) == 0 ? -1. : 1., (k & 2) == 0 ? -1. : 1.);
    float v = texture(sm, vec3(uv, p.z));
    if (v < darkest) { darkest = v; hit = uv; }
    brightest = max(brightest, v);
  }
  if (darkest >= .999 || brightest <= .001) return centre;

  // Half of the original coverage also works along sub-texel silhouettes.
  float lo = 0., hi = 1.;
  for (int k = 0; k < 4; ++k) {
    float mid = (lo + hi) * .5;
    float visible = texture(sm, vec3(hit, p.z - mid * ${span}));
    if (visible < .5 + .5 * darkest) lo = mid; else hi = mid;
  }
  float radius = max(.46, extent * (lo + hi) * .5);
  // A wide disk can touch the receiving plane itself in grazing light.
  // Move only the outer taps toward the light, never the point of contact.
  float bias = max(0., radius - .8) * (${span} * .10) / extent;
  float sum = centre;
  // Symmetric pairs avoid a wandering centre on long straight roof edges.
  for (int k = 0; k < 6; ++k) {
    vec2 d = vogelDiskSample(k, 6, angle);
    vec2 off = d * texel * radius;
    float z = p.z - bias * length(d);
    sum += texture(sm, vec3(p.xy + off, z)) + texture(sm, vec3(p.xy - off, z));
  }
  return sum / 13.;
}`

// The lighter filter tests its outer taps first. Fully lit/shaded fragments
// can skip the two inner taps.
export function installSunFilter(high) {
  const src = H.shadowmap_pars_fragment,
    start = src.indexOf('float getShadow( sampler2DShadow')
  const i = src.indexOf('shadow = (\n', start),
    end = ') * 0.2;',
    j = src.indexOf(end, i)
  if (start < 0 || i < 0 || j < 0) return false
  const tap = (k) =>
    `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${k}, 5, phi ) * radius, shadowCoord.z ) )`
  const fast = `shadow = ${tap(4)} + ${tap(3)} + ${tap(2)};
    if ( shadow > .0005 && shadow < 2.9995 ) shadow = ( shadow + ${tap(1)} + ${tap(0)} ) * 0.2; else shadow *= 0.33333334;`
  const choose = high
    ? 'if (shadowRadius > 1.) shadow = contactSun(shadowMap, shadowCoord.xyz, texelSize, shadowRadius, phi); else '
    : ''
  H.shadowmap_pars_fragment =
    src.slice(0, start) +
    (high ? contact + '\n' : '') +
    src.slice(start, i) +
    choose +
    '{' +
    fast +
    '}' +
    // the map ends 150 m from its middle: shadows fade out there, a hard line would walk along with the eye
    '{ vec2 rim = abs( shadowCoord.xy - .5 ); shadow = mix( shadow, 1., smoothstep( .43, .498, max( rim.x, rim.y ) ) ); }' +
    src.slice(j + end.length)
  return true
}

// Opaque surfaces facing away from the sun can skip shadow lookup entirely.
const n = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]'
H.lights_fragment_begin = H.lights_fragment_begin.replace(
  n,
  `
		#if defined( SUNSIDE ) && ! defined( USE_CLEARCOAT )
		if ( dot( geometryNormal, directLight.direction ) > 0. )
		#endif
		` + n
)

// Project the same soft shade across streets, roofs, vehicles and people.
const directional = 'getDirectionalLightInfo( directionalLight, directLight );'
H.lights_fragment_begin = H.lights_fragment_begin.replace(
  directional,
  directional +
    `
    #if defined( TRE_CLOUDS ) && ( UNROLLED_LOOP_INDEX == 0 )
    directLight.color *= cloudSun(vW);
    #endif`
)
