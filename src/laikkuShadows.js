// The glass panels transmit the sun. Rendering their depth as solid walls
// would black out the entire stage when the sun is low.
export function stageShadows(mesh) {
  if (!mesh.visible || mesh.material.transparent) return
  mesh.castShadow = true
  mesh.receiveShadow = true
}
