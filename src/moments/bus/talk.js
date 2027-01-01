import { tr } from '../../words.js'

// What is said on board and on the radio. One line at a time, and not the same one twice running.
export const NAMES = {
  keskustori: 'Keskustori',
  silta: 'Hämeensilta',
  koski: 'Koskipuisto',
  teatteri: tr('Theatre', 'Teatteri'),
  loppu: 'Keskustori'
}
export const LINES = {
  brake: [
    tr('In a hurry, are we?', 'Tuliko kiire?'),
    tr('There go my potatoes.', 'Sinne meni perunat.'),
    tr('Some of us are standing here.', 'Täällä seistään, ihan vaan tiedoksi.'),
    tr('I had coffee a moment ago. Now my coat has it.', 'Äsken oli kahvi kupissa, nyt se on takissa.')
  ],
  side: [
    tr('That was a corner, not a slalom.', 'Se oli mutka eikä pujottelurata.'),
    tr('Hold on to the pole, dear.', 'Pidä tangosta kiinni, kulta.'),
    tr('I was going to sit on my own seat.', 'Aioin kyllä istua omalla paikallani.')
  ],
  start: [
    tr('It does pull well, this one.', 'Lähteehän tää.'),
    tr('I will find a seat at the back, then.', 'No, löytyihän se paikka sieltä takaa.')
  ],
  hit: [
    tr('What was that?', 'Mikäs se oli?'),
    tr('I hope that was not ours.', 'Toivottavasti toi ei ollut meidän.'),
    tr('Perhaps I will walk the rest.', 'Taidan kävellä loppumatkan.')
  ],
  old: [tr('Oh my, I was still standing.', 'Hohhoijaa, mää vielä seisoin.')],
  seated: [tr('Thank you for waiting. Off we go.', 'Kiitos kun odotit. Nyt mennään.')],
  saved: [tr('You saved my day. Truly.', 'Pelastit mun päivän. Oikeesti.')],
  left: [tr('Somebody is still standing there, waving.', 'Siellä se vielä seisoo ja vilkuttaa.')],
  missed: [tr('That was my stop.', 'Toi oli muuten mun pysäkki.')]
}
export const RADIO = {
  hello: tr(
    'Traffic office: thank you for helping out. Wait until everybody is in, then close the doors.',
    'Liikennetoimisto: kiitos kun autat. Odota, että kaikki on kyydissä, ja laita ovet kiinni.'
  ),
  go: tr(
    'Traffic office: follow the arrows on the street. Hämeensilta is first, just round the corner.',
    'Liikennetoimisto: seuraa nuolia kadulla. Hämeensilta on eka, heti kulman takana.'
  ),
  relief: tr(
    'Traffic office: the next driver is here now. Thank you, we will take it from here.',
    'Liikennetoimisto: seuraava kuski pääsi paikalle. Kiitos, me jatketaan tästä.'
  ),
  end: tr('Traffic office: last stop. Thank you for the lift.', 'Liikennetoimisto: päätepysäkki. Kiitos kyydistä.')
}
let n = 0
export const pick = (k) => LINES[k][n++ % LINES[k].length]
