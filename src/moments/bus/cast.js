import { phrase } from '../phrases.js'
import { tr } from '../../words.js'

// Who rides today and what they have to say. Nothing of three.js here: tests/moment-bus.test.js.
// Every passenger has a stop to get in and one to get out; the small stories run over the stops between them and end at the front door.
// Stops: 0 Keskustori, 1 Hämeensilta, 2 Koskipuisto, 3 Theatre, 4 Keskustori again. on: -1 sits in the bus already.
export const PASSENGERS = new Set()
function L(en, fi) {
  const text = phrase(en, fi)
  PASSENGERS.add(text)
  return text
}
export const WAIT = L('Wait!', 'Oota!')
export const RADIO = {
  hello: phrase(
    'Traffic office: thank you. Open the doors, they have waited long enough.',
    'Liikennetoimisto: kiitos kun tulit. Avaa ovet, siellä on jo odoteltu.'
  ),
  go: phrase(
    'Traffic office: just follow the arrows. Hämeensilta first.',
    'Liikennetoimisto: nuolia pitkin vaan. Hämeensilta on eka.'
  ),
  relief: phrase(
    'Traffic office: the next driver is here. Thank you, we take it from here.',
    'Liikennetoimisto: seuraava kuski pääsi paikalle. Kiitos, me jatketaan tästä.'
  ),
  wait: phrase('Somebody is still at the door.', 'Ovella on vielä väkeä.'),
  shut: phrase('The doors stay shut until the bus stands.', 'Ovet aukeaa vasta, kun bussi seisoo.')
}
// kind: what one carries and how one sits. Each list has one way to say it per round
export const STORY = {
  flowers: {
    on: 0,
    off: 3,
    prop: 'bouquet',
    board: [
      L('Hi. Are these too much? The flowers?', 'Moi. Onko nää liikaa? Nää kukat?'),
      L('Hi. One ticket. And what do you say on a first date?', 'Moi. Yks lippu. Ja mitä ekoilla treffeillä sanotaan?')
    ],
    beats: [
      [
        2,
        0.5,
        L(
          'First date. At the Theatre stop. Not nervous at all.',
          'Ekat treffit. Teatterin pysäkillä. Ei jännitä yhtään.'
        )
      ],
      [2, 0.66, L('Your paper is rustling.', 'Sun paperi rapisee.'), 'other'],
      [3, 0.8, L('They will come. Won’t they?', 'Kyllä se tulee. Eiks tuu?')],
      [3, 0.87, L('With flowers like that? Everybody comes.', 'Noilla kukilla? Kaikki tulee.'), 'other']
    ],
    good: L('There they are. Wish me luck. Thank you!', 'Tuolla se on. Toivota onnee. Kiitti!'),
    bad: L(
      'They are still there. The flowers lie a bit flat. Thanks.',
      'Siellä se vielä on. Kukat meni vähän lyttyyn. Kiitti.'
    ),
    late: [L('You came!', 'Sää tulit!'), L('The bus came.', 'Bussi tuli.')]
  },
  fan: {
    on: 0,
    off: 3,
    prop: 'scarf',
    board: [
      L('Evening! We lost. But beautifully.', 'Moro! Me hävittiin. Mutta komeesti.'),
      L('Hello! Won one in a row!', 'Moro! Yks voitto putkeen!')
    ],
    beats: [
      [
        2,
        0.5,
        L('It is a long season. I said so last year as well.', 'Kausi on pitkä. Niin mää sanoin viimekin vuonna.')
      ],
      [3, 0.8, L('The next one we win. I can feel it in my knee.', 'Ens peli voitetaan. Mää tunnen sen polvessa.')],
      [3, 0.87, L('That knee has been wrong since spring.', 'Toi polvi on ollu väärässä keväästä asti.'), 'other']
    ],
    good: L('Smooth as fresh ice. Thanks!', 'Kulki ku vasta jäädytetty jää. Kiitti!'),
    bad: L('More tackles than in the game. Thanks.', 'Enemmän taklauksia ku pelissä. Kiitti.')
  },
  guitar: {
    on: 0,
    off: 4,
    prop: 'guitar',
    board: [
      L('Hi. The guitar rides free, right?', 'Moi. Kitaralle ei tartte omaa lippua, eihän?'),
      L('Hi. I have a gig. Nobody else knows yet.', 'Moi. Mulla on keikka. Kukaan muu ei tiiä vielä.')
    ],
    beats: [],
    play: L('It runs so smoothly, I will play a little.', 'Tää kulkee niin tasasesti, että mää soitan vähän.'),
    twang: L('That chord was not in the song.', 'Toi sointu ei kuulunu biisiin.'),
    good: L('My best gig. Nobody could leave. Thanks!', 'Paras keikka ikinä. Kukaan ei päässy pois. Kiitti!'),
    bad: L('Out of tune again. So am I. Thanks.', 'Kitara on epävireessä. Niin määkin. Kiitti.')
  },
  cake: {
    on: 1,
    off: 4,
    prop: 'cake',
    board: [
      L('A cream cake. Let us keep it level, shall we?', 'Täytekakku. Pidetään se vaakasuorassa, jooko.'),
      L('Three hours of icing. No pressure.', 'Kolme tuntia kuorrutusta. Ei mitään paineita.')
    ],
    beats: [[3, 0.45, L('The candles still stand.', 'Kynttilät on vielä pystyssä.')]],
    jolt: L('The cake!', 'Kakku!'),
    good: L('The cake made it. You are an artist.', 'Kakku selvis. Sää oot taiteilija.'),
    bad: L('It is an upside-down cake now. Thanks anyway.', 'Siitä tuli nyt käännetty kakku. Kiitti kuitenkin.')
  },
  worker: {
    on: -1,
    off: 2,
    prop: 'lunch',
    asleep: true,
    board: [],
    beats: [[1, 0.45, L('Night shift. Wake me up at Koskipuisto.', 'Yövuorosta. Herättäkää mut Koskipuistossa.')]],
    good: L('Hm? Already? Slept like a log. Thanks.', 'Häh? Joko? Nukuin ku tukki. Kiitti.'),
    bad: L('I am awake. Three times over. Thanks.', 'Hereillä ollaan. Kolmatta kertaa. Kiitti.')
  },
  old: {
    on: 2,
    off: 4,
    prop: 'cane',
    old: true,
    board: [L('Good day. First I sit down, then we go.', 'Päivää. Ensin mää istun, sitten mennään.')],
    beats: [
      [
        3,
        0.3,
        {
          soft: L('You brake nicely. My husband never learned it.', 'Sää jarrutat nätisti. Mun mies ei oppinu ikinä.'),
          hard: L('My husband drove like this. We walked a lot.', 'Mun mies ajo samalla lailla. Me käveltiin paljon.')
        }
      ]
    ],
    good: L('Nicely driven. Say hello to your mother.', 'Nätisti ajettu. Sano äidilles terveisiä.'),
    bad: L('Well. We are all alive. Thank you.', 'No. Hengissä ollaan. Kiitos.')
  }
}
const RUNNERS = [
  {
    in: L('Huh… huh… thank you. You saved my day.', 'Huh… huh… kiitos. Pelastit mun päivän.'),
    beat: L('My shift starts at six. I will make it after all.', 'Vuoro alkaa kuudelta. Mää ehdin sittenki.'),
    out: L('I never ran so well. Thank you!', 'En oo ikinä juossu noin hyvin. Kiitos!')
  },
  {
    in: L('Huh… the rings… are in my pocket. Thank you.', 'Huh… sormukset… on mun taskussa. Kiitos.'),
    beat: L('They cannot start without me. Well, they could.', 'Ne ei voi alottaa ilman mua. Tai no, voi.'),
    out: L('You are invited to the coffee. Thank you!', 'Tuu kahville jos ehdit. Kiitos!')
  },
  {
    in: L('Huh… that was… the last bus today… I thought.', 'Huh… mää luulin… että se meni jo.'),
    beat: L(
      'I ran for the bus and the bus waited. Who believes it?',
      'Juoksin bussiin ja bussi odotti. Kuka tätä uskoo?'
    ),
    out: L('I shall tell everybody. Thank you!', 'Tästä mää kerron kaikille. Kiitos!')
  }
]
// what is said of the ride itself; the line of the day for those without a story
export const SAYS = {
  brake: [
    L('Anybody seen a lid roll past?', 'Näkikö kukaan semmosta kantta?'),
    L('In a hurry, are we?', 'Tuliko kiire?'),
    L('Some of us are standing here.', 'Täällä seistään, ihan vaan tiedoks.'),
    L('I had coffee a moment ago. Now my coat has it.', 'Äsken oli kahvi kupissa, nyt se on takissa.'),
    L('Oops.', 'Hups.')
  ],
  side: [
    L('My shopping’s in the aisle now.', 'Ny on ostokset käytävällä.'),
    L('That was a corner, not a slalom.', 'Se oli mutka eikä pujottelurata.'),
    L('Hold on to the pole!', 'Tangosta kiinni!'),
    L('I was going to sit on my own seat.', 'Aioin kyllä istua omalla paikallani.')
  ],
  start: [
    L('My hat’s on the back seat now.', 'Mun pipo on ny takapenkillä.'),
    L('It does pull well, this one.', 'Lähteehän tää.'),
    L('I will find a seat at the back, then.', 'No, löytyihän se paikka sieltä takaa.')
  ],
  hit: [
    L('Did we need that mirror?', 'Oliko toi peili tarpeellinen?'),
    L('What was that?', 'Mikäs se oli?'),
    L('Perhaps I walk the rest.', 'Taidan kävellä loput.'),
    L('I hope that was not ours.', 'Toivottavasti toi ei ollu meidän.')
  ],
  behind: [
    L('What’s happening back there?', 'Mitä siä takana tapahtuu?'),
    L('Who is pushing back there?', 'Kuka siellä takana tuuppii?')
  ],
  old: [
    L('I nearly sat on that chap.', 'Meinasin istua ton herran syliin.'),
    L('Oh my, I was still standing.', 'Hohhoijaa, mää vielä seisoin.')
  ],
  seated: [L('All set. Off we go!', 'Nyt istutaan. Menoks vaan!'), L('There. Now we can go.', 'Noin. Nyt saa mennä.')],
  left: [
    L('They were waving both hands.', 'Se heilutti kummallaki kädellä.'),
    L('Somebody is still standing there.', 'Sinne se jäi seisoon.'),
    L('We could have waited.', 'Ois sitä voinu oottaa.')
  ],
  saved: [
    L('You made their day.', 'Sää pelastit sen päivän.'),
    L('Well waited!', 'Hyvin odotettu!'),
    L('Now that is a driver.', 'Siinä vasta kuski.'),
    L(
      'Two people clap. In Tampere that is a standing ovation.',
      'Kaksi taputtaa. Tampereella se on raivoisat suosionosoitukset.'
    )
  ],
  missed: [
    L('I pressed the button before the bridge.', 'Mää painoin nappia jo ennen siltaa.'),
    L('Can I get off at the next one then?', 'Pääsenks mää sit seuraavalla pois?'),
    L('That was my stop.', 'Toi oli muuten mun pysäkki.')
  ],
  stand: [
    L('Easy, I’ve only got one hand free.', 'Varovasti, mulla on vaan yks käsi vapaana.'),
    L('Everybody gets up already. One more corner, nice and slow.', 'Kaikki nousee jo. Viimeinen mutka nätisti.')
  ],
  hello: [
    L('There’s room for one more, right?', 'Vieläkö yks mahtuu?'),
    L('Hang on, my pass is in here somewhere.', 'Hetki, kyllä se kortti täällä on.'),
    L('Afternoon! Does this go over the bridge?', 'Päivää! Meneekö tää sillan yli?'),
    L('Hi!', 'Moi!'),
    L('Morning. Or whatever it is.', 'Huomenta. Tai mitä nyt onkaan.'),
    L('Hello, one for the centre.', 'Moro, yks keskustaan.'),
    L('Hey.', 'Terve.')
  ],
  thanks: [
    L('See you on the way home!', 'Paluumatkalla nähdään!'),
    L('Have a good shift!', 'Hyvää työvuoroo!'),
    L('Right on time, cheers!', 'Just ajallaan, kiitoksia!'),
    L('Thanks!', 'Kiitti!'),
    L('Thank you, bye!', 'Kiitos, moikka!'),
    L('Good ride, thanks.', 'Hyvä kyyti, kiitos.'),
    L('Bye bye!', 'Moi moi!'),
    L('Thanks, see you.', 'Kiitti, nähdään.')
  ],
  bridge: [
    L('My dad worked in that mill.', 'Mun isä oli töissä tossa tehtaassa.'),
    L('That’s where I dropped my keys.', 'Just tohon kohtaan multa putos avaimet.'),
    L('You can see the rapids. Every time as fine.', 'Koski näkyy. Joka kerta yhtä komee.'),
    L('I always look at the rapids here. Do not tell anyone.', 'Mää katon aina tästä koskea. Älä kerro kenellekään.'),
    L('New driver? Same bus, though.', 'Uus kuski? Bussi on kyllä sama.')
  ]
}
export const GIFTS = {
  bun: tr('A bun on the dashboard', 'Pulla kojelaudalla'),
  flower: tr('A flower on the dashboard', 'Kukka kojelaudalla'),
  slice: tr('A slice of cake on the dashboard', 'Kakkupala kojelaudalla')
}
// and what the giver says
export const HANDS = {
  bun: L('Thank you, dear. Have a bun.', 'Kiitos kyydistä. Ota sää tästä pulla.'),
  flower: L('I had one flower left. It is yours. Thank you!', 'Mulla jäi yks kukka yli. Se on sun. Kiitos!'),
  slice: L('The cake made it. This piece is yours.', 'Kakku selvis. Tää pala on sun.')
}
/** Who rides in round n (0: the first ever). rnd: 0..1. The first round shows the best of it, later ones mix. */
export function cast(n, rnd = Math.random) {
  const one = (l) => l[Math.floor(rnd() * l.length)],
    v = n < 1 ? 0 : 1,
    kinds =
      n < 1
        ? ['flowers', 'guitar', 'worker', 'old']
        : n === 1
          ? ['fan', 'cake', 'worker', 'old']
          : [one(['flowers', 'fan', 'flowers']), one(['guitar', 'cake']), ...(rnd() < 0.6 ? ['worker'] : []), 'old'],
    who = kinds.map((kind) => ({
      kind,
      ...STORY[kind],
      board: STORY[kind].board[n < 2 ? 0 : Math.floor(rnd() * STORY[kind].board.length)] || ''
    })),
    plain = (on, off, stand) => who.push({ kind: '', on, off, stand, beats: [], board: '', good: '', bad: '' })
  plain(-1, 1)
  plain(0, 4, true)
  if (!kinds.includes('guitar')) plain(0, 2)
  if (!kinds.includes('cake')) plain(1, 3, true)
  plain(1, 4)
  plain(2, 3, true)
  const guest = RUNNERS[n < 3 ? n : Math.floor(rnd() * RUNNERS.length)],
    runner = {
      kind: 'runner',
      on: 3,
      off: 4,
      stand: true,
      beats: [[4, 0.4, guest.beat]],
      board: guest.in,
      good: guest.out,
      bad: guest.out
    }
  // the last one out leaves something on the dashboard
  const gift = kinds.includes('cake') && v && rnd() < 0.6 ? 'slice' : n % 3 === 2 ? 'flower' : 'bun'
  return { n, who, runner, gift }
}
// Each situation gets its own rotation. Boarding chatter cannot reset the next stop's farewell.
const turn = new Map()
export function pick(k) {
  const bank = SAYS[k]
  const i = ((turn.get(k) ?? Math.floor(Math.random() * bank.length)) + 1) % bank.length
  turn.set(k, i)
  return bank[i]
}
export function shuffle(rnd = Math.random) {
  for (const [k, bank] of Object.entries(SAYS)) if (!turn.has(k)) turn.set(k, Math.floor(rnd() * bank.length))
}
