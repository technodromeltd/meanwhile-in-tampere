// What is drawn first and what last. three.js draws by the age of the materials: the sky over the whole picture, then the ground (the two dearest to colour), and
// then houses, trees, cars and people on top of them. The card leaves hidden work out by itself only as long as nothing with holes (discard: fences, leaves,
// clothes) comes in between. So everything else goes first, then the ground, then the sky in what is left. No pixel of the picture changes by it.
// A material may say with its field "last" which renderOrder it wants here (shared.js: the ground 1.8, after the far trees and woods too). r.late = false: as before, for tests
export function lateOrder(r, sky) {
  const o = (a) => (r.late && a.material.last) || a.renderOrder,
    m = sky.mesh,
    a = m.material
  r.late = true
  r.setOpaqueSort(
    (a, b) =>
      a.groupOrder - b.groupOrder ||
      o(a) - o(b) ||
      a.material.id - b.material.id ||
      a.materialVariant - b.materialVariant ||
      a.z - b.z ||
      a.id - b.id
  )
  a.vertexShader = a.vertexShader.replace('gl_Position.z*=.99999;', '') // on the far end itself: what is over 11 km away has to stand in front of it
  Object.defineProperty(m, 'renderOrder', { get: () => (r.late ? 1.9 : -10), set() {} }) // before the blades of grass (2), which leave no depth
}
