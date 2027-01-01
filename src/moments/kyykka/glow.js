// A dark evening on an unlit lawn: what belongs to the game keeps a little light of its own, in the colour of its paint,
// or nobody finds the pins and the players are black shapes. A real lamp would make the whole city compile its materials again.
const levels = []
/** let a material shine by this share when it is night */
export function glow(material, share) {
  const level = { value: 0 },
    before = material.onBeforeCompile,
    key = material.customProgramCacheKey()
  material.onBeforeCompile = function (s, r) {
    before.call(this, s, r)
    s.uniforms.uGlow = level
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float uGlow;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;'
      )
  }
  material.customProgramCacheKey = () => key + '|glow'
  levels.push([level, share])
  return material
}
export function night(v) {
  for (const [level, share] of levels) level.value = v * share
}
