// Details that people have added to the map (community/<name>/detail.json).
//
// This is the only bridge between contributions and the game, and it is one-way: it reads data, draws it near the
// player and takes it away again. It never changes vehicles, traffic, people, physics or anything that was there before.
// A detail that fails is left out and named in the console; the game goes on.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../shared.js'
import { QUAL } from '../quality.js'
import { packedModels } from '../packed.js'
import { RINGS, SIDES, onMap, solidCorners, toYaw } from './format.js'

const FILES = import.meta.glob(['../../community/*/detail.json', '!../../community/_*/**'], {
  eager: true,
  import: 'default'
})
const MODELS = import.meta.glob(['../../community/*/*.glb', '!../../community/_*/**'], {
  query: '?url',
  import: 'default',
  eager: true
})

const PROP_FOLDER = import.meta.env.BASE_URL + 'photo/models/props/' + (QUAL.low ? 'lo/' : '')

const SHOW = QUAL.low ? 260 : 520 // metres at which a detail is built
const KEEP = SHOW + 140 // and at which it goes again
const EVERY = 0.5 // seconds between two looks at the distances

const nameOf = (path) => path.split('/').at(-2)

// ---- material: the light, snow, rain and street lamps of the game on plain colours or on the picture of a model
const vd = 'attribute float aE; varying float vE;'
const fm = `
  { float top=smoothstep(.55,.85,gN.y), snow=uSnow*.9*top*step(vE,.01);
    diffuseColor.rgb*=1.-.22*uWet*(1.-uSnow); gR=mix(gR,min(gR,.4),uWet*.5*max(gN.y,0.));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90),snow); gR=mix(gR,.85,snow); gM*=1.-snow; }`
const post = 'outgoingLight+=diffuseColor.rgb*vE*uNight*4.+diffuseColor.rgb*step(vE,.01)*lampL(vW,1.);'
const material = (options) =>
  patch(new THREE.MeshStandardMaterial(options), { vd, vb: 'vE=aE;', fd: 'varying float vE;', fm, post }, 'community')

// ---- shapes
const turned = new THREE.Matrix4()
const euler = new THREE.Euler()
const colour = new THREE.Color()

function gable([w, h, d]) {
  // a roof with its ridge from front to back
  const x = w / 2
  const z = d / 2
  const [a, b, c, e, f, g] = [
    [-x, 0, -z],
    [x, 0, -z],
    [0, h, -z],
    [-x, 0, z],
    [x, 0, z],
    [0, h, z]
  ]
  const faces = [a, c, b, e, f, g, a, e, g, a, g, c, b, c, g, b, g, f, a, b, f, a, f, e]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3))
  geometry.computeVertexNormals()
  return geometry
}

function shapeGeometry(item) {
  switch (item.shape) {
    case 'box':
      return new THREE.BoxGeometry(...item.size).translate(0, item.size[1] / 2, 0)
    case 'gable':
      return gable(item.size)
    case 'cylinder':
      return new THREE.CylinderGeometry(item.top ?? item.radius, item.radius, item.height, SIDES).translate(
        0,
        item.height / 2,
        0
      )
    case 'cone':
      return new THREE.ConeGeometry(item.radius, item.height, SIDES).translate(0, item.height / 2, 0)
    case 'sphere':
      return new THREE.SphereGeometry(item.radius, SIDES, RINGS)
    default:
      throw new Error('unknown shape ' + item.shape)
  }
}

function placeMatrix(item, lift) {
  const [right, up, back] = item.at
  const [tiltX, tiltZ] = item.tilt || [0, 0]
  euler.set((tiltX * Math.PI) / 180, toYaw(item.turn || 0), (tiltZ * Math.PI) / 180, 'YXZ')
  return turned.makeRotationFromEuler(euler).setPosition(right, up + lift, back)
}

const fill = (count, size, values) => {
  const a = new Float32Array(count * size)
  for (let i = 0; i < count; i++) a.set(values, i * size)
  return new THREE.BufferAttribute(a, size)
}

function mergedShapes(items, liftOf) {
  const parts = items.map((item) => {
    let g = shapeGeometry(item)
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.applyMatrix4(placeMatrix(item, liftOf(item)))
    colour.set(item.colour || '#9a9a96')
    const n = g.attributes.position.count
    g.setAttribute('color', fill(n, 3, [colour.r, colour.g, colour.b]))
    g.setAttribute('aE', fill(n, 1, [item.glow || 0]))
    return g
  })
  return mergeGeometries(parts)
}

let loader = null
async function loadModel(url) {
  loader ||= Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)))
  return (await (await loader).loadAsync(url)).scene
}

function modelMaterial(m) {
  if (m.map) m.map.anisotropy = QUAL.low ? 1 : 4
  return material({
    map: m.map || null,
    color: m.color,
    // pictures of roughness and metal are not read (they would cost two more textures): their usual values instead
    roughness: m.roughnessMap ? 0.75 : (m.roughness ?? 0.8),
    metalness: m.metalnessMap ? 0 : (m.metalness ?? 0),
    vertexColors: m.vertexColors,
    alphaTest: m.alphaTest || (m.transparent ? 0.5 : 0),
    side: m.side
  })
}

/** One InstancedMesh for every mesh of a model, with a place for every item. */
function instances(scene, items, liftOf) {
  const out = []
  scene.updateMatrixWorld(true)
  const root = scene.matrixWorld.clone().invert()
  const size = new THREE.Matrix4()
  scene.traverse((o) => {
    if (!o.isMesh) return
    const count = o.geometry.attributes.position.count
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals()
    o.geometry.setAttribute('aE', fill(count, 1, [items[0].glow || 0]))
    const own = root.clone().multiply(o.matrixWorld)
    const mesh = new THREE.InstancedMesh(o.geometry, modelMaterial(o.material), items.length)
    items.forEach((item, i) => {
      const scale = item.scale || 1
      mesh.setMatrixAt(
        i,
        placeMatrix(item, liftOf(item))
          .multiply(size.makeScale(scale, scale, scale))
          .multiply(own)
      )
    })
    out.push(mesh)
  })
  return out
}

// ---- one detail
class Detail {
  constructor(name, data) {
    this.name = name
    this.data = data
    this.group = null
    this.state = 'away' // away, loading, shown, broken
  }

  distance(p) {
    return Math.hypot(p.x - this.data.place.x, p.z - this.data.place.z)
  }

  async build(layer) {
    const { place, items, solid = [] } = this.data
    const { W } = layer
    const base = W.ground(place.x, place.z)
    // an item with "follow" stands on the ground below itself; all others keep their height over the place
    const liftOf = (item) => {
      if (!item.follow) return 0
      const p = onMap(place, item.at[0], item.at[2])
      return W.ground(p.x, p.z) - base
    }
    const group = new THREE.Group()
    group.name = 'community/' + this.name
    group.position.set(place.x, base, place.z)
    group.rotation.y = toYaw(place.turn || 0)

    const shapes = items.filter((i) => i.shape)
    if (shapes.length) group.add(new THREE.Mesh(mergedShapes(shapes, liftOf), layer.plain))

    // the same model or prop in many places is one draw call for each of its materials
    const kinds = new Map()
    for (const item of items.filter((i) => i.model || i.prop)) {
      const key = `${item.model || item.prop} ${item.glow || 0}`
      kinds.has(key) ? kinds.get(key).push(item) : kinds.set(key, [item])
    }
    for (const same of kinds.values()) group.add(...instances(await this.source(same[0]), same, liftOf))

    group.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true
      o.updateMatrix()
      o.matrixAutoUpdate = false
    })
    group.updateMatrixWorld(true)
    this.walls = solid.map((s) => [
      base + (s.up || 0) + s.size[1],
      ...solidCorners(place, s).flatMap((p) => [p.x, p.z])
    ])
    return group
  }

  /** The scene of a model in the folder, or of a prop of the game. */
  async source({ model, prop }) {
    if (prop) {
      const scene = await loadModel(`${PROP_FOLDER}${prop}.glb`)
      return scene.getObjectByName(QUAL.low ? 'LOD1' : 'LOD0')
    }
    const url = MODELS[`../../community/${this.name}/${model}`]
    if (!url) throw new Error(model + ' is not in the folder')
    return loadModel(url)
  }

  async show(layer) {
    this.state = 'loading'
    try {
      const group = await this.build(layer)
      if (this.state !== 'loading') return dispose(group)
      this.group = group
      group.visible = !this.hidden
      layer.scene.add(group)
      if (this.walls.length) this.open = layer.W.patchIn(this.walls, [])
      this.state = 'shown'
    } catch (e) {
      this.state = 'broken'
      layer.errors.push(`${this.name}: ${e.message}`)
      console.warn(`community/${this.name} was left out:`, e.message)
    }
  }

  hide() {
    if (this.group) dispose(this.group)
    this.open?.()
    this.group = this.open = null
    this.state = 'away'
  }
}

function dispose(group) {
  group.removeFromParent()
  group.traverse((o) => {
    if (!o.isMesh) return
    o.geometry.dispose()
    if (o.material.map) o.material.map.dispose()
    if (o.isInstancedMesh) {
      o.material.dispose()
      o.dispose()
    }
  })
}

/** All details of the map. Made once by main.js; update() is called every frame and costs nothing between two looks. */
export class Community {
  constructor({ scene, W, outer }) {
    this.scene = scene
    this.W = W
    this.outer = outer
    this.errors = []
    this.wait = 0
    this.plain = material({ vertexColors: true, roughness: 0.75, metalness: 0 })
    this.list = Object.entries(FILES).map(([path, data]) => new Detail(nameOf(path), data))
  }

  /** The ground below a detail has arrived. Outside the centre that happens tile by tile. */
  stands({ x, z }) {
    return this.W.core(x, z) || !!this.outer.at(x, z)
  }

  update(p, dt) {
    if ((this.wait -= dt) > 0) return
    this.wait = EVERY
    for (const d of this.list) {
      const far = d.distance(p)
      if (d.state === 'away' && far < SHOW && this.stands(d.data.place)) d.show(this)
      else if (d.state === 'shown' && (far > KEEP || !this.stands(d.data.place))) d.hide()
    }
  }

  /** For the before and after pictures: the same scene without and with one detail. */
  setVisible(name, on) {
    for (const d of this.list)
      if (d.name === name) {
        d.hidden = !on
        if (d.group) d.group.visible = on
      }
  }
}
