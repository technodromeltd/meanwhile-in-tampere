# Meanwhile in Tampere

The city of Tampere, Finland, in the browser: walk, drive, sail, ride the tram, climb the roofs. Built with three.js from
open map data, laser scans and photographs, mostly by AI agents.

![Keskustori and the centre](docs/pictures/centre.jpg)

**You can add to the map.** Pick a place you know, describe a detail in one small file, and send a pull request with a
picture from before and after. No game code is needed, and an AI agent can do the work: point it at [AGENTS.md](AGENTS.md).

## Play it on your computer

Node 20.19 or newer, and Chrome or Edge on a laptop or PC with a real graphics chip.

```bash
npm install
npm run dev
```

Then open <http://localhost:5199>. The repository is large (about 0.8 GB), because the whole city is in it.

## Explore by drone

[Fly over the rapids](https://meanwhile-in-tampere.pages.dev/?view=1&x=30&z=198&y=144&yaw=.04&pitch=-.42&fov=60&h=19.7) or
choose **Camera drone** on the start page. Press **F** on foot to take off and **F** again to get out where the drone is, on the street or on a roof. **B** changes to another vehicle at any time, also while moving. On a controller use
**LB** or **L1**. On a phone use **More → Drone** and **Return**.

| Camera drone | Keyboard and mouse | Controller | Touch |
| --- | --- | --- | --- |
| Fly and aim | WASD and mouse | Left and right sticks | Left stick and right drag |
| Height | Space / C | Right and left triggers | Up / Down |
| Zoom | Wheel or + / − | D-pad up / down | More → Zoom + / − |
| Look down or level | Z | A or ✕ | More → Look down / Level |
| Lock the flight direction | X | Y or △ | More → Lock course |
| Switch to FPV or recover | V | X or □ | FPV / Camera |

For a tracking shot, line up with a street, lock the course and fly forward while panning sideways. Release the controls
to hover. Press **Y** to copy a link with the view, time, weather and season. People and traffic move independently for
each visitor. **P** opens photo mode, where **Enter** saves a picture. On touch use **More → Copy view link**.

**Manual FPV** has a fixed wide lens on a simulated quad. Pitch forward a little to bring the horizon into view.
W / S pitch, A / D roll, Q / E yaw, Space adds thrust, C cuts it, and Shift raises the rates and power. Adjust the camera
mount with the wheel. The touch and controller sticks use Mode 2. Left controls throttle and yaw, right controls pitch
and roll. Centring the sticks holds the tilt. Add thrust to stay up in a bank and leave room to brake after a dive.

## Street life

Press **E** or tap **Use** near a walker to wave, greet a dog or look down near birds to feed them. Try Keskustori or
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
