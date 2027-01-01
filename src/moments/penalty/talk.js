import { tr } from '../../words.js'
import { phrase } from '../phrases.js'

export const CALLS = new Set()
function call(en, fi) {
  const text = phrase(en, fi)
  CALLS.add(text)
  return text
}

// What is said during the contest. The announcer has a few ways to say everything, and does not use the same one twice running.
const said = new Map(),
  one = (key, l) => {
    let i = Math.floor(Math.random() * l.length)
    if (i === said.get(key)) i = (i + 1) % l.length
    said.set(key, i)
    return l[i]
  }
const KEEPER = [
    // he of Tappara, he of Ilves
    call('In goal: quick feet, short temper.', 'Maalilla nopeat jalat ja lyhyt pinna.'),
    call('In goal: two metres of man and his pads.', 'Maalilla kaksi metriä miestä ja patjat päälle.')
  ],
  ORDER = [
    null,
    [
      call('Second shot.', 'Toinen laukaus.'),
      call('Shot two. He knows your face now.', 'Toinen yritys. Nyt hän tuntee naamasi.')
    ],
    [
      call('The third. He is warm now.', 'Kolmas. Maalivahti on nyt lämmin.'),
      call('Halfway there.', 'Puolimatkassa ollaan.')
    ],
    [call('The fourth.', 'Neljäs.'), call('Number four. Breathe.', 'Neljäs. Muista hengittää.')]
  ],
  HINT = {
    deep: [
      call('Aim for the corners. He stays deep.', 'Hae kulmaa. Hän jää alas.'),
      call('He stays in his net. The corners are open.', 'Hän jää maaliviivalle. Kulmat ovat auki.')
    ],
    far: [
      call(
        'He comes far out. Fool him, or go between the legs.',
        'Hän tulee kauas vastaan. Harhauta tai laukaise jaloista läpi.'
      ),
      call('He comes out to meet you. Go round him.', 'Hän lähtee vastaan. Kierrä hänet.')
    ],
    low: [
      call('He goes down early. Shoot high.', 'Hän menee aikaisin alas. Laukaise ylös.'),
      call('Early on his knees, this one. High.', 'Polvillaan jo ennen vetoa. Siis ylös.')
    ],
    left: [
      call('He leaves room on the left.', 'Hän jättää tilaa vasemmalle.'),
      call('Look to the left of him.', 'Katso hänen vasenta puoltaan.')
    ],
    right: [
      call('He leaves room on the right.', 'Hän jättää tilaa oikealle.'),
      call('Look to the right of him.', 'Katso hänen oikeaa puoltaan.')
    ],
    calm: [
      call('Try a double fake.', 'Kokeile tuplaharhautusta.'),
      call('He waits. One fake is not enough.', 'Hän malttaa odottaa. Yksi harhautus ei riitä.')
    ]
  },
  HOLE = {
    glove: [call('Over the glove', 'Räpylän yli'), call('Top shelf', 'Yläkulmaan')],
    blocker: [call('Over the blocker', 'Kilven yli'), call('Under the bar', 'Riman alle')],
    left: [call('Low on the left', 'Vasempaan alakulmaan')],
    right: [call('Low on the right', 'Oikeaan alakulmaan')],
    five: [call('Between the legs', 'Jalkojen välistä'), call('Straight through him', 'Suoraan läpi')],
    deke: [
      call('He went the wrong way', 'Maalivahti meni halpaan'),
      call('He is still looking for it', 'Hän etsii kiekkoa vieläkin')
    ]
  },
  SAVED = {
    glove: [call('Into the glove', 'Räpylään'), call('Caught', 'Koppi')],
    blocker: [call('Off the blocker', 'Kilpeen')],
    poke: [
      call('He poked it away', 'Maalivahti tökkäsi kiekon pois'),
      call('Too close. He took it.', 'Liian lähelle. Sinne meni.')
    ],
    stick: [call('Off his stick', 'Mailaan')],
    left: [call('A pad was there', 'Patja ehti väliin'), call('Kicked away', 'Jalalla pois')],
    right: [call('A pad was there', 'Patja ehti väliin'), call('Kicked away', 'Jalalla pois')],
    body: [call('Straight at him', 'Suoraan päin')],
    mask: [call('Off the mask', 'Maskiin')]
  },
  TIP = {
    deep: ['a corner was open', 'kulma oli auki'],
    far: ['a fake would have sent him away', 'harhautus olisi vienyt hänet'],
    low: ['the top was open', 'yläkulma oli auki'],
    left: ['the left side was open', 'vasen puoli oli auki'],
    right: ['the right side was open', 'oikea puoli oli auki'],
    calm: ['he would have gone for the second fake', 'toinen harhautus olisi mennyt läpi']
  }
const LAST = [
    call('The last one.', 'Viimeinen.'),
    call('One shot left.', 'Yksi laukaus jäljellä.'),
    call('Make this one count.', 'Nyt on ratkaisun paikka.')
  ],
  MORE = [
    call('Again. Until you miss.', 'Uudestaan. Kunnes menee ohi.'),
    call('They want another.', 'Yleisö haluaa vielä yhden.'),
    call('He has asked for a longer break. Denied.', 'Maalivahti pyysi taukoa. Ei annettu.')
  ],
  RECORD = call('One more, for the record. Score and you go on.', 'Vielä yksi ennätyksen vuoksi. Maalilla jatkat.'),
  IRON = call('Off the pipe and in', 'Tolpan kautta sisään'),
  TIME = call('Out of time', 'Aika loppui'),
  BAR = call('Off the bar', 'Ylärima'),
  POST = call('Off the post', 'Tolppa'),
  WIDE = [call('Wide', 'Ohi'), call('Into the glass', 'Pleksiin'), call('Just wide', 'Niukasti ohi')]
export const keeper = (who) => KEEPER[who],
  first = (seat, row, who) => tr(`Seat ${seat}, row ${row}. `, `Paikka ${seat}, rivi ${row}. `) + keeper(who),
  order = (n) => one('order' + n, ORDER[n]),
  hint = (h) => one('hint' + h, HINT[h]),
  last = () => one('last', LAST),
  extra = (run) => (run ? one('more', MORE) : RECORD),
  hole = (h, iron) => (iron ? IRON : one(h, HOLE[h])),
  saved = (p) => one('s' + p, SAVED[p]),
  missed = (r, bar) => (r === 'time' ? TIME : r === 'post' ? (bar ? BAR : POST) : one('wide', WIDE))
/** the lines of the result */
export const line = {
  goals: (q, of) => tr(`${q} of ${of} went in`, `${q}/${of} meni maaliin`),
  near: (i, cm) => tr(`Shot ${i} was ${cm} cm from going in`, `Laukaus ${i} jäi ${cm} sentin päähän maalista`),
  tip: (i, h) => tr(`Shot ${i}: ${TIP[h][0]}`, `Laukaus ${i}: ${TIP[h][1]}`),
  run: (r, best, fresh) =>
    fresh
      ? tr(`${r} goals in a row, your best yet`, `${r} maalia putkeen, oma ennätyksesi`)
      : tr(`${r} goals in a row, your best is ${best}`, `${r} maalia putkeen, ennätyksesi on ${best}`)
}
