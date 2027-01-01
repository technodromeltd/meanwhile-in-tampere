import { tr } from '../../words.js'
// What the students say. Dry, short, never mean.
export const NAMES = ['Iida', 'Oskari', 'Veeti', 'Aino']
const L = {
  welcome: [
    tr('You have an arm. That is more than we asked for.', 'Sulla on käsi. Se on enemmän kuin osattiin toivoa.'),
    tr('Three to warm up. Nobody is counting. I am counting.', 'Kolme lämppäriin. Kukaan ei laske. Minä lasken.')
  ],
  duel: [
    tr('Now it counts. The losers carry the crate.', 'Nyt pelataan tosissaan. Häviäjä kantaa laatikon.'),
    tr(
      'Same pins for both. We throw first, so you can learn.',
      'Kummallekin samat kyykät. Me heitetään eka, niin näät mallia.'
    )
  ],
  many: [
    tr('That was in no curriculum.', 'Tuota ei opetettu millään kurssilla.'),
    tr('Did you hear that? Write it in my thesis.', 'Kuulitteko? Laitan tuon diplomityöhön.'),
    tr('I felt that one in my study credits.', 'Tuo tuntui opintopisteissä asti.')
  ],
  some: [
    tr('Honest work.', 'Kelpo suoritus.'),
    tr('The wood remembers you.', 'Puu muistaa sut vielä.'),
    tr('That would pass. Grade three.', 'Läpi meni. Arvosana kolme.')
  ],
  one: [
    tr('One. The others are still thinking about it.', 'Yksi. Muut vielä miettivät.'),
    tr('A start is a start.', 'Alku se on pienikin alku.')
  ],
  none: [
    tr('The pins thank you for your visit.', 'Kyykät kiittävät käynnistä.'),
    tr('Good for the lawn, at least.', 'No, nurmikko sai ilmaa.'),
    tr('Scientifically speaking: beside it.', 'Tieteellisesti katsoen: ohi.')
  ],
  over: [
    tr('Nice height. Wrong sport.', 'Hieno korkeus. Väärä laji.'),
    tr('The pins felt the wind.', 'Kyykät tunsivat tuulen.')
  ],
  short: [
    tr('It fell asleep on the way.', 'Se nukahti matkalle.'),
    tr('You may use the other half of your strength too.', 'Sen toisenkin puolen voimista saa käyttää.')
  ],
  slip: [
    tr('Duck! Well. That was also a direction.', 'Varo! No. Suunta se on tuokin.'),
    tr('Out of the hand. It happens to world champions too.', 'Lipesi. Sattuu se maailmanmestareillekin.')
  ],
  pappi: [
    tr('On the line. We call it a pappi, a priest: it costs one.', 'Viivalla. Se on pappi, maksaa yhden pisteen.'),
    tr('Another pappi. Soon we have a congregation.', 'Taas pappi. Kohta on koko seurakunta.')
  ],
  lob: [
    tr(
      'The ones at the back: press W and throw it over the front.',
      'Takana olevat: paina W ja heitä kaarella etummaisten yli.'
    )
  ],
  green: [tr('Let go when the needle is in the green.', 'Päästä irti, kun neula on vihreällä.')],
  ring: [
    tr(
      'The longer you hold, the farther it flies. The ring is where it lands.',
      'Mitä pidempään pidät, sitä pidemmälle lentää. Rengas näyttää, mihin karttu putoaa.'
    )
  ],
  theirsGood: [
    tr('We practised that. Once.', 'Tuota on harjoiteltu. Kerran.'),
    tr('This is what they pay us the student grant for.', 'Tästä se opintotuki maksetaan.')
  ],
  theirsBad: [
    tr('That was a demonstration of how not to.', 'Tuo oli esimerkki siitä, miten ei.'),
    tr('The sun was in my eyes. Always is.', 'Aurinko häikäisi. Niin kuin aina.'),
    tr('I have an exam tomorrow.', 'Mulla on huomenna tentti.')
  ],
  help: [tr('I will throw this one for you. You look busy.', 'Mä heitän tän sun puolesta. Näytät kiireiseltä.')],
  last: [tr('Last bat. No pressure. Some pressure.', 'Viimeinen karttu. Ei paineita. No vähän.')],
  won: [
    tr('Fine. We carry the crate.', 'Hyvä on. Me kannetaan laatikko.'),
    tr(
      'Come to the world championships. Winter, Hervanta, bring socks.',
      'Tule MM-kisoihin. Talvella Hervantaan, sukat mukaan.'
    )
  ],
  even: [tr('A draw. We carry it together.', 'Tasapeli. Kannetaan yhdessä.')],
  lost: [
    tr('Handles on both sides of the crate. You will find them.', 'Laatikossa on kahvat. Löydät ne kyllä.'),
    tr('You throw like a second-year. That is praise.', 'Heität kuin kakkosvuoden opiskelija. Se on kehu.')
  ]
}
const at = {}
/** the next line of a kind; they come in turn so that none is heard twice in a row */
export function line(kind) {
  const l = L[kind]
  at[kind] = ((at[kind] ?? -1) + 1) % l.length
  return l[at[kind]]
}
