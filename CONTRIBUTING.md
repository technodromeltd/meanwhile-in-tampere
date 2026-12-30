# Contributing

Everybody can add to the map, by hand or with an AI agent. The game itself, how one moves, drives, climbs and crashes, stays
as it is unless a change was agreed first.

## What is welcome

| Kind | What it may touch | How it gets in |
| --- | --- | --- |
| **Detail** | one folder `community/<name>/` | Automatic checks, then one look at the pictures |
| **Documentation** | `docs/`, `README.md`, `CONTRIBUTING.md` | One review |
| **Game** | everything else, also `AGENTS.md` and the licences | An issue first. A maintainer adds the label `core-approved` and reviews the code |

Good details: a kiosk, a statue, a playground, a mural you painted, benches where they really stand, a better version of a
small building. One detail in one pull request.

Not accepted: made-up buildings in real places, adverts, political messages, insults, private people, the insides of homes,
or anything copied from a game, a shop of 3D models or a closed map service.

## Rules for a pull request

1. **Two pictures.** `before.jpg` and `after.jpg` show the same place at the same moment, without and with your detail. The
   tool takes them: `npm run detail -- pictures <name>`. Pictures taken by hand are refused.
2. **It is true.** `sources` says how you know what stands there.
3. **You may share it.** Your own work goes under CC0, CC BY 4.0 or CC BY-SA 4.0. Everything you used from others has an
   open licence and is named in `sources`. It then appears under Credits in the game by itself.
4. **Nobody is blocked.** Nothing on streets, tracks or paths, and nothing through things that stand there.
5. **It is light.** At most 60,000 triangles, 24 draw calls and 4 MB. Smaller is better.
6. **You looked.** You, a person, have seen both pictures, also when an agent made everything else.

Changes of the game need pictures too: the centre, a suburb and the lake, before and after, and a sentence on how you tested
moving about.

## What the checks do

- `scope` compares the list of changed files with the table above. It runs the rules of the main branch, so a pull request
  cannot change them.
- `check` reads every detail, and runs the tests, the formatting and the build.
- `check.json` ties the pictures to the detail: when one of them changes, the pictures must be taken again. It is made on
  your computer, so the person who reviews still looks.

## Changing somebody else's detail

Ask its author in an issue. If there is no answer in two weeks, a maintainer can decide.

[The code of conduct](CODE_OF_CONDUCT.md) applies everywhere in this project.
