import { UnsignedByteType } from 'three'
// The edge smoothing of three.js (SMAA) leaves out the step of the original that looks for real corners: it takes the end of every long edge for a piece of a
// curve and rounds it, so a dark window in a white wall gets bowed sides and round corners. Here an end counts as a step of a slanting line only when the
// crossing edge is one pixel long; where it goes on, it is a corner and stays square. Slanting lines are smoothed as before.
const E_ = `
		float cE( ivec2 p, int k ) { vec2 t = texelFetch( tDiffuse, clamp( p, ivec2( 0 ), textureSize( tDiffuse, 0 ) - 1 ), 0 ).rg; return step( .5, k == 0 ? t.r : t.g ); }
		float cH( int x, int y ) { return max( cE( ivec2( x, y ), 0 ) * cE( ivec2( x, y - 1 ), 0 ), cE( ivec2( x, y + 1 ), 0 ) * cE( ivec2( x, y + 2 ), 0 ) ); }
		float cV( int x, int y ) { return max( cE( ivec2( x, y ), 1 ) * cE( ivec2( x + 1, y ), 1 ), cE( ivec2( x - 1, y ), 1 ) * cE( ivec2( x - 2, y ), 1 ) ); }
`
export function square(pass) {
  const m = pass._materialWeights
  if (!m) return pass
  for (const t of [pass._edgesRT, pass._weightsRT]) if (t) t.texture.type = UnsignedByteType
  /* values from 0 to 1: a quarter of the memory traffic */ let f = m.fragmentShader
  const n = f.length
  f = f
    .replace('vec4 SMAABlendingWeightCalculationPS', E_ + '\t\tvec4 SMAABlendingWeightCalculationPS')
    .replace(
      'weights.rg = SMAAArea(',
      '{ int y_ = int( pixcoord.y ); e1 *= 1. - cH( int( floor( pixcoord.x + d.x + .01 ) ), y_ ); e2 *= 1. - cH( int( floor( pixcoord.x + d.y + .01 ) ) + 1, y_ ); }\n\t\t\t\tweights.rg = SMAAArea('
    )
    .replace(
      'weights.ba = SMAAArea(',
      '{ int x_ = int( pixcoord.x ); e1 *= 1. - cV( x_, int( floor( pixcoord.y + d.x + .01 ) ) ); e2 *= 1. - cV( x_, int( floor( pixcoord.y + d.y + .01 ) ) - 1 ); }\n\t\t\t\tweights.ba = SMAAArea('
    )
  if (f.length > n + E_.length + 100) {
    m.fragmentShader = f
    m.needsUpdate = true
  }
  return pass
}
