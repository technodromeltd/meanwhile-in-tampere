import { tr } from '../../words.js'

// What the bathers say. Short, dry and kind; nobody is pushed and nobody wins. One entry is one or two people: [who, words].
export const WHO = {
  top: tr('From the top bench', 'Ylälauteelta'),
  corner: tr('From the corner', 'Nurkasta'),
  near: tr('Next to you', 'Vierestä'),
  door: tr('By the door', 'Ovelta'),
  shore: tr('From the quay', 'Laiturilta')
}
export const SIDE = { top: 'right', corner: 'left', near: 'right', door: 'left', shore: 'left' }

export const HELLO = [
  ['near', tr('You sit beside the bucket, so the ladle is yours.', 'Sinä istut kiulun vieressä, joten kauha on sinun.')]
]
export const CHAT = [
  [
    [
      'corner',
      tr(
        'Ten minutes, and nobody has said a word. A fine evening.',
        'Kymmenen minuuttia, eikä kukaan ole sanonut mitään. Hieno ilta.'
      )
    ],
    ['top', tr('You just did.', 'Sinä sanoit juuri.')]
  ],
  [
    ['top', tr('Which side are you on, Tappara or Ilves?', 'Kumman puolella sinä olet, Tapparan vai Ilveksen?')],
    ['corner', tr('In here, the side nearest the stove.', 'Täällä sillä puolella, missä kiuas on.')]
  ],
  [
    ['near', tr('Black sausage on the way home?', 'Mennäänkö tästä mustallemakkaralle?')],
    ['corner', tr('I only came here to get hungry.', 'Minä tulin tänne vain, että tulisi nälkä.')]
  ],
  [
    ['corner', tr('They promise rain for tomorrow.', 'Huomiseksi on luvattu sadetta.')],
    ['top', tr('They promised it for today as well.', 'Niin oli täksikin päiväksi.')]
  ],
  [
    ['near', tr('The boat to Viikinsaari leaves from right there.', 'Tuosta lähtee laiva Viikinsaareen.')],
    ['top', tr('Let it. I have a good seat.', 'Lähteköön. Minulla on hyvä paikka.')]
  ],
  [
    ['corner', tr('Did you follow the match?', 'Katsoitko eilen pelin?')],
    ['near', tr('I did. We do not need to talk about it.', 'Katsoin. Ei siitä tarvitse puhua.')]
  ],
  [[null, tr('Nobody says anything. It is not awkward.', 'Kukaan ei sano mitään. Se ei haittaa ketään.')]]
]
export const WINTER = [
  ['corner', tr('Minus eighteen this morning.', 'Aamulla oli kahdeksantoista pakkasta.')],
  ['near', tr('Not in here, as far as I can tell.', 'Ei täällä kyllä siltä tunnu.')]
]
// by the events of rules.js
export const SAY = {
  low: [
    [['top', tr('A little more steam, please.', 'Lisää löylyä.')]],
    [['corner', tr('Could we have a little more?', 'Saisiko vähän lisää?')]]
  ],
  good: [
    [['corner', tr('That is good now.', 'Nyt on hyvä.')]],
    [['top', tr('Mm.', 'Mmm.')]],
    [['near', tr('Soft steam. Just right.', 'Pehmeät löylyt. Juuri näin.')]],
    [['corner', tr('This is why one comes.', 'Tämän takia tänne tullaan.')]]
  ],
  hot: [
    [['corner', tr('Phew.', 'Huh huh.')]],
    [['near', tr('I think I will have a look at the lower bench.', 'Minäpä käyn katsomassa alalaudetta.')]],
    [['top', tr('My ears have gone quiet.', 'Korvat meni.')]]
  ],
  wet: [[['near', tr('The stones are wet. Give them a moment.', 'Kivet ovat märät. Anna niiden vähän kuumeta.')]]],
  big: [[['top', tr('That one had some weight in it.', 'Siinä oli jo vähän kunnon löylyä.')]]],
  'ask:gentle': [
    [
      [
        'near',
        tr('This is my first time. Could we take it gently?', 'Olen ensimmäistä kertaa. Voisiko ottaa vähän kevyemmin?')
      ]
    ]
  ],
  'met:gentle': [[['near', tr('Thank you. I can feel my ears again.', 'Kiitos. Nyt tunnen taas korvani.')]]],
  'ask:boast': [
    [
      [
        'top',
        tr(
          'At our cottage this would be the warm-up. Give it some more.',
          'Meidän mökillä tämä olisi vasta alkulämmittelyä. Heitä kunnolla.'
        )
      ]
    ]
  ],
  'met:boast': [
    [
      ['top', tr('Yes. Well. That will do.', 'Joo. Kyllä tämä riittää.')],
      [null, tr('He has moved one bench down.', 'Hän on siirtynyt yhtä lautta alemmas.')]
    ]
  ],
  'ask:door': [
    [
      ['door', tr('Is there room for one more?', 'Mahtuuko vielä yksi?')],
      ['corner', tr('There is, once the door is shut.', 'Mahtuu, kunhan ovi menee kiinni.')]
    ]
  ],
  'met:door': [[['door', tr('Now it is a sauna again.', 'No nyt on taas sauna.')]]],
  'ask:last': [[['corner', tr('One last round, and then the lake.', 'Vielä viimeiset löylyt, ja sitten järveen.')]]],
  'met:last': [[['near', tr('Thank you for the steam.', 'Kiitos löylyistä.')]]]
}
// the same wishes for the strip, short
export const ASKED = {
  gentle: tr('Somebody asks for it milder', 'Joku toivoo miedompaa'),
  boast: tr('Somebody asks for more', 'Joku toivoo kovempaa'),
  door: tr('The warmth went out of the door', 'Lämpö karkasi ovesta'),
  last: tr('The last round', 'Viimeiset löylyt')
}
export const DIP = {
  hello: [['shore', tr('Nobody has to. It is only water.', 'Ei ole pakko. Vettähän se vain on.')]],
  ice: [
    [
      'shore',
      tr('The pump keeps it open. The rest is up to you.', 'Pumppu pitää avannon auki. Loppu on sinusta kiinni.')
    ]
  ],
  wait: [
    ['shore', tr('You can just stand and look, too. That counts.', 'Voi siinä ihan vain katsellakin. Sekin lasketaan.')]
  ],
  calm: [['shore', tr('There. Now you are breathing.', 'Noin. Nyt hengität.')]],
  ready: [['shore', tr('Come up whenever you like.', 'Tule ylös, kun siltä tuntuu.')]],
  enough: [
    [
      'shore',
      tr('That is enough for today. Come and get warm.', 'Eiköhän se riitä tältä päivältä. Tule lämmittelemään.')
    ]
  ]
}
export const DEPTH = [
  tr('Ankles', 'Nilkat'),
  tr('Knees', 'Polvet'),
  tr('The stomach. That was the worst of it.', 'Maha. Se oli pahin kohta.')
]
export const REST = {
  summer: tr('A boat sounds its horn somewhere. The heart is calm.', 'Jossain soi laivan pilli. Sydän lyö rauhassa.'),
  winter: tr(
    'A bell rings somewhere. Your toes report back, one at a time.',
    'Jossain soi kello. Varpaat ilmoittautuvat yksi kerrallaan.'
  ),
  dry: tr('You looked at the lake. The lake did not mind.', 'Katselit järveä. Järveä se ei haitannut.')
}
