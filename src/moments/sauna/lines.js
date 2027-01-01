import { tr } from '../../words.js'

// What the bathers say. Short and dry, and loud only when somebody lets the heat out. Two regulars go on with an argument about hockey
// that is older than the sauna, one episode a visit; the third says nothing until the very end, and then one word - unless somebody
// cannot throw. One entry is a few lines: [who, words, 1 when it is shouted].
export const WHO = {
  top: tr('From the top bench', 'Ylälauteelta'),
  corner: tr('From the corner', 'Nurkasta'),
  near: tr('Next to you', 'Vierestä'),
  door: tr('By the door', 'Ovelta'),
  left: tr('By the window', 'Ikkunan vierestä'),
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
  cold: [
    [['top', tr('Is this a sauna or a waiting room?', 'Onko tämä sauna vai odotushuone?')]],
    [['corner', tr('Are we heating this for the magpies?', 'Harakoilleko täällä lämmitetään?')]],
    [
      ['corner', tr('I will fetch my cardigan.', 'Minä haen villatakin.')],
      ['top', tr('Bring mine, too.', 'Tuo minunkin.')]
    ],
    [['top', tr('My freezer has better steam.', 'Pakastimessakin on paremmat löylyt.')]]
  ],
  burn: [
    [['top', tr('Damn it, are you boiling us?', 'Perkele, meinaatko keittää meidät?')]],
    [['corner', tr('My ears! Bloody hell, my ears!', 'Korvat! Voi helvetti, korvat!')]],
    [['near', tr('Somebody smells of eyebrows.', 'Täällä haisee kulmakarvat.')]],
    [['left', tr('I can hear my skin.', 'Mä kuulen mun ihon.')]]
  ],
  // the first one that misses, and the second. By the third somebody else gets up
  short1: [
    [['corner', tr('The floor says thank you.', 'Lattia kiittää.')]],
    [['top', tr('The stove is the big hot one.', 'Kiuas on se iso ja kuuma.')]],
    [['near', tr('That one was for my toes.', 'Tuo tuli mun varpaille.')]]
  ],
  short2: [
    [
      ['top', tr('Two. I am counting.', 'Kaksi. Minä lasken.')],
      ['corner', tr('So is the silent one.', 'Niin laskee tuo hiljainenkin.')]
    ],
    [['corner', tr('Again? The floor is clean by now.', 'Taasko? Lattia on jo puhdas.')]]
  ],
  wall1: [
    [['corner', tr('You get no steam out of a wall.', 'Ei seinästä löylyä lähde.')]],
    [['top', tr('Good arm. Wrong sport.', 'Hyvä käsi. Väärä laji.')]],
    [['left', tr('Did you just wash the wall?', 'Pesitkö sä just seinän?')]]
  ],
  side1: [
    [['top', tr('You have to look where you throw.', 'Pitää katsoa sinne, minne heittää.')]],
    [['corner', tr('The stove is the one with the warmth in it.', 'Kiuas on se, josta tulee lämmin.')]],
    [['near', tr('Past it. On the side.', 'Ohi meni. Sivusta.')]]
  ],
  side2: [
    [
      ['corner', tr('The stove is still in the same place.', 'Kiuas on edelleen samassa paikassa.')],
      ['top', tr('And it is a metre wide.', 'Ja se on metrin leveä.')]
    ],
    [['top', tr('The stove does not move. Aim at it.', 'Kiuas ei liiku. Tähtää siihen.')]]
  ],
  glass: [
    [['top', tr('Well, now one can see the lake again.', 'No, nyt näkee taas järvelle.')]],
    [['corner', tr('The window was clean already.', 'Ikkuna oli jo puhdas.')]]
  ],
  wall2: [
    [['top', tr('The wall again. What did it ever do to you?', 'Taas seinään. Mitä se on sulle tehnyt?')]],
    [
      ['corner', tr('There is a stove in between, you know.', 'Siinä välissä on muuten kiuas.')],
      ['top', tr('A big one.', 'Iso.')]
    ]
  ],
  guest: [
    [['quiet', tr('Oh, bloody hell. Let your old man show you.', 'Ei helevata. Anna ku isäs näyttää.')]],
    [['quiet', tr('I do not believe it. Give me that ladle.', 'Ei voi olla totta. Anna se kauha.')]]
  ],
  taught: [
    [
      ['quiet', tr('There. With the wrist, not with rage.', 'Noin. Ranteella, ei raivolla.')],
      ['near', tr('He can talk!', 'Sehän puhuu!')]
    ],
    [
      ['quiet', tr('Wrist.', 'Ranteella.')],
      ['top', tr('That makes eleven words this year.', 'Tuo oli tältä vuodelta yhdestoista sana.')]
    ]
  ],
  // the door
  peek: [
    [
      ['door', tr('Sorry, is this the restaurant?', 'Anteeks, onks tää se ravintola?')],
      ['top', tr('NO! SHUT THE DOOR, DAMN IT!', 'EI! OVI KIINNI, PERKELE!'), 1],
      ['corner', tr('There went the steam. Bloody hell.', 'Siinä meni löylyt. Voi helvetti.')]
    ],
    [
      ['door', tr('Is this the toilet?', 'Onks tää vessa?')],
      ['corner', tr('NOT YET! THE DOOR!', 'EI VIELÄ! OVI KIINNI, SAATANA!'), 1],
      ['top', tr('Were you born on a tram?', 'Ratikassako sä oot syntynyt?')]
    ]
  ],
  flee: [[['left', tr('That is it. I am off to the lake.', 'Nyt riitti. Mä meen järveen.')]]],
  left: [
    [
      ['top', tr('THE DOOR, DAMN IT, THE DOOR!', 'OVI, PERKELE, OVI!'), 1],
      ['corner', tr('She took all of the steam with her.', 'Vei kaikki löylyt mennessään.')]
    ]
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
    [['corner', tr('He has gone quiet. That is praise.', 'Nyt se hiljeni. Se on kehu.')]]
  ],
  'ask:door': [
    [
      ['door', tr('Here it is. Room for one more?', 'Täällähän tää. Mahtuuko vielä yksi?')],
      ['top', tr('IN OR OUT! THE HEAT IS GOING, DAMN IT!', 'SISÄÄN TAI ULOS! LÄMPÖ KARKAA, PERKELE!'), 1],
      ['corner', tr('And shut that bloody door.', 'Ja ovi kiinni, saatana.')]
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
  'last:guest': [[['corner', tr('That was a last one. Thank the old man.', 'Siinä oli viimeinen. Kiittäkää isää.')]]],
  'last:none': [[['corner', tr('Nobody? Then the lake.', 'Eikö kukaan? No, sitten järveen.')]]]
}
// whoever gets the ladle over them has an opinion, and for the silent one somebody else
export const SOAK = {
  top: ['top', tr('I came here to sweat, not to shower.', 'Minä tulin hikoilemaan, en suihkuun.')],
  corner: ['corner', tr('Damn it! Do I look like a stove?', 'Perkele! Näytänkö minä kiukaalta?')],
  near: ['near', tr('Hey! The shower is behind that door.', 'Hei! Suihku on tuon oven takana.')],
  left: ['left', tr('Thanks, I have had my shower already.', 'Kiitos, mä kävin jo suihkussa.')],
  door: ['door', tr('I have been in here for one minute.', 'Minä ehdin olla täällä minuutin.')],
  quiet: ['near', tr('He did not even blink.', 'Ei räpäyttänytkään.')]
}
// the same wishes under the small bar, as short as can be
export const ASKED = {
  gentle: tr('Gently', 'Miedosti'),
  boast: tr('Hotter', 'Kovempaa'),
  door: tr('The warmth went out', 'Lämpö karkasi'),
  last: tr('One ladle. The right one.', 'Yksi kauhallinen. Sopiva.')
}
// while the door stands open
export const LEAK = tr('The heat is escaping!', 'Lämpö karkaa!')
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
// where a swing would take the water, under its bar
export const AIM = [tr('floor', 'lattia'), tr('stones', 'kiuas'), tr('wall', 'seinä')]
// the end: how the last ladle went, and what would have given the next star
export const LADLE = {
  met: tr('The last ladle was exactly right', 'Viimeinen kauhallinen osui kohdalleen'),
  weak: tr('The last ladle was a little small', 'Viimeinen kauhallinen jäi vajaaksi'),
  strong: tr('The last ladle was too much for the eyebrows', 'Viimeinen kauhallinen oli kulmakarvoille liikaa'),
  none: tr('The last ladle was never thrown', 'Viimeinen kauhallinen jäi heittämättä'),
  guest: tr('The silent one threw the last ladle for you', 'Viimeisen kauhallisen heitti puolestasi se hiljainen')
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
  aim: tr(
    'Next time: let go while the needle is on the stones',
    'Ensi kerralla: päästä irti, kun neula on kiukaan kohdalla'
  ),
  calm: tr('Next time: breathe out until the ring is small', 'Ensi kerralla: hengitä ulos, kunnes rengas on pieni'),
  up: tr('Next time: come up when the lake has gone quiet', 'Ensi kerralla: nouse, kun järvi on hiljentynyt'),
  dry: tr('Next time: the lake', 'Ensi kerralla: järvi'),
  none: tr('Nothing to add', 'Ei lisättävää')
}
