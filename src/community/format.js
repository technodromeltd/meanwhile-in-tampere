// The format of community/<name>/detail.json, in one place for the game and for the checker (tools/detail.mjs).
// Plain numbers only: no three.js and no browser here. docs/DETAIL_FORMAT.md explains every field to people.

// Everything a detail may contain. The checker refuses any other key, so a detail can never carry code.
export const SHAPES = {
  box: { need: ['size'], triangles: () => 12 },
  gable: { need: ['size'], triangles: () => 8 },
  cylinder: { need: ['radius', 'height'], triangles: () => 4 * SIDES },
  cone: { need: ['radius', 'height'], triangles: () => 2 * SIDES },
  sphere: { need: ['radius'], triangles: () => 2 * SIDES * (RINGS - 1) }
}
// Things that the game has already (public/photo/models/props): { "prop": "bench_park" } puts one more on the map.
export const PROPS = [
  'a_board',
  'bench_classic',
  'bench_modern',
  'bench_park',
  'bike_basket',
  'bike_city',
  'bike_old',
  'bin_concrete',
  'bin_steel',
  'boat_cabin',
  'boat_row_white',
  'boat_row_wood',
  'crate_market',
  'escooter',
  'lamp_heritage',
  'picnic_table',
  'planter_box',
  'planter_box_b',
  'planter_hex',
  'planter_low',
  'potted_plant',
  'terrace_set',
  'umbrella_cafe'
]

export const SIDES = 16
export const RINGS = 10

// Limits for one detail. They keep the map fast for everybody, however many details there are.
export const LIMITS = {
  items: 400,
  triangles: 60000,
  reach: 60, // metres from the place to the farthest item
  height: 80,
  modelBytes: 1.5e6,
  folderBytes: 4e6,
  texture: 1024,
  pictureBytes: 600e3,
  solids: 24
}

// The square kilometres that the game has ground for (metres: x to the east, z to the south).
export const AREA = { x0: -12096, z0: -5216, x1: 9152, z1: 8608 }

// 0, 0 of the map. A degree is a fixed number of metres here: the whole area is small enough for that.
const LAT0 = 61.4985
const LON0 = 23.7625
const M_LAT = 111425
const M_LON = 53258
export const toMap = (lat, lon) => ({ x: (lon - LON0) * M_LON, z: -(lat - LAT0) * M_LAT })
export const toLatLon = (x, z) => ({ lat: LAT0 - z / M_LAT, lon: LON0 + x / M_LON })

// Directions are compass bearings in degrees: 0 north, 90 east. The game turns the other way round, in radians.
export const toYaw = (bearing) => (-bearing * Math.PI) / 180
export const toBearing = (yaw) => ((((-yaw * 180) / Math.PI) % 360) + 360) % 360

/** A point of a detail (right, back, in metres) as a point of the map. */
export function onMap(place, right, back) {
  const a = toYaw(place.turn || 0)
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: place.x + right * c + back * s, z: place.z - right * s + back * c }
}

/** The four corners of a solid box { at: [right, back], size: [width, height, depth], turn } on the map. */
export function solidCorners(place, solid) {
  const a = toYaw(solid.turn || 0)
  const c = Math.cos(a)
  const s = Math.sin(a)
  const [w, , d] = solid.size
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2]
  ].map(([u, v]) => onMap(place, solid.at[0] + u * c + v * s, solid.at[1] - u * s + v * c))
}
