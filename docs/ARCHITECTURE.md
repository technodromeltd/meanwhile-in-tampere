# How the game is put together

Plain JavaScript modules, three.js (WebGL 2) and Vite. No framework and no server: the built game is a folder of files.
Almost every module begins with a comment that says what it is for. Read that first.

## The world

Metres. `x` grows to the east, `z` to the south, `y` is the height above the sea. 0, 0 is 61.4985 N, 23.7625 E.

- **The centre** is one block of data in `public/data`: ground, houses, walls, trees and the nets of streets and paths.
  `src/world.js` loads it and answers all questions about it: `W.ground(x, z, y)`, `W.house`, `W.water`, `W.street`,
  `W.collide`. `W.patchIn` adds walls and decks and returns a function that takes them away.
- **The area round it** comes in tiles of 256 m from `public/outer/t`. `src/outer/index.js` loads and removes them round the
  player. Files named `*.work.js` run in workers.
- **The horizon** is `src/far3d.js` and `src/outer/far.js`.
- **Details from contributors** are `src/community`: `index.js` builds what is near and removes what is far, `format.js` has
  the format and limits, `edit.js` the `?edit` panel and `credits.js` the credits. A detail that fails is left out, and the
  game goes on. This is the only way from `community/` into the game.

## Loading

The start page opens when everything one sees from the start point is there. `src/later.js` holds back the rest (`await opened`):
far landmarks, more people, bicycles and boats, snow in summer. The build packs the large world files (`src/packed.js`,
`vite.config.js`); while developing the originals are used. New things that are not at the start point belong behind `opened`.

While the game loads, `src/intro` builds a model of the centre from `data/intro.bin` and `data/intro.webp` (0.4 MB) in a worker
of its own. It is seen from the camera of the start page, so it can fade into the real city: if that camera changes in
`main.js`, change `END` and `AIM` in `src/intro/model.work.js` too. `tools/build_intro.py` makes both files from the data of
the game; run it after a change of the houses, streets or trees of the centre.

For a longer map trip, `src/outer/index.js` starts fetching the nine destination tiles at takeoff. Workers decode the
transferred buffers and the usual upload queue builds the models. `src/swoop.js` moves the camera over each district.
While `src/flightclouds.js` covers the view, the camera switches districts and street detail loads around the landing
site. `src/flight.js` can extend the crossing until the new meshes are visible. Reduced motion skips the camera flight.

## One picture

`src/main.js` holds the state `S` (place, direction, mode) and the function `frame`. In every frame it moves the player, then
the systems below, then draws. `src/post.js` finishes the picture, `src/pace.js` makes it less sharp when the computer is slow,
and `src/gpuq.js` spreads the building of models over many frames.

| Subject | Modules |
| --- | --- |
| Walking, climbing | `main`, `parkour*`, `handholds`, `solids`, `footprints` |
| Driving, crashes | `transport`, `chassis`, `driving`, `road`, `motion`, `assist`, `crash`, `wreck*`, `riding` |
| Two-wheel handling, equipment and rider | `motion`, `cyclefit`, `cycleview`, `bicycle`, `motorcycle*`, `cycleparts`, `handlebars`, `riderposes` |
| Camera drone, manual FPV, shared views | `drone`, `quad`, `viewlink`, `photomode` |
| Vehicle radio | `radio.js` schedules the stations, `radiohud.js` handles the wheel and controls, `radio.json` lists the songs |
| Traffic, people | `actors`, `trafficrules`, `outer/drive`, `outer/flow`, `crowd*`, `people3d`, `vehicles3d`, `life`, `greetings`, `matchday` |
| Trams, trains, buses, boats | `tram*`, `cabin*`, `trains`, `buses`, `boatride`, `lakeferry` |
| Houses | `facades3d`, `housetable`, `houseparts`, `moulding`, `roofs`, `icons3d`, `landmarks`, `outer/houses` |
| Ground, plants, water | `materials`, `grain`, `marks`, `kerbs`, `kerbfit`, `drainage`, `trees3d`, `flora`, `water`, `river3d`, `lakes` |
| Sky, light, seasons | `clock`, `sky`, `cloudshade`, `eye`, `lamps`, `nightlight`, `frost`, `riverwinter` |
| Places to visit | `hall*`, `church*`, `arena*`, `hockey*`, `park*`, `coaster`, `hype`, `fair*`, `zoo`, `theatre` |
| Controls, screens | `startpage` (choices before the start), `controls` (the list of keys), `gamepad`, `touch`, `photomode`, `outer/map`, `credits`, `quality` |

### Close to the ground

- `kerbfit` splits a kerb or pavement where the 4 m terrain bends under it. Keep the height offset of each
  vertex so the rounded edge and lowered crossings survive the split. Wheel lift samples a finer grid across
  neighbouring kerb tiles. The terrain itself stays put.
- `drainage` looks for hollows, downhill exits and grates from the kerb generator near the camera. The ground
  shader and tyre model read the same table. The shader reads it at terrain vertices to save a texture unit.
  This estimates where rain collects. The game has no survey of the city's drains.
- `footprints` takes steps from the player and nearby animated people. The impressions share one mesh.
  Falling snow covers them faster. They do not change the height used for walking.
- `moulding` shapes sills, door trim and stair edges. Decorative trim must stay out of the list of climbing
  holds. Shop windows and signs use the existing frontage data.
- `water` uses the ground below the lake to draw the shallows. Match the terrain diagonal when reading the
  bed in a tile worker. The depth measures the gap to the game mesh, not a sounding.

## Adding songs

Put matching `<id>.ogg` (Vorbis) and `<id>.mp3` files in `public/radio/`. Append a track to `src/radio.json` with its unique
ID, title, genre, duration in seconds, language and station (`manse`, `syke`, `lava` or `aamu`). All full songs play on KJR
in order. Genre stations start with the latest addition. Kaiku uses the separate loop. Audio loads only when tuned in.

## Graphics settings

Open **Graphics** on the start page, press **Esc** or **F1** in play, or use **More → Graphics** on touch screens.
The settings dialog pauses the game. Existing menus keep their own Esc action. Selecting a preset resets its draw distance
and render scale. The displayed frame rate and render size describe the current picture before changes.
**Apply and reload** saves the choice in this browser and rebuilds the scene. The reload keeps your position or drone view,
time, season and weather. It ends rides and jobs and returns indoor players to the entrance.

`src/graphics.js` resolves preferences and budgets. `src/quality.js` reads them once, before the game allocates textures,
shadows and meshes. `src/distance.js` supplies the ranges shared by the centre and outer districts. Explicit query presets
ignore saved custom settings. When browser storage is blocked the reload carries the selection in the URL.

## Addresses for testing

Join them with `&` after `?`:

| | |
| --- | --- |
| `auto` | starts without the start page |
| `ride=bike`, `ride=motorcycle` | preselect a vehicle on the start page |
| `x=…&z=…&yaw=…&pitch=…` | where, and which way (radians, to the left) |
| `view=1&x=30&z=198&y=144&yaw=.04&pitch=-.42&roll=0&fov=60` | Start in the drone with a saved lens and camera pose |
| `h=14` | time of day |
| `w=0` | weather, 0 is clear |
| `winter` | snow |
| `fixed` | weather and time stay |
| `q=auto`, `q=low`, `q=medium`, `q=high`, `q=ultra` | Start from a preset for this visit. Auto starts touch devices on Low and other devices on High. Ultra enables cinematic distances and 64-sample ambient occlusion. |
| `distance=standard`, `distance=extended`, `distance=cinematic` | Override the preset's draw distance. Low always retains its smaller mobile budgets. |
| `scale=adaptive`, `scale=100`, `scale=75`, `scale=50` | Adapt resolution to frame time, or hold it at a percentage of the output resolution (up to twice the CSS size). |
| `q=high&distance=cinematic` | Longer draw distances for filming. Costs more GPU time and memory. |
| `grain=mixed` | Default on high quality. Keeps scanned setts, red clinker, snow, trampled snow and slush alongside generated materials. Low quality falls back to `grain=full`. |
| `grain=full` | Previous high-quality default. Replaces red brick, asphalt and granite and keeps the remaining scans. |
| `grain=all`, `grain=0` | All generated surfaces or original scans |
| `edit` | the panel for contributors |

The game is ready when `window.G` exists and `#go` is shown. `G` holds all systems, for the console and for tests.

### Recording a drone shot

Use `auto&view=1&fixed&q=high&distance=cinematic` with the starting pose. Choose the render size before recording.
For a short glide, call `G.distance.lock(midpoint)` with a world-space `THREE.Vector3` near the middle of the path.
The first frame sets the direction of the shadow map. Perspective, reflections and frustum culling still follow the eye.
For a long flight leave the camera unlocked. The lock releases on `G.distance.lock(null)`, on leaving drone mode
or once the eye is more than 96 m from the midpoint.

The start button appears before the full city has loaded. Keep rendering with positive elapsed time so that
uploads, kerb construction and texture fades can finish. At the final resolution, check for several consecutive
frames with `G.kerbs.idle`, `G.W.maps.idle`, `G.land.idle`, `G.trees3d.idle`, `G.props3d.idle`, `G.facades.idle`
and an empty upload queue (`G.uploads === 0`). Check the asset states as well. A failed layer can be idle.
Wait for `G.roofs.state === 'ready'` and, for a close tram pass, `G.crowd.cabin.state === 'ready'`.
Watch for missing images in `G.facades.stats().unavailable`. Repeat the checks after moving to a new shot.

## Files that programs wrote

`.prettierignore` lists the modules that are data. They, and nearly everything in `public/`, came from programs that read
OpenStreetMap, laser scans, registers and photographs. Those programs and their 57 GB of input are not in this repository, so
comments that name `tools/acquire/…` or `tools/build_world.py` point at files you do not have. The results can be used and
corrected, but not made again from here.

### Repeating the street checks

Run these from the repository root. The geometry audits, outer shop alignment and shop street audit use the shipped files.
For the other two, set `RAW` to the external **tools** directory of the original Tampere build. Keep the input files out of Git.

```sh
node tools/audit-paint.mjs
node tools/audit-kerbs.mjs
node tools/audit-banks.mjs
node tools/storefronts.mjs "$RAW/raw/osm.json"
node tools/outer-fronts.mjs
node tools/shopstreets.mjs > /tmp/tampere-signs.json
python3 tools/road_profiles.py "$RAW/raw2/outer/mid/terrain"
python3 -B -m unittest discover -s tests -p '*_test.py'
```

- **Kerb fit.** The audit compares the original and fitted surfaces of 1.2 m test strips along mapped road
  edges. It reports strips with a height difference above 15 mm at any sampled triangle centre. This is a
  repeatable test of the fitting algorithm. Some strips have no kerb in play, and the actual kerbs follow
  surface boundaries that can differ from the mapped road widths.
- **Lake banks.** The bank audit inspects flat centre decks for long edges where the ground rises above
  the deck at both ends but drops below lake level between them. The output gives world coordinates for
  inspection. A bridge over a channel can fit the same pattern. Check the original elevations and the deck
  geometry before changing paths, terrain or collision.
- **Road paint.** `src/markfit.js` splits paint at the edges of the terrain triangles. The audit compares both versions
  against the terrain at the same triangle centres, before the drawing offset. It counts eligible centre markings.
  Decks, missing tiles and live buffer overflow keep the older instanced path. Kerbs and wheel lift use the same
  end taper in `src/kerbends.js` where a suburban pavement stops.
- **Shopfronts.** The centre tool writes `public/data/storefronts.json` from OpenStreetMap nodes and the current wall,
  road and terrain files. Rerun it after rebuilding those files because wall and sign indices can change. Each
  `id` is an OSM node. The extract supplies names, points and trades. The nearest plausible street-facing unit,
  window dimensions and appearance are inferred. Inspect the result at street level. The outer tool checks reviewed
  signs against the actual supporting wall, which can be in another tile. Use `--write` to apply its proposed alignment.
  The shop street audit lists remaining generic boards and their nearest unobstructed street in front, if any.
  The label is a placeholder and the street is a hint for fieldwork. Neither identifies a real business.
- **Road heights.** The Python tool and its tests need NumPy and Pillow with WebP support. It compares the 4 m
  mesh with the 1 m terrain product at mapped carriageway samples. It skips tiles with decks, existing repairs
  and lake beds, protects seams, water and buildings, and rejects fits that introduce large local errors.
  Review the measurements on the affected samples, then add `--write` to regenerate `public/outer/road-profiles.json`.
  The tile worker checks the original heights before applying the changes to rendering and physics. The reported
  error measures agreement with the source model. Independent survey points are needed to measure accuracy on site.
