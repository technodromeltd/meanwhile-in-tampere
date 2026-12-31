// A ticket and the refreshments belong to one visit, including short
// walks outside. Both the door and the table use this same receipt.
export function visitor() {
  return { paid: false, ordered: false, bite: Infinity, sip: Infinity }
}

export function admit(guest, money) {
  if (!guest.paid) guest.paid = money.buy('kota')
  return guest.paid
}

export function serve(guest, time) {
  if (!guest.paid || guest.sip < Infinity) return
  if (!guest.ordered) guest.ordered = true
  else if (guest.bite === Infinity) guest.bite = time
  else if (time > guest.bite + 0.72) guest.sip = time
}

// Departure requires a different, deliberate input from anything used
// while listening or eating. The controller goes through the same map.
export function cafeAction(code, view, finished, confirming) {
  if (confirming) {
    if (code === 'KeyK') return 'confirmSkate'
    if (code === 'KeyF') return 'returnNow'
    if (code === 'Escape' || code === 'KeyE') return 'stay'
    return
  }
  if (code === 'KeyL' || code === 'Escape') return 'backTrip'
  if (view === 'door') return code === 'KeyP' ? 'admit' : undefined
  if (code === 'KeyV') return 'listen'
  if (code === 'KeyC' && view !== 'stage') return 'seat'
  if (code === 'KeyE' || code === 'Enter') {
    if (view === 'stage') return 'toggleSong'
    if (!finished) return 'order'
  }
}
