# The format of detail.json

A detail is a folder in `community/`:

```
community/my-bench/
  detail.json    you write this
  bench.glb      models, if you need any
  before.jpg     npm run detail -- pictures my-bench
  after.jpg      the same command
  check.json     the same command
```

The checker refuses unknown fields and files. `src/community/format.js` holds the limits.

## Directions and sizes

Everything is in metres. On the map `x` grows to the east and `z` to the south; `npm run detail -- where <lat> <lon>` converts.
Directions are compass degrees: 0 north, 90 east, 180 south, 270 west.

Inside a detail, `at` is `[right, up, back]` from the place, as seen by somebody who stands there and looks in the direction
`turn`. Up 0 is the ground.

To find a place, run `npm run dev`, open `http://localhost:5199/?edit` and walk there. The panel shows the point in the middle
of the screen; the key I copies `place` and `view`.

## Fields

| Field | Meaning |
| --- | --- |
| `format` | always `1` |
| `name` | a short name for people |
| `about` | one or two sentences: what it is and why it belongs there |
| `author` | your GitHub name. Only you can change the detail later |
| `licence` | `CC0 1.0`, `CC BY 4.0` or `CC BY-SA 4.0` |
| `sources` | list of `{ what, licence, url, author }`: photos, maps, models, or `own work`. CC BY and ODbL need `url` and `author` |
| `place` | `{ x, z, turn }` |
| `view` | the camera of the pictures: `{ x, z, height, look, tilt }`. `height` over the ground, `look` as a direction, `tilt` below 0 looks down |
| `items` | what is drawn, at most 400 |
| `solid` | optional: boxes one cannot walk through, at most 24 |

## Items

Each item has exactly one of `shape`, `prop` and `model`.

| Field | Meaning |
| --- | --- |
| `at` | `[right, up, back]`, the middle of the underside |
| `turn` | degrees to the right |
| `tilt` | two angles in degrees: how far the top leans back, and how far to the left |
| `follow` | `true`: stands on the ground at its own spot, for slopes. Otherwise the height of the place counts |
| `glow` | 0 to 1: shines at night |

**Shapes** have a `colour` such as `"#8a5a34"`:

| `shape` | Needs |
| --- | --- |
| `box` | `size: [width, height, depth]` |
| `gable` | the same: a roof with its ridge from left to right |
| `cylinder` | `radius`, `height`, and `top` for another radius at the top |
| `cone` | `radius`, `height` |
| `sphere` | `radius` |

**Props** are things the game has already, `{ "prop": "bench_park", "at": [0, 0, 0] }`, also with `scale`:
`a_board`, `bench_classic`, `bench_modern`, `bench_park`, `bike_basket`, `bike_city`, `bike_old`, `bin_concrete`, `bin_steel`,
`boat_cabin`, `boat_row_white`, `boat_row_wood`, `crate_market`, `escooter`, `lamp_heritage`, `picnic_table`, `planter_box`,
`planter_box_b`, `planter_hex`, `planter_low`, `potted_plant`, `terrace_set`, `umbrella_cafe`.

**Models** are GLB files in the folder, `{ "model": "statue.glb", "at": [0, 0, 0], "scale": 1 }`: at most 1.5 MB each,
textures up to 1024 pixels, y up, metres. Only the colour of a material and its colour texture are used, with one value for
roughness and metal. No animations, skeletons or cameras. Transparent parts are either there or cut out.

## Solid boxes

`{ "at": [right, back], "size": [width, height, depth], "up": 0, "turn": 0 }`. Give large things a box, and leave out small
ones. A box may not close a street, a path or tracks.

## Limits

60 m from the place to the farthest item, 80 m high, 60,000 triangles, 24 draw calls, 4 MB for the folder. All shapes together
are one draw call; a prop or model is one for each of its materials, however often it is used.
