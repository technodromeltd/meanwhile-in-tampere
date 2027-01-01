# The small games

Five short games wait in the city. Nobody has to play them: a yellow ring lies at the place, one line of text says once that
something is there, and **E** opens a card that **Esc** puts away. The map (**M**) lists them with the stars won so far.
`?moment=<id>` opens the city beside one of them with its card.

| Folder in `src/moments` | What one does |
| --- | --- |
| `bus` | A short round from Keskustori: timetable, stops, doors, and cargo that only survives a smooth ride |
| `trout` | Casting in Tammerkoski, a bite, the tension of the line |
| `sauna` | Steam at Kuuma by the harbour, then the cold lake |
| `kyykka` | The old throwing game, played with students |
| `penalty` | One shot after another at the goalkeeper in Nokia Arena |

## Rules for all of them

- Two to four minutes. The first 20 seconds teach the game by letting one do it.
- Something good happens early. A mistake costs points, never the game, and there is no screen that says one has lost.
- At most three controls. What matters is seen and heard in the world first, the strip at the top only confirms it.
- The end names up to three reasons for the stars. Three stars should take a few tries.
- It must work in summer and winter, by day and at night, or say in `open` when it is closed.
- Nothing of it stays behind: `end` puts the player, the camera, vehicles and the scene back in order.

## The parts

`index.js` runs them, `panel.js` and `moments.css` draw the words, `score.js` has pay and best results, `list.js` the order.

**`<id>/card.js`** is always loaded, so it is small and imports nothing heavy. `export default`:
`id`, `name`, `place`, `x`, `z` (the ring), `r` (how near, metres), `time` (`'3 minutes'`), `offer` (follows the key E: "take the rod"),
`hint` (the line that tells of it), `goal` (one or two sentences), `controls` (`[[key, text]]`, at most four), `load: () => import('./game.js')`.
Optional: `stand: [x, z]` and `yaw` (where the map and `?moment` put the player), `open(S)` (false: closed now), `moving: true` (the player
really drives or walks; the usual camera, minimap and speed stay), `keys: ['KeyV']` (usual keys that keep working),
`late: true` (fetch only when it is opened), `at(ctx)` (true where it is offered, in place of the ring; with
`ring: true` the ring stays too, for where `at` returns nothing) and `tell(ctx)`.

**`<id>/game.js`** has `export async function make(ctx, fx, speech)`. It may load models and returns:

| | |
| --- | --- |
| `begin(again)` | everything to the start. The screen is dark; it may be async. Called again for every new try |
| `update(dt)` | one picture of play. Not called while paused |
| `end(why)` | put all in order. `why`: `done`, `left`, `travel`, `again`, `error` |
| `camera(camera, dt)` | optional: set position, rotation and fov. Return `false` for the usual camera |
| `draw()` | optional: called just before every picture. A game can draw another view first (the window of the sauna) and then move the camera |
| `look(x, y)` | optional: mouse movement in pixels |
| `key(code)` | optional: `true` when the key was used. Space comes through `act` |
| `idle(dt, d)` | optional: called in every picture within 220 m while it is not played, also behind its start card, `d` is the distance: props at the place, people |

`ctx` has the systems of `main.js` (`S`, `W`, `K`, `M`, `scene`, `camera`, `renderer`, `sound`, `toast`, `solids`, `traffic`, `people`, `crowd`,
`transport`, `hall`, `dv`, `solid`, `exitTo`, `props3d`, `tp`, `input`) and:

- `act`: `hold`, `tap`, `up` (Space, mouse button, A on a controller, the round button on a phone), `x`, `y` (A/D, W/S, arrows, stick; -1..1, up is +1)
- `ui.say(title, line)`, `ui.bar(id, label, value 0..1, { from, to, tone })`, `ui.flash(word, 'good' | 'bad')`, `ui.keys([[key, text]])`, `ui.stage` (an
  empty layer for what only this game draws)
- `goal(x, z, word)`: the yellow point on both maps. `freeze = true`: the vehicle stands still
- `finish({ stars, lines, score })`: the end. Whoever touched no key gets no pay. `tr(english, finnish)`: every text in both languages

If a game has to move the player with `tp`, set `S.moments.own = true` before and `false` after.
Rules, points and physics go into a file of their own without three.js or the browser, with tests in `tests/`.

## Spoken lines

Use `phrase(en, fi)` from `src/moments/phrases.js` for spoken text and `tr(en, fi)` for controls.
Call `speech.say(voice, text, { speaker, label })` to play a line and show it if the player enabled subtitles.
Subtitles start off. Keep prompts and scores visible independently. Use a stable speaker ID when several
people share one voice. Different people can speak together and each person's lines play in order.
The optional `duration` callback receives seconds of playback. Use `position` for world coordinates or `output` for
a room with its own acoustics. Pause, exit and restart retire any pending or playing clip.

Include the speaker and phrase in `tools/moment-voices.js`. F5 handles the bus radio and arena announcements.
Run `uv run --python 3.12 --with supertonic==1.3.1 tools/moment_voices.py` with FFmpeg and the Supertonic 3 model
installed locally. The generator skips existing pairs. Both languages use the same Finnish audio. English caption
edits leave the clip ID unchanged. Run `node --test tests/moment-dialogue.test.js` to check the catalog and codecs.

The development server can play private Kaiku takes on localhost. The selection in
`~/.cache/meanwhile-in-tampere/kaiku/active.json` maps clip names to take IDs. Keep this cache outside the project.
The built game plays the published Kaiku and Supertonic files in `public/photo/dialogue/sound`.
The corresponding `credits.json` records which engine made each file. A local selection only affects
preview playback. To publish a take, replace both the MP3 and Ogg for the same line and update
their credit entries. Keep the references, job details and source WAVs private.

## What breaks in the bus

`src/moments/bus/` reckons the saloon with its own small physics, in the axes of the bus and 200 times a second:

- `physics.js`: bodies made of a few balls each, friction, strings, sleep. It knows nothing about the game.
- `saloon.js`: walls, seats, poles and windows, and the street outside.
- `cargo.js`: every load with its weight, price, the knock that breaks it and what comes out of it. A new load starts here,
  gets a look in `stuff.js` and an owner with four lines in `cast.js`.
- `body.js`, `rag.js`: passengers who fall, and how they get up again. Nobody is ever hurt.
- `mayhem.js`: puts it together. `game.js` adds words, sounds, slow motion and the bill.

`tests/moment-bus-physics.test.js` checks that loads stand by themselves and survive soft braking.
