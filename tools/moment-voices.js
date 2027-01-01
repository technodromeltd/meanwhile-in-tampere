import { clip } from '../src/moments/phrases.js'
import { CAST as cast, GREETINGS, STORY, SEASON, SAY, SOAK, DIP, DRY } from '../src/moments/sauna/lines.js'

import { CALLS } from '../src/moments/penalty/talk.js'
import { WILD, HOME, OLD } from '../src/moments/trout/lines.js'
import { L, CAST } from '../src/moments/kyykka/lines.js'
import { RADIO, PASSENGERS } from '../src/moments/bus/cast.js'
import { pathToFileURL } from 'node:url'

const takes = new Map()
function add(game, voice, text, loud = false) {
  const { name, fi } = clip(game, voice, text)
  if (takes.has(name) && takes.get(name).fi !== fi) throw Error('Duplicate id ' + name)
  takes.set(name, { name, fi, loud: !!loud })
}
function sauna(entries) {
  for (const e of entries) {
    if (Array.isArray(e[0])) sauna(e)
    else add('sauna', cast[e[0]], e[1], e[2])
  }
}
sauna(GREETINGS)
for (const part of STORY) {
  sauna(part.parts)
  sauna([['quiet', part.word]])
}
sauna(Object.values(SEASON))
sauna(Object.values(SAY))
sauna(Object.values(SOAK))
sauna(Object.values(DIP))
sauna([['quiet', DRY]])

const kinds = [
  'welcome many strike over short none theirsGood theirsBad',
  'duel dare pappi dared coward won even lost tailIn over short none theirsGood theirsBad',
  'some one tailOut',
  'hold lob slip ring help tailOut'
]
for (const [i, list] of kinds.entries())
  for (const kind of list.split(' ')) for (const text of L[kind]) add('kyykka', CAST[i], text)
for (const text of [WILD, ...HOME, ...OLD]) add('trout', 'M1', text)
for (const text of CALLS) add('penalty', 'F5', text)
for (const text of Object.values(RADIO)) add('bus', 'F5', text)
for (const text of PASSENGERS) for (const voice of ['M3', 'F2']) add('bus', voice, text)
export const recordings = [...takes.values()]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(recordings))
