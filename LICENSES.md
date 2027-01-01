# Licences

| What | Licence |
| --- | --- |
| Code: `src`, `tools`, `tests`, `index.html` | [MIT](LICENSE) |
| Laikunlava | “Nainen joka hukkui Tammerkoskeen” in `public/laikunlava.mp3` is a supplied recording, excluded from the code licence. The dedicated performer in `public/photo/models/people/laikunlava.glb` derives from Microsoft Rocketbox Female Adult 11 (MIT, credited with the other people). It retains the full facial rig and mouth interior. The sculpt and skin atlas use the fictional singer portrait generated for this project with OpenAI ImageGen. The high bun, separate lashes, hair strands and studs were modelled for this character. The facial animation in `src/laikkuFace.bin` was timed to the supplied vocal. The seated clip comes from the existing motion assets. |
| Ice skating in `src/skate` | “Pyykkipojan polkka” by Tampere Simulator was supplied by its creator for the café. The Ogg recording and MP3 conversion are excluded from the code licence. The blade and fire sound effects in `edges.mp3` and `birch.mp3` were generated for the project with OpenAI Sound. The skater and singers use the existing credited people models. |
| Café materials in `src/skate/materials` | [Poly Haven CC0](https://polyhaven.com/license) colour and OpenGL normal maps converted to WebP. [Rough Linen](https://polyhaven.com/a/rough_linen) and [Wool Boucle](https://polyhaven.com/a/wool_boucle) by colormass and Rico Cilliers, [Rough Wood](https://polyhaven.com/a/rough_wood) by Rob Tuytel and [Wood Table Worn](https://polyhaven.com/a/wood_table_worn) by Dimitrios Savva and Rico Cilliers. |
| Map data in `public/data`, `public/outer`, `public/map` and the lists in `public/photo` | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © OpenStreetMap contributors, with data of the National Land Survey of Finland, the City of Tampere and others |
| Pictures of house fronts in `public/photo/facades` | CC BY-SA, version 3.0 or 4.0 like the photograph each was made from |
| Other pictures, models and sounds in `public/photo` | Each its own: CC0, CC BY, MIT, public domain or made for this project |
| Music in `public/radio` | Original songs made for this game with ACE Music V1 Flash. The MIT licence for code excludes these recordings. The song list is in `src/radio.json` and the in-game credits. |
| Details in `community` | As written in each `detail.json` |

`public/credits.json` names every author, source and change, and the game shows it under Credits. The full record is
`credits.json` in every folder of `public/photo` and in `public/data`. `npm run credits` builds the list again.

If you publish a changed copy, keep the credits, and share changed map data under the ODbL and changed house fronts under
the same CC BY-SA licence.

Names, logos and designs of companies, teams, vehicles and buildings belong to their owners. They are shown because they are
part of the city, and no licence here covers them.

## Finnish speech

The game uses Kaiku (Zonos 3 Mini) and [Supertonic 3](https://huggingface.co/Supertone/supertonic-3)
to voice original Finnish dialogue. Supertonic F5 reads the rail, arena and bus announcements.
The inventories in `public/photo/tramride/credits.json` and `public/photo/dialogue/credits.json`
identify the engine for each clip. The [Supertonic model licence](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE)
includes use restrictions covering its output. Only rendered game audio is distributed.
The voice references, model weights and generation settings stay outside the game.
