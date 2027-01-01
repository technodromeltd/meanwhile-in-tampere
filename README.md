# Tampere 2027

[**Play Tampere 2027 in your browser**](https://tampere-2027.pages.dev/)

Explore Tampere, Finland, on foot, by car, by boat or by tram. You can even climb the rooftops.
The city was built with three.js from open map data, laser scans and photographs, mostly by AI agents.

**Watch the 48-second trailer.** See laser scans turn into city streets, step inside Tampere Cathedral
and catch the sunset from Näsinneula.

https://github.com/user-attachments/assets/68becefc-52a5-4e15-aeee-2720bf41e11b

**You can add to the map.** Pick a place you know, describe a detail in one small file, and send a pull request with a
picture from before and after. No game code is needed, and an AI agent can do the work: point it at [AGENTS.md](AGENTS.md).

## Play on your phone

Turn your phone sideways and tap **Fly over Keskustori**. The game requests full screen and starts in a drone above the square.
Drag on the left to fly and on the right to look around. Tap the minimap to travel, or open **Menu** to pick a place,
choose a vehicle, land on foot or change graphics settings.

## Language and conversations

Choose **FIN** or **ENG** on the start screen. The first visit uses your browser language. The game remembers your selection.
During play use **I** (outside the detail editor) or **Menu → FIN / ENG** on touchscreens.
Approach a pedestrian on foot, face them and press **E** when prompted. Use **1–3** or tap a reply.
The voices stay in Finnish. Optional subtitles follow the selected language. Turn them on from the start screen, graphics settings or a minigame pause menu.

The game ships with recorded Kaiku and Supertonic 3 lines. To regenerate Supertonic street speech and announcements, run
`uv run --python 3.12 --with supertonic==1.3.1 tools/voices.py` with FFmpeg on the path.
The script preserves published Kaiku takes and also accepts clip names, for example `F2_hi n_keskustori`. See [the voice credits](LICENSES.md#finnish-speech).

## Play it on your computer

Node 20.19 or newer, and Chrome or Edge on a laptop or PC with a real graphics chip.

```bash
npm install
npm run dev
```

Then open <http://localhost:5199>. The repository is large (about 0.8 GB), because the whole city is in it.

## Skate across Näsijärvi

Choose [**Lake skating**](https://tampere-2027.pages.dev/?skate) (Retkiluistelu) as the starting place or open the map in winter and pick
**Särkänniemi · Lake skating**. Walking to the red hut on the ice below Näsinneula also works. Press **E**
at the counter. Hold **A** to push off the right leg and glide left. Switch to **D** as the light reaches it.
Alternate long strokes, about 1.3 seconds apart. Six good switches bring company. **Space** brakes,
**V** looks back and **U** hides the display. Touch the two edges on a phone or use both shoulder buttons on a controller.

The 1.5 km trail ends at Siilinkarin Kotakahvila. Press **P** at the door to buy a €2.50 ticket from your wallet.
It includes the quartet, coffee and a munkki. The wallet starts at €5 and deliveries in town (**J**) earn more. Use **E** to serve, eat and drink. **C** changes seats,
**V** brings you closer to the quartet singing **Pyykkipojan polkka**, and dragging or using the arrows
turns your head. The singing follows the performers. You can play your own local audio at the stage.
Step outside and use **E** near the entrance to revisit the café on the same ticket while you stay nearby.

Choose **Leave…** or press **Esc** at the café. Confirm **Skate to Särkänniemi** for a timed 3 km round trip
or return the skates immediately. On the ice **Esc** returns the skates directly. Personal bests stay on your device.
The route, admission price and performances are fictional details of the game.

For testing, open the game with `?skate` to start at the rental. **J** skips to the last 65 metres in either
direction. Trips with a skip never set records.

## Explore by drone

[Fly over the rapids](https://tampere-2027.pages.dev/?view=1&x=30&z=198&y=144&yaw=.04&pitch=-.42&fov=60&h=19.7) or
choose **Camera drone** on the start page. Press **F** on foot to take off and **F** again to get out where the drone is, on the street or on a roof. **B** changes to another vehicle at any time, also while moving. On a controller use
**LB** or **L1**. On a phone use **Menu → Drone** and **Menu → Walk**.

| Camera drone | Keyboard and mouse | Controller | Touch |
| --- | --- | --- | --- |
| Fly and aim | WASD and mouse | Left and right sticks | Left stick and right drag |
| Height | Space / C | Right and left triggers | ⌃ / ⌄ |
| Zoom | Wheel or + / − | D-pad up / down | Menu → Camera → Zoom + / − |
| Look down or level | Z | A or ✕ | Menu → Camera → Look down / Level |
| Lock the flight direction | X | Y or △ | Menu → Camera → Lock course |
| Switch to FPV or recover | V | X or □ | Menu → Camera → FPV / Camera |

For a tracking shot, line up with a street, lock the course and fly forward while panning sideways. Release the controls
to hover. Press **Y** to copy a link with the view, time, weather and season. People and traffic move independently for
each visitor. **P** opens photo mode, where **Enter** saves a picture. On touch use **Menu → Camera → Copy view link**.

**Manual FPV** has a fixed wide lens on a simulated quad. Pitch forward a little to bring the horizon into view.
W / S pitch, A / D roll, Q / E yaw, Space adds thrust, C cuts it, and Shift raises the rates and power. Adjust the camera
mount with the wheel. The touch and controller sticks use Mode 2. Left controls throttle and yaw, right controls pitch
and roll. Centring the sticks holds the tilt. Add thrust to stay up in a bank and leave room to brake after a dive.

## Street life

![Keskustori and the centre](docs/pictures/centre.jpg)

Press **E** or tap **Use** near a walker to wave or greet a dog. Try Keskustori or
Laukontori. Look for supporters heading to Nokia Arena from 16:30 to 19:00 and leaving from 21:00 to 22:30. These
are simulated crowds. Ten minutes of play advance the city clock by one hour. **T** and **G** skip an hour.

## Bicycles and motorcycles

Choose **Bicycle** or **Motorcycle** at the start, or press **B** in town to take the nearest one.
Both start in the saddle. Press **V** for the outside view. Use **W** to pedal or open the throttle,
**A / D** to steer and **Space** to brake. Stop and press **E** to park. Walk back and press **E** to ride again.

The bicycle computer shows speed and cadence. Coast into a bend to raise the inside pedal.
The motorcycle shifts automatically. Its display shows the current gear and engine speed.

## Vehicle radio

When driving or at the helm, press **Q**, click the left stick or tap **Radio**. Choose a station with the mouse,
the D-pad or a tap. With the wheel closed, scroll or press **,** or **.** to tune, **−** or **+** to adjust the volume
and **X** to switch power. Open the wheel again to skip to the next song.

| Fictional station | Music |
| --- | --- |
| 88.4 Kahden järven radio | Both volumes in order, 20 songs in just over an hour |
| 94.2 Manse FM | Rock, punk and metal |
| 98.6 Syke FM | Rap, dance, funk and disco |
| 101.6 Radio Lava | Tango, humppa, folk, polka and waltz |
| 104.4 Radio Aamu | Bossa nova, reggae, indie pop, rautalanka and piano ballads |
| 106.8 Kaiku | A continuous instrumental loop of *Pyynikin kaiku* |

Only the selected station loads audio from the game. The other stations keep time while you drive, walk or sail.
Each new visit starts with the radio off and remembers your last station and volume.

## Add a detail

```bash
npm run detail -- new my-bench --at 61.4973,23.7821   # makes community/my-bench/detail.json
npm run detail -- pictures my-bench                   # checks it in the game, takes before.jpg and after.jpg
npm run detail -- pr my-bench                         # prints the text of the pull request
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules, [docs/DETAIL_FORMAT.md](docs/DETAIL_FORMAT.md) every field, and
[community/example-picnic-table](community/example-picnic-table) is a complete example.

## Find your way

| | |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Start here if you are an AI agent |
| [CONTRIBUTING.md](CONTRIBUTING.md) | What is welcome, rules for pull requests |
| [docs/DETAIL_FORMAT.md](docs/DETAIL_FORMAT.md) | The file that describes a detail |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the game is put together |
| [docs/HOSTING.md](docs/HOSTING.md) | Put your own copy on the web |
| [docs/MAINTAINING.md](docs/MAINTAINING.md) | For those who review and release |
| [LICENSES.md](LICENSES.md) | Code, data and pictures have different licences |

## Known gaps

- The first visit downloads about 85 MB before the game starts, and 25 MB more in the first half minute.
- A few footpaths under bridges still have high steps, and the lift tower at the north end of the Santalahdensilta footbridge
  has no door, lift or stairs.
- Woods outside the centre have more trunks near the paths than before, but are still thinner than the real ones.
- Tram stops are announced as text only: recordings with a free licence are welcome.
- The world files are included, but not the programs and the 57 GB of survey data they were made from.

This is a hobby project. It is not connected to the City of Tampere or to any company, team or brand that can be seen in it.

### Mustamakkara at Keskustori

Look for the burgundy **MUSTAMAKKARA** stall by the striped market tents on the square.
On foot, approach the counter and press **E** or tap **Use** to order a €3.50 serving
with lingonberry jam. Your wallet starts with €5 and is saved in this browser. Press **J** to start a delivery. Each successful drop pays €5 plus €1 per full 250 metres of route distance. Delivery pickups are free. The market hall charges the prices shown at each counter.
Walk away with it and use the same control for each bite. **V** switches camera views.
