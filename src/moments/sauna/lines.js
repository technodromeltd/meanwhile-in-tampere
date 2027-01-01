import { tr } from '../../words.js'

// What the bathers say. Short, dry and kind. Two regulars go on with an argument about hockey that is older than the sauna, one episode
// a visit; the third says nothing until the very end, and then one word. One entry is a few lines: [who, words].
export const WHO = {
  top: tr('From the top bench', 'Ylälauteelta'),
  corner: tr('From the corner', 'Nurkasta'),
  near: tr('Next to you', 'Vierestä'),
  door: tr('By the door', 'Ovelta'),
  shore: tr('From the quay', 'Laiturilta'),
  quiet: tr('The silent one', 'Se hiljainen')
}

export const HELLO = [
  ['near', tr('You sit by the bucket. The ladle is yours.', 'Istut kiulun vieressä. Kauha on sinun.')]
]
// parts: what is said between the throws; word: what the silent one thinks of it all
export const STORY = [
  {
    parts: [
      [
        ['corner', tr('It was offside.', 'Se oli paitsio.')],
        ['top', tr('It was not.', 'Ei ollut.')]
      ],
      [
        ['top', tr('I was there.', 'Minä olin paikalla.')],
        ['corner', tr('You were in the sausage queue.', 'Sinä olit makkarajonossa.')]
      ],
      [
        ['corner', tr('They showed it on video.', 'Se näytettiin videolta.')],
        ['top', tr('Both of them lie.', 'Molemmat ovat väärässä. Sinä ja video.')]
      ],
      [
        ['top', tr('How long are we going to talk about this?', 'Kauanko tästä vielä puhutaan?')],
        ['corner', tr('It has only been thirty years.', 'Vastahan siitä on kolmekymmentä vuotta.')]
      ]
    ],
    word: tr('Offside.', 'Paitsio.')
  },
  {
    parts: [
      [
        ['top', tr('There is one hockey team in Tampere.', 'Tampereella on yksi jääkiekkojoukkue.')],
        ['corner', tr('There is. We mean different ones.', 'Niin on. Tarkoitamme vain eri joukkuetta.')]
      ],
      [
        ['corner', tr('My daughter married one of yours.', 'Tyttäreni meni naimisiin teikäläisen kanssa.')],
        ['top', tr('Congratulations to her.', 'Onneksi olkoon hänelle.')]
      ],
      [
        ['top', tr('And the grandchild?', 'Entä lapsenlapsi?')],
        ['corner', tr('Plays floorball. We do not talk about it.', 'Pelaa salibandya. Siitä ei puhuta.')]
      ],
      [
        ['corner', tr('Next year is our year.', 'Ensi vuosi on meidän.')],
        ['top', tr('You said that last year.', 'Niin sanoit viime vuonnakin.')]
      ]
    ],
    word: tr('Floorball.', 'Salibandy.')
  },
  {
    parts: [
      [
        ['corner', tr('I do not get angry about games any more.', 'Minä en enää suutu peleistä.')],
        ['top', tr('You broke the radio.', 'Rikoit radion.')]
      ],
      [
        ['corner', tr('It was an old radio.', 'Se oli vanha radio.')],
        ['top', tr('It was my radio.', 'Se oli minun radioni.')]
      ],
      [
        ['top', tr('On a power play one has to shoot.', 'Ylivoimalla pitää ampua.')],
        ['corner', tr('One has to pass.', 'Ylivoimalla pitää syöttää.')]
      ],
      [
        ['corner', tr('Shall we go and see a game on Saturday?', 'Mennäänkö lauantaina peliin?')],
        ['top', tr('Of course. I have your ticket.', 'Totta kai. Minulla on jo sinun lippusi.')]
      ]
    ],
    word: tr('Saturday.', 'Lauantaina.')
  }
]
// one of the parts makes room for the season
export const SEASON = {
  summer: [
    ['corner', tr('July. Not one game.', 'Heinäkuu. Ei yhtään peliä.')],
    ['top', tr('One can still disagree.', 'Eri mieltä voi silti olla.')]
  ],
  winter: [
    ['top', tr('The opening has a skin of ice this morning.', 'Avanto oli aamulla riitteessä.')],
    ['corner', tr('So had the goalkeeper.', 'Niin oli maalivahtikin.')]
  ]
}
// by the events of rules.js
export const SAY = {
  low: [
    [['top', tr('Is it on?', 'Onko tämä päällä?')]],
    [['corner', tr('I can still feel my ears.', 'Tunnen vielä korvani.')]],
    [['top', tr('A little steam would not hurt.', 'Löyly ei pahentaisi asiaa.')]]
  ],
  good: [
    [['corner', tr('That is good now.', 'Nyt on hyvä.')]],
    [['near', tr('Soft. Just right.', 'Pehmeät löylyt. Juuri näin.')]],
    [['corner', tr('This is why one comes.', 'Tämän takia tänne tullaan.')]]
  ],
  hot: [
    [['corner', tr('I am not leaving. I am just looking at the floor.', 'En minä lähde. Katselen vain lattiaa.')]],
    [['near', tr('The lower bench looks nice.', 'Alalaude näyttää mukavalta.')]],
    [['top', tr('My ears went first.', 'Korvat menivät ensin.')]]
  ],
  wet: [[['near', tr('The stones are wet. Let them glow again.', 'Kivet ovat märät. Anna niiden hehkua.')]]],
  'ask:gentle': [
    [['near', tr('My first time here. Gently, please.', 'Olen ensimmäistä kertaa. Jos ihan miedosti.')]],
    [['near', tr('I have a meeting after this. Something mild?', 'Menen tästä vielä palaveriin. Miedompaa, kiitos.')]]
  ],
  'met:gentle': [
    [['near', tr('Lovely. I can even think.', 'Ihanaa. Pystyy jopa ajattelemaan.')]],
    [['near', tr('Just so. Thank you.', 'Juuri noin. Kiitos.')]]
  ],
  'ask:boast': [
    [['top', tr('At our cottage this would be the warm-up.', 'Meidän mökillä tämä olisi alkulämmittelyä.')]],
    [['top', tr('I have had warmer soup. More.', 'Olen syönyt kuumempaa keittoa. Lisää.')]]
  ],
  'met:boast': [
    [['top', tr('Well. It is a hot cottage.', 'No niin. Kuuma mökki se on.')]],
    [[null, tr('He has moved one bench down.', 'Hän on siirtynyt laudetta alemmas.')]]
  ],
  'ask:door': [
    [
      ['door', tr('Room for one more?', 'Mahtuuko vielä yksi?')],
      ['corner', tr('Yes, if the door shuts.', 'Mahtuu, jos ovi menee kiinni.')]
    ]
  ],
  'met:door': [[['door', tr('Now it is a sauna again.', 'No nyt on taas sauna.')]]],
  'ask:last': [
    [
      [
        'corner',
        tr('And now a proper one. One ladle, for everybody.', 'Ja nyt kunnon löyly. Yksi kauhallinen, koko porukalle.')
      ]
    ]
  ],
  'met:last': [
    [['top', tr('That was it.', 'Siinä se oli.')]],
    [['corner', tr('Nobody add anything.', 'Ei siihen mitään lisättävää.')]]
  ],
  'last:weak': [
    [['top', tr('Was that it? Well. Warm thoughts.', 'Siinäkö se oli? No. Lämmin ajatus.')]],
    [['corner', tr('One could have held a meeting in that.', 'Tuossa olisi voinut pitää kokouksen.')]]
  ],
  'last:strong': [
    [['top', tr('I think I left my eyebrows here.', 'Kulmakarvat taisivat jäädä tänne.')]],
    [['corner', tr('Who sits nearest the door? Go.', 'Kuka istuu lähinnä ovea? Mene.')]]
  ],
  'last:none': [[['corner', tr('Nobody? Then the lake.', 'Eikö kukaan? No, sitten järveen.')]]]
}
// the same wishes under the small bar, as short as can be
export const ASKED = {
  gentle: tr('Gently', 'Miedosti'),
  boast: tr('Hotter', 'Kovempaa'),
  door: tr('The warmth went out', 'Lämpö karkasi'),
  last: tr('One ladle. The right one.', 'Yksi kauhallinen. Sopiva.')
}
export const DIP = {
  hello: [['shore', tr('Nobody has to. It is only water.', 'Ei ole pakko. Vettähän se vain on.')]],
  ice: [['shore', tr('One degree. It was colder yesterday.', 'Yksi aste. Eilen oli kylmempää.')]],
  nerve: [
    [['shore', tr('It does not get warmer by standing there.', 'Ei se siitä seisomalla lämpene.')]],
    [['shore', tr('We have all stood on that step.', 'Kaikki me olemme seisoneet sillä askelmalla.')]]
  ],
  wait: [['shore', tr('Looking counts, too.', 'Katselukin lasketaan.')]],
  calm: [['shore', tr('There. Now you are breathing.', 'Noin. Nyt hengität.')]],
  enough: [['shore', tr('That will do. Come and get warm.', 'Eiköhän se riitä. Tule lämmittelemään.')]]
}
export const DEPTH = [tr('Ankles', 'Nilkat'), tr('Knees', 'Polvet'), tr('Stomach', 'Maha')]
export const DRY = tr('Lovely view.', 'Kaunis näkymä.')
// the end: how the last ladle went, and what would have given the next star
export const LADLE = {
  met: tr('The last ladle was exactly right', 'Viimeinen kauhallinen osui kohdalleen'),
  weak: tr('The last ladle was a little small', 'Viimeinen kauhallinen jäi vajaaksi'),
  strong: tr('The last ladle was too much for the eyebrows', 'Viimeinen kauhallinen oli kulmakarvoille liikaa'),
  none: tr('The last ladle was never thrown', 'Viimeinen kauhallinen jäi heittämättä')
}
export const NEXT = {
  warm: tr(
    'Next time: wait for the steam to land before you throw more',
    'Ensi kerralla: odota, että löyly laskeutuu, ennen kuin heität lisää'
  ),
  asked: tr(
    'Next time: a small ladle for the mild one, a full one for the boaster',
    'Ensi kerralla: miedolle pieni kauhallinen, kehujalle täysi'
  ),
  last: tr(
    'Next time: the hotter it is already, the less goes in the last ladle',
    'Ensi kerralla: mitä kuumempi on jo, sitä vähemmän viimeiseen kauhaan'
  ),
  calm: tr('Next time: breathe out until the ring is small', 'Ensi kerralla: hengitä ulos, kunnes rengas on pieni'),
  up: tr('Next time: come up when the lake has gone quiet', 'Ensi kerralla: nouse, kun järvi on hiljentynyt'),
  dry: tr('Next time: the lake', 'Ensi kerralla: järvi'),
  none: tr('Nothing to add', 'Ei lisättävää')
}
