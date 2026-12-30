// Project a drifting cloud layer onto the lit surfaces, along the sun ray.
// Weather and the sun set its contrast. At night or under uniform rain the
// existing sky lighting takes over. The same city hour gives the same light
// when opening a shared photo, and the layer stops in photo mode.
const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x))
export function cloudProjection(out, dir, cloud, hour) {
  const height = Math.max(dir.y, 0.18)
  const amount = smooth((cloud - 0.2) / 0.5)
  const alpha = smooth((dir.y - 0.025) / 0.22) * (1 - smooth((cloud - 0.72) / 0.23))
  out.set(dir.x / height, dir.z / height, hour * 600, alpha * (0.18 + 0.28 * amount))
}

// tW is the repeating noise already used by the sky. Modulate only the
// directional light, leaving skylight, lamps and glowing windows intact.
export const cloudGLSL = `
uniform vec4 uCloudShade;
float cloudSun(vec3 world) {
  if (uCloudShade.w < 0.001) return 1.;
  vec2 p = (world.xz + (590. - world.y) * uCloudShade.xy +
            uCloudShade.z * vec2(3.1, 1.65)) / 1920.;
  float mask = textureLod(tW, p, 1.).a * .76 +
               textureLod(tW, p * 2.71 + .37, 1.).a * .24;
  return 1. - uCloudShade.w * smoothstep(.44, .77, mask);
}`
