import { tr } from '../../words.js'

// What is said during the contest. The announcer has a few ways to say everything, and does not use the same one twice running.
const said = new Map(),
  one = (key, l) => {
    let i = Math.floor(Math.random() * l.length)
    if (i === said.get(key)) i = (i + 1) % l.length
    said.set(key, i)
    return tr(...l[i])
  }
const KEEPER = [
    // he of Tappara, he of Ilves
    ['In goal: quick feet, short temper.', 'Maalilla nopeat jalat ja lyhyt pinna.'],
    ['In goal: two metres of man and his pads.', 'Maalilla kaksi metriä miestä ja patjat päälle.']
  ],
  ORDER = [
    null,
    [
      ['Second shot.', 'Toinen laukaus.'],
      ['Shot two. He knows your face now.', 'Toinen yritys. Nyt hän tuntee naamasi.']
    ],
    [
      ['The third. He is warm now.', 'Kolmas. Maalivahti on nyt lämmin.'],
      ['Halfway there.', 'Puolimatkassa ollaan.']
    ],
    [
      ['The fourth.', 'Neljäs.'],
      ['Number four. Breathe.', 'Neljäs. Muista hengittää.']
    ]
  ],
  HINT = {
    deep: [['He stays in his net. The corners are open.', 'Hän jää maaliviivalle. Kulmat ovat auki.']],
    far: [
      [
        'He comes far out. Fool him, or go between the legs.',
        'Hän tulee kauas vastaan. Harhauta tai laukaise jaloista läpi.'
      ],
      ['He comes out to meet you. Go round him.', 'Hän lähtee vastaan. Kierrä hänet.']
    ],
    low: [
      ['He goes down early. Shoot high.', 'Hän menee aikaisin alas. Laukaise ylös.'],
      ['Early on his knees, this one. High.', 'Polvillaan jo ennen vetoa. Siis ylös.']
    ],
    left: [
      ['He leaves room on the left.', 'Hän jättää tilaa vasemmalle.'],
      ['Look to the left of him.', 'Katso hänen vasenta puoltaan.']
    ],
    right: [
      ['He leaves room on the right.', 'Hän jättää tilaa oikealle.'],
      ['Look to the right of him.', 'Katso hänen oikeaa puoltaan.']
    ],
    calm: [['He waits. One fake is not enough.', 'Hän malttaa odottaa. Yksi harhautus ei riitä.']]
  },
  HOLE = {
    glove: [
      ['Over the glove', 'Räpylän yli'],
      ['Top shelf', 'Yläkulmaan']
    ],
    blocker: [
      ['Over the blocker', 'Kilven yli'],
      ['Under the bar', 'Riman alle']
    ],
    left: [['Low on the left', 'Vasempaan alakulmaan']],
    right: [['Low on the right', 'Oikeaan alakulmaan']],
    five: [
      ['Between the legs', 'Jalkojen välistä'],
      ['Straight through him', 'Suoraan läpi']
    ],
    deke: [
      ['He went the wrong way', 'Maalivahti meni halpaan'],
      ['He is still looking for it', 'Hän etsii kiekkoa vieläkin']
    ]
  },
  SAVED = {
    glove: [
      ['Into the glove', 'Räpylään'],
      ['Caught', 'Koppi']
    ],
    blocker: [['Off the blocker', 'Kilpeen']],
    poke: [
      ['He poked it away', 'Maalivahti tökkäsi kiekon pois'],
      ['Too close. He took it.', 'Liian lähelle. Sinne meni.']
    ],
    stick: [['Off his stick', 'Mailaan']],
    left: [
      ['A pad was there', 'Patja ehti väliin'],
      ['Kicked away', 'Jalalla pois']
    ],
    right: [
      ['A pad was there', 'Patja ehti väliin'],
      ['Kicked away', 'Jalalla pois']
    ],
    body: [['Straight at him', 'Suoraan päin']],
    mask: [['Off the mask', 'Maskiin']]
  },
  TIP = {
    deep: ['a corner was open', 'kulma oli auki'],
    far: ['a fake would have sent him away', 'harhautus olisi vienyt hänet'],
    low: ['the top was open', 'yläkulma oli auki'],
    left: ['the left side was open', 'vasen puoli oli auki'],
    right: ['the right side was open', 'oikea puoli oli auki'],
    calm: ['he would have gone for the second fake', 'toinen harhautus olisi mennyt läpi']
  }
export const first = (seat, row, who) =>
    tr(`Seat ${seat}, row ${row}. `, `Paikka ${seat}, rivi ${row}. `) + tr(...KEEPER[who]),
  order = (n) => one('order' + n, ORDER[n]),
  hint = (h) => one('hint' + h, HINT[h]),
  last = () =>
    one('last', [
      ['The last one.', 'Viimeinen.'],
      ['One shot left.', 'Yksi laukaus jäljellä.']
    ]),
  extra = (run) =>
    run
      ? one('more', [
          ['Again. Until you miss.', 'Uudestaan. Kunnes menee ohi.'],
          ['They want another.', 'Yleisö haluaa vielä yhden.'],
          ['He has asked for a longer break. Denied.', 'Maalivahti pyysi taukoa. Ei annettu.']
        ])
      : tr('One more, for the record. Score and you go on.', 'Vielä yksi ennätyksen vuoksi. Maalilla jatkat.'),
  hole = (h, iron) => (iron ? tr('Off the pipe and in', 'Tolpan kautta sisään') : one(h, HOLE[h])),
  saved = (p) => one('s' + p, SAVED[p]),
  missed = (r, bar) =>
    r === 'time'
      ? tr('Out of time', 'Aika loppui')
      : r === 'post'
        ? bar
          ? tr('Off the bar', 'Ylärima')
          : tr('Off the post', 'Tolppa')
        : one('wide', [
            ['Wide', 'Ohi'],
            ['Into the glass', 'Pleksiin']
          ])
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
