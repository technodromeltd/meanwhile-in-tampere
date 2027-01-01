import { read, write } from './store.js'
import { tr } from './words.js'

const key = 'tre-wallet-cents'
export const prices = {
  kota: 250
}
export const reward = (metres) => 500 + 100 * Math.floor(metres / 250)
export function euros(cents) {
  const value = (cents / 100).toFixed(2)
  return tr('€' + value, value.replace('.', ',') + ' €')
}
export function wallet(render, toast) {
  const saved = read(key)
  let balance = saved !== null && /^\d+$/.test(saved) && Number.isSafeInteger(+saved) ? +saved : 500
  function refresh() {
    render?.(euros(balance))
  }
  function change(delta) {
    balance += delta
    write(key, String(balance))
    refresh()
  }
  refresh()
  return {
    refresh,
    get balance() {
      return balance
    },
    add(cents) {
      change(cents)
      return euros(cents)
    },
    earn(metres) {
      const amount = reward(metres)
      change(amount)
      return euros(amount)
    },
    buy(id) {
      const price = prices[id]
      if (!Number.isSafeInteger(price) || price <= 0) return false
      if (price > balance) {
        toast(
          tr('Not enough money', 'Rahat eivät riitä'),
          tr('Start a delivery with J to earn more.', 'Aloita kuljetus painamalla J.')
        )
        return false
      }
      change(-price)
      return true
    }
  }
}
