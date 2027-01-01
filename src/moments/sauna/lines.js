import { tr } from '../../words.js'
import { phrase } from '../phrases.js'
export const CAST = { near: 'F2', left: 'F1', top: 'M1', corner: 'M3', quiet: 'M2', door: 'M5', shore: 'M4' }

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

export const GREETINGS = [
  [['near', phrase('Room for one more. Care to throw some water?', 'Kyllä tänne mahtuu. Heittäisitkö sää löylyä?')]],
  [['near', phrase('Here’s the ladle. Mind my toes.', 'Tossa on kauha. Varo mun varpaita.')]],
  [['near', phrase('You’re on steam duty. Start easy.', 'Sää oot löylyvuorossa. Alota hiljalleen.')]],
  [['near', phrase('Your turn. We’ve warmed the bench for you.', 'Sun vuoro. Laude on jo valmiiks lämmin.')]],
  [['near', phrase('You sit by the bucket. The ladle is yours.', 'Istut kiulun vieressä. Kauha on sinun.')]]
]
// parts: what is said between the throws; word: what the silent one thinks of it all
export const STORY = [
  {
    parts: [
      [
        ['corner', phrase('It was offside.', 'Se oli paitsio.')],
        ['top', phrase('It was not.', 'Ei ollut.')]
      ],
      [
        ['top', phrase('I was there.', 'Minä olin paikalla.')],
        ['corner', phrase('You were in the sausage queue.', 'Sinä olit makkarajonossa.')]
      ],
      [
        ['corner', phrase('They showed it on video.', 'Se näytettiin videolta.')],
        ['top', phrase('Both of them lie.', 'Molemmat ovat väärässä. Sinä ja video.')]
      ],
      [
        ['top', phrase('How long are we going to talk about this?', 'Kauanko tästä vielä puhutaan?')],
        ['corner', phrase('It has only been thirty years.', 'Vastahan siitä on kolmekymmentä vuotta.')]
      ]
    ],
    word: phrase('Offside.', 'Paitsio.')
  },
  {
    parts: [
      [
        ['top', phrase('There is one hockey team in Tampere.', 'Tampereella on yksi jääkiekkojoukkue.')],
        ['corner', phrase('There is. We mean different ones.', 'Niin on. Tarkoitamme vain eri joukkuetta.')]
      ],
      [
        ['corner', phrase('My daughter married one of yours.', 'Tyttäreni meni naimisiin teikäläisen kanssa.')],
        ['top', phrase('Congratulations to her.', 'Onneksi olkoon hänelle.')]
      ],
      [
        ['top', phrase('And the grandchild?', 'Entä lapsenlapsi?')],
        ['corner', phrase('Plays floorball. We do not talk about it.', 'Pelaa salibandya. Siitä ei puhuta.')]
      ],
      [
        ['corner', phrase('Next year is our year.', 'Ensi vuosi on meidän.')],
        ['top', phrase('You said that last year.', 'Niin sanoit viime vuonnakin.')]
      ]
    ],
    word: phrase('Floorball.', 'Salibandy.')
  },
  {
    parts: [
      [
        ['corner', phrase('I do not get angry about games any more.', 'Minä en enää suutu peleistä.')],
        ['top', phrase('You broke the radio.', 'Rikoit radion.')]
      ],
      [
        ['corner', phrase('It was an old radio.', 'Se oli vanha radio.')],
        ['top', phrase('It was my radio.', 'Se oli minun radioni.')]
      ],
      [
        ['top', phrase('On a power play one has to shoot.', 'Ylivoimalla pitää ampua.')],
        ['corner', phrase('One has to pass.', 'Ylivoimalla pitää syöttää.')]
      ],
      [
        ['corner', phrase('Shall we go and see a game on Saturday?', 'Mennäänkö lauantaina peliin?')],
        ['top', phrase('Of course. I have your ticket.', 'Totta kai. Minulla on jo sinun lippusi.')]
      ]
    ],
    word: phrase('Saturday.', 'Lauantaina.')
  },
  {
    parts: [
      [
        ['top', phrase('I got us seats right by the ice.', 'Mää hommasin meille paikat ihan jään vierestä.')],
        ['corner', phrase('Last time we sat behind a drum.', 'Viimeks istuttiin rummun takana.')]
      ],
      [
        ['corner', phrase('Which end this time?', 'Kummassa päässä ny?')],
        ['top', phrase('Depends which period you mean.', 'Riippuu vähän erästä.')]
      ],
      [
        ['top', phrase('Bring your glasses this time.', 'Ota ny ne lasis mukaan.')],
        ['corner', phrase('I saw the puck just fine.', 'Kyllä mää kiekon näin.')]
      ],
      [
        ['corner', phrase('Hang on. What rink?', 'Hetkinen. Missä hallissa?')],
        ['top', phrase('Outdoors in Koulukatu. Bring a shovel.', 'Koulukadun ulkojäällä. Ota lapio mukaan.')]
      ]
    ],
    word: phrase('A snow shovel.', 'Lumilapio.')
  },
  {
    parts: [
      [
        ['corner', phrase('I sold my season ticket.', 'Mää myin kausikorttini.')],
        ['top', phrase('You said you’d be buried with it.', 'Sunhan piti mennä sen kanssa hautaan.')]
      ],
      [
        ['corner', phrase('You get a better view at home.', 'Kotona näkee paremmin.')],
        ['top', phrase('Your telly is smaller than the scoreboard.', 'Sun telkkaris on pienempi ku tulostaulu.')]
      ],
      [
        ['corner', phrase('No queue for coffee at the break.', 'Erätauolla ei tarvi jonottaa kahvia.')],
        ['top', phrase('Nobody makes it for you either.', 'Eikä kukaan keitä sitä sulle.')]
      ],
      [
        ['top', phrase('Who bought it, then?', 'Kuka sen kortin sit osti?')],
        ['corner', phrase('My wife. She takes me along.', 'Vaimo. Se ottaa mut mukaan.')]
      ]
    ],
    word: phrase('Clever woman.', 'Viisas nainen.')
  },
  {
    parts: [
      [
        ['top', phrase('Our goalie lives in my building.', 'Meirän maalivahti asuu mun talossa.')],
        ['corner', phrase('Does he let anything through?', 'Päästääkö se mitään läpi?')]
      ],
      [
        ['corner', phrase('Ever seen him in the lift?', 'Ootko nähny sitä hississä?')],
        ['top', phrase('He takes the stairs. Sideways.', 'Se menee rappuja. Sivuttain.')]
      ],
      [
        ['top', phrase('He even got onto the board.', 'Se pääsi taloyhtiön hallitukseenki.')],
        ['corner', phrase('Good hands, I suppose.', 'Onhan sillä hyvät kädet.')]
      ],
      [
        ['corner', phrase('And that rent increase?', 'Mites se vuokrankorotus?')],
        ['top', phrase('He stopped it.', 'Se torju sen.')]
      ]
    ],
    word: phrase('Glove save.', 'Räpylällä.')
  }
]
// one of the parts makes room for the season
export const SEASON = {
  summer: [
    ['corner', phrase('July. Not one game.', 'Heinäkuu. Ei yhtään peliä.')],
    ['top', phrase('One can still disagree.', 'Eri mieltä voi silti olla.')]
  ],
  winter: [
    ['top', phrase('The opening has a skin of ice this morning.', 'Avanto oli aamulla riitteessä.')],
    ['corner', phrase('So had the goalkeeper.', 'Niin oli maalivahtikin.')]
  ]
}
// by the events of rules.js
export const SAY = {
  low: [
    [['near', phrase('Did you save some water for tomorrow?', 'Säästätkö sää vettä huomiselle?')]],
    [['top', phrase('Even the glasses are clearing up.', 'Silmälasitki kirkastuu täällä.')]],
    [['corner', phrase('Go on. The stones can take it.', 'Anna mennä vaan. Kyllä kivet kestää.')]],
    [['top', phrase('Is it on?', 'Onko tämä päällä?')]],
    [['corner', phrase('I can still feel my ears.', 'Tunnen vielä korvani.')]],
    [['top', phrase('A little steam would not hurt.', 'Löyly ei pahentaisi asiaa.')]]
  ],
  good: [
    [['top', phrase('Now my shoulders have come down.', 'Nyt laski hartiatki.')]],
    [['near', phrase('Just like that again in a minute.', 'Hetken päästä toinen samanlainen.')]],
    [['left', phrase('Even my toes are warm now.', 'Ny on varpaatki lämpöset.')]],
    [['corner', phrase('Who taught you that?', 'Kukas sulle ton opetti?')]],
    [['corner', phrase('That is good now.', 'Nyt on hyvä.')]],
    [['near', phrase('Soft. Just right.', 'Pehmeät löylyt. Juuri näin.')]],
    [['corner', phrase('This is why one comes.', 'Tämän takia tänne tullaan.')]]
  ],
  hot: [
    [['top', phrase('My ears are curling up.', 'Korvat menee ihan rullalle.')]],
    [['left', phrase('I’ll sit one step lower.', 'Mää siirryn pykälän alemmas.')]],
    [['near', phrase('Save a little for the next lot.', 'Jätä vähän seuraavilleki.')]],
    [['corner', phrase('I am not leaving. I am just looking at the floor.', 'En minä lähde. Katselen vain lattiaa.')]],
    [['near', phrase('The lower bench looks nice.', 'Alalaude näyttää mukavalta.')]],
    [['top', phrase('My ears went first.', 'Korvat menivät ensin.')]]
  ],
  cold: [
    [['near', phrase('There’s a draught up my back.', 'Mulla vetää pitkin selkää.')]],
    [['corner', phrase('Warmer at the bus stop.', 'Nyssepysäkilläki on lämpösempi.')]],
    [['top', phrase('Is this a sauna or a waiting room?', 'Onko tämä sauna vai odotushuone?')]],
    [['corner', phrase('Are we heating this for the magpies?', 'Harakoilleko täällä lämmitetään?')]],
    [
      ['corner', phrase('I will fetch my cardigan.', 'Minä haen villatakin.')],
      ['top', phrase('Bring mine, too.', 'Tuo minunkin.')]
    ],
    [['top', phrase('My freezer has better steam.', 'Pakastimessakin on paremmat löylyt.')]]
  ],
  burn: [
    [['near', phrase('Easy! I just got here!', 'Rauhassa ny! Mää vasta tulin!')]],
    [['corner', phrase('Are you smoking a ham in here?', 'Palvaatko sää täällä kinkkua?')]],
    [['top', phrase('Damn it, are you boiling us?', 'Perkele, meinaatko keittää meidät?')]],
    [['corner', phrase('My ears! Bloody hell, my ears!', 'Korvat! Voi helvetti, korvat!')]],
    [['near', phrase('Somebody smells of eyebrows.', 'Täällä haisee kulmakarvat.')]],
    [['left', phrase('I can hear my skin.', 'Mä kuulen mun ihon.')]]
  ],
  // the first one that misses, and the second. By the third somebody else gets up
  short1: [
    [['near', phrase('You got my heel.', 'Osu suoraan kantapäähän.')]],
    [['top', phrase('A little further next time.', 'Ens kerralla vähän pitemmälle.')]],
    [['corner', phrase('The floor says thank you.', 'Lattia kiittää.')]],
    [['top', phrase('The stove is the big hot one.', 'Kiuas on se iso ja kuuma.')]],
    [['near', phrase('That one was for my toes.', 'Tuo tuli mun varpaille.')]]
  ],
  short2: [
    [['corner', phrase('That puddle needs a lifeguard.', 'Tohon lätäkköön tarvitaan uimavalvoja.')]],
    [
      ['top', phrase('Two. I am counting.', 'Kaksi. Minä lasken.')],
      ['corner', phrase('So is the silent one.', 'Niin laskee tuo hiljainenkin.')]
    ],
    [['corner', phrase('Again? The floor is clean by now.', 'Taasko? Lattia on jo puhdas.')]]
  ],
  wall1: [
    [['top', phrase('Off the boards, eh?', 'Laidan kautta vai?')]],
    [['near', phrase('That’s one clean wall.', 'Nyt on yks seinä puhdas.')]],
    [['corner', phrase('You get no steam out of a wall.', 'Ei seinästä löylyä lähde.')]],
    [['top', phrase('Good arm. Wrong sport.', 'Hyvä käsi. Väärä laji.')]],
    [['left', phrase('Did you just wash the wall?', 'Pesitkö sä just seinän?')]]
  ],
  side1: [
    [['top', phrase('You have to look where you throw.', 'Pitää katsoa sinne, minne heittää.')]],
    [['corner', phrase('The stove is the one with the warmth in it.', 'Kiuas on se, josta tulee lämmin.')]],
    [['near', phrase('Past it. On the side.', 'Ohi meni. Sivusta.')]]
  ],
  side2: [
    [
      ['corner', phrase('The stove is still in the same place.', 'Kiuas on edelleen samassa paikassa.')],
      ['top', phrase('And it is a metre wide.', 'Ja se on metrin leveä.')]
    ],
    [['top', phrase('The stove does not move. Aim at it.', 'Kiuas ei liiku. Tähtää siihen.')]]
  ],
  glass: [
    [['top', phrase('Well, now one can see the lake again.', 'No, nyt näkee taas järvelle.')]],
    [['corner', phrase('The window was clean already.', 'Ikkuna oli jo puhdas.')]]
  ],
  wall2: [
    [['corner', phrase('Try the other wall for a change.', 'Koita välillä toista seinää.')]],
    [['top', phrase('The wall again. What did it ever do to you?', 'Taas seinään. Mitä se on sulle tehnyt?')]],
    [
      ['corner', phrase('There is a stove in between, you know.', 'Siinä välissä on muuten kiuas.')],
      ['top', phrase('A big one.', 'Iso.')]
    ]
  ],
  guest: [
    [['quiet', phrase('Oh, bloody hell. Let your old man show you.', 'Ei helevata. Anna ku isäs näyttää.')]],
    [['quiet', phrase('I do not believe it. Give me that ladle.', 'Ei voi olla totta. Anna se kauha.')]]
  ],
  taught: [
    [
      ['quiet', phrase('There. With the wrist, not with rage.', 'Noin. Ranteella, ei raivolla.')],
      ['near', phrase('He can talk!', 'Sehän puhuu!')]
    ],
    [
      ['quiet', phrase('Wrist.', 'Ranteella.')],
      ['top', phrase('That makes eleven words this year.', 'Tuo oli tältä vuodelta yhdestoista sana.')]
    ]
  ],
  // the door
  peek: [
    [
      ['door', phrase('Has anybody seen a blue towel?', 'Onks kukaan nähny sinistä pyyhettä?')],
      ['top', phrase('SHUT THE DOOR FIRST!', 'OVI ENSIN KIINNI!'), 1],
      ['corner', phrase('You’re wearing it.', 'Se on sulla vyötäröllä.')]
    ],
    [
      ['door', phrase('Is the lake cold?', 'Onks järvi kylmä?')],
      ['corner', phrase('GO AND TRY IT!', 'MEE KOKEILEEN!'), 1],
      ['top', phrase('We’ll know in a moment.', 'Kohta kuullaan.')]
    ],
    [
      ['door', phrase('Sorry, is this the restaurant?', 'Anteeks, onks tää se ravintola?')],
      ['top', phrase('NO! SHUT THE DOOR, DAMN IT!', 'EI! OVI KIINNI, PERKELE!'), 1],
      ['corner', phrase('There went the steam. Bloody hell.', 'Siinä meni löylyt. Voi helvetti.')]
    ],
    [
      ['door', phrase('Is this the toilet?', 'Onks tää vessa?')],
      ['corner', phrase('NOT YET! THE DOOR!', 'EI VIELÄ! OVI KIINNI, SAATANA!'), 1],
      ['top', phrase('Were you born on a tram?', 'Ratikassako sä oot syntynyt?')]
    ]
  ],
  flee: [
    [['left', phrase('Save my seat. I’m going for a dip.', 'Pidä mun paikka. Mää käyn uimassa.')]],
    [['left', phrase('That is it. I am off to the lake.', 'Nyt riitti. Mä meen järveen.')]]
  ],
  left: [
    [
      ['top', phrase('THE DOOR, DAMN IT, THE DOOR!', 'OVI, PERKELE, OVI!'), 1],
      ['corner', phrase('She took all of the steam with her.', 'Vei kaikki löylyt mennessään.')]
    ]
  ],
  wet: [
    [['near', phrase('Wait for the stones to dry a bit.', 'Oota että kivet vähän kuivahtaa.')]],
    [['near', phrase('The stones are wet. Let them glow again.', 'Kivet ovat märät. Anna niiden hehkua.')]]
  ],
  'ask:gentle': [
    [['near', phrase('Just half a ladle for me, please.', 'Mulle riittäis puolikas kauhallinen.')]],
    [['near', phrase('My first time here. Gently, please.', 'Olen ensimmäistä kertaa. Jos ihan miedosti.')]],
    [
      [
        'near',
        phrase('I have a meeting after this. Something mild?', 'Menen tästä vielä palaveriin. Miedompaa, kiitos.')
      ]
    ]
  ],
  'met:gentle': [
    [['near', phrase('That’s the kind I like.', 'Tämmösistä mää tykkään.')]],
    [['near', phrase('Lovely. I can even think.', 'Ihanaa. Pystyy jopa ajattelemaan.')]],
    [['near', phrase('Just so. Thank you.', 'Juuri noin. Kiitos.')]]
  ],
  'ask:boast': [
    [['top', phrase('Fill it up. I’ve got the day off.', 'Kauha täyteen. Mulla on vapaapäivä.')]],
    [['top', phrase('At our cottage this would be the warm-up.', 'Meidän mökillä tämä olisi alkulämmittelyä.')]],
    [['top', phrase('I have had warmer soup. More.', 'Olen syönyt kuumempaa keittoa. Lisää.')]]
  ],
  'met:boast': [
    [['corner', phrase('Look at him edging down.', 'Kato ku se valuu alemmas.')]],
    [['top', phrase('Well. It is a hot cottage.', 'No niin. Kuuma mökki se on.')]],
    [['corner', phrase('He has gone quiet. That is praise.', 'Nyt se hiljeni. Se on kehu.')]]
  ],
  'ask:door': [
    [
      ['door', phrase('Here it is. Room for one more?', 'Täällähän tää. Mahtuuko vielä yksi?')],
      ['top', phrase('IN OR OUT! THE HEAT IS GOING, DAMN IT!', 'SISÄÄN TAI ULOS! LÄMPÖ KARKAA, PERKELE!'), 1],
      ['corner', phrase('And shut that bloody door.', 'Ja ovi kiinni, saatana.')]
    ]
  ],
  'met:door': [[['door', phrase('Now it is a sauna again.', 'No nyt on taas sauna.')]]],
  'ask:last': [
    [['corner', phrase('One for the road, then the lake.', 'Vielä lähtölöylyt ja sit järveen.')]],
    [
      [
        'corner',
        phrase(
          'And now a proper one. One ladle, for everybody.',
          'Ja nyt kunnon löyly. Yksi kauhallinen, koko porukalle.'
        )
      ]
    ]
  ],
  'met:last': [
    [['near', phrase('I’ll remember that one all the way home.', 'Toi lämmittää kotimatkanki.')]],
    [['top', phrase('That was it.', 'Siinä se oli.')]],
    [['corner', phrase('Nobody add anything.', 'Ei siihen mitään lisättävää.')]]
  ],
  'last:weak': [
    [['top', phrase('Was that it? Well. Warm thoughts.', 'Siinäkö se oli? No. Lämmin ajatus.')]],
    [['corner', phrase('One could have held a meeting in that.', 'Tuossa olisi voinut pitää kokouksen.')]]
  ],
  'last:strong': [
    [['top', phrase('I think I left my eyebrows here.', 'Kulmakarvat taisivat jäädä tänne.')]],
    [['corner', phrase('Who sits nearest the door? Go.', 'Kuka istuu lähinnä ovea? Mene.')]]
  ],
  'last:guest': [
    [['corner', phrase('That was a last one. Thank the old man.', 'Siinä oli viimeinen. Kiittäkää isää.')]]
  ],
  'last:none': [[['corner', phrase('Nobody? Then the lake.', 'Eikö kukaan? No, sitten järveen.')]]]
}
// whoever gets the ladle over them has an opinion, and for the silent one somebody else
export const SOAK = {
  top: ['top', phrase('I came here to sweat, not to shower.', 'Minä tulin hikoilemaan, en suihkuun.')],
  corner: ['corner', phrase('Damn it! Do I look like a stove?', 'Perkele! Näytänkö minä kiukaalta?')],
  near: ['near', phrase('Hey! The shower is behind that door.', 'Hei! Suihku on tuon oven takana.')],
  left: ['left', phrase('Thanks, I have had my shower already.', 'Kiitos, mä kävin jo suihkussa.')],
  door: ['door', phrase('I have been in here for one minute.', 'Minä ehdin olla täällä minuutin.')],
  quiet: ['near', phrase('He did not even blink.', 'Ei räpäyttänytkään.')]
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
  hello: [['shore', phrase('Nobody has to. It is only water.', 'Ei ole pakko. Vettähän se vain on.')]],
  ice: [['shore', phrase('One degree. It was colder yesterday.', 'Yksi aste. Eilen oli kylmempää.')]],
  nerve: [
    [['shore', phrase('It does not get warmer by standing there.', 'Ei se siitä seisomalla lämpene.')]],
    [['shore', phrase('We have all stood on that step.', 'Kaikki me olemme seisoneet sillä askelmalla.')]]
  ],
  wait: [['shore', phrase('Looking counts, too.', 'Katselukin lasketaan.')]],
  calm: [['shore', phrase('There. Now you are breathing.', 'Noin. Nyt hengität.')]],
  enough: [['shore', phrase('That will do. Come and get warm.', 'Eiköhän se riitä. Tule lämmittelemään.')]]
}
export const DEPTH = [tr('Ankles', 'Nilkat'), tr('Knees', 'Polvet'), tr('Stomach', 'Maha')]
export const DRY = phrase('Lovely view.', 'Kaunis näkymä.')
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
