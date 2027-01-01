import {
  BoxGeometry,
  CanvasTexture,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U } from '../../shared.js'

// The doors of the bus. The model has them shut, as part of its side; while they are open two leaves stand out at each doorway
// and a picture of the lit saloon lies over the shut ones. Local axes of the bus: x to the right, -z to the front, y from the road.
export const FRONT = -5.98,
  MIDDLE = -0.35,
  SIDE = 1.275
const WIDTH = 1.12,
  LOW = 0.36,
  HIGH = 2.34

function saloon() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const g = c.getContext('2d')
  const box = (col, x, y, w, h) => {
    g.fillStyle = col
    g.fillRect(x, y, w, h)
  }
  const wall = g.createLinearGradient(0, 0, 0, 256)
  wall.addColorStop(0, '#8d8f8c')
  wall.addColorStop(0.1, '#63676a')
  wall.addColorStop(0.55, '#3a3e42')
  wall.addColorStop(1, '#1d2023')
  g.fillStyle = wall
  g.fillRect(0, 0, 128, 256)
  box('#e9e5d8', 30, 4, 68, 5) // lamp in the ceiling
  box('#565f63', 8, 36, 50, 74) // windows on the other side
  box('#5d666a', 64, 36, 56, 74)
  box('#3d4548', 8, 88, 50, 22)
  box('#434b4e', 64, 88, 56, 22)
  for (const x of [6, 70]) {
    // seats in blue cloth with a yellow handle
    box('#16243c', x, 112, 44, 62)
    box('#1c2d4a', x + 4, 116, 36, 40)
    box('#111c30', x - 2, 166, 50, 18)
    box('#9a7716', x + 2, 107, 40, 4)
  }
  box('#2c2f32', 0, 196, 128, 60) // floor and its edge
  box('#3a3e41', 0, 196, 128, 8)
  box('#d8ab22', 0, 246, 128, 7)
  box('#d9a820', 92, 6, 5, 240) // pole
  box('#a67e12', 96, 6, 2, 240)
  const shade = g.createLinearGradient(0, 0, 128, 0)
  shade.addColorStop(0, '#000a')
  shade.addColorStop(0.18, '#0000')
  shade.addColorStop(0.82, '#0000')
  shade.addColorStop(1, '#000a')
  g.fillStyle = shade
  g.fillRect(0, 0, 128, 256)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}
export class Doors {
  constructor(scene) {
    const H = HIGH - LOW,
      w = WIDTH / 2,
      map = saloon(),
      bar = (a, b, x, y) => new BoxGeometry(a, b, 0.045).translate(x, y, 0)
    this.k = 0 // 0 shut, 1 open
    this.want = 0
    this.root = new Group()
    this.root.name = 'bus doors'
    this.root.matrixAutoUpdate = false
    const frame = mergeGeometries([
        bar(0.055, H, 0.0275, H / 2),
        bar(0.055, H, w - 0.0275, H / 2),
        bar(w, 0.07, w / 2, 0.035),
        bar(w, 0.07, w / 2, H - 0.035),
        new BoxGeometry(0.022, 0.8, 0.03).translate(w - 0.11, H * 0.45, -0.05)
      ]),
      make = (geo, mat, n) => {
        const m = new InstancedMesh(geo, mat, n)
        m.instanceMatrix.setUsage(DynamicDrawUsage)
        m.frustumCulled = false
        this.root.add(m)
        return m
      }
    this.inside = new MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      roughness: 0.9
    })
    this.frames = make(frame, new MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.3 }), 4)
    this.frames.castShadow = true
    this.glass = make(
      new BoxGeometry(w - 0.1, H - 0.12, 0.012).translate(w / 2, H / 2, 0),
      new MeshStandardMaterial({
        color: 0x26343a,
        roughness: 0.08,
        metalness: 0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      }),
      4
    )
    this.hole = make(new PlaneGeometry(WIDTH, H).rotateY(Math.PI / 2).translate(0, H / 2, 0), this.inside, 2)
    this.hole.receiveShadow = true
    ;[FRONT, MIDDLE].forEach((z, i) => this.hole.setMatrixAt(i, new Matrix4().makeTranslation(SIDE + 0.012, LOW, z)))
    this.root.visible = false
    scene.add(this.root)
    this.m = new Matrix4()
    this.q = new Quaternion()
    this.e = new Euler()
    this.v = new Vector3()
    this.one = new Vector3(1, 1, 1)
  }
  /** m: matrix of the bus */
  update(dt, m) {
    const was = this.k
    this.k += Math.max(-dt / 0.7, Math.min(dt / 0.8, this.want - this.k))
    this.root.visible = this.k > 0.001
    if (!this.root.visible) return
    this.root.matrix.copy(m)
    this.root.matrixWorldNeedsUpdate = true
    const n = U.uNight.value
    this.inside.emissiveIntensity = 0.16 + 0.5 * n
    if (was === this.k && this.set) return
    this.set = true
    const t = this.k * this.k * (3 - 2 * this.k),
      w = WIDTH / 2
    let i = 0
    for (const z of [FRONT, MIDDLE])
      for (const s of [-1, 1]) {
        // the hinge is at the outer edge; the leaf turns out and stands at the side of the doorway
        this.v.set(SIDE + 0.03 + 0.05 * t, LOW, z + s * w)
        this.q.setFromEuler(this.e.set(0, s * (Math.PI / 2 - 1.5 * t), 0))
        this.m.compose(this.v, this.q, this.one)
        this.frames.setMatrixAt(i, this.m)
        this.glass.setMatrixAt(i++, this.m)
      }
    this.frames.instanceMatrix.needsUpdate = this.glass.instanceMatrix.needsUpdate = true
  }
}
