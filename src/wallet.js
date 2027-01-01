import { read, write } from './store.js'
import { english } from './language.js'

const key = 'tre-wallet-cents'
export const prices = {
  kota: 250,
  sausage: 350,
  meat: 545,
  fish: 450,
  choc: 690,
  bun: 320,
  coffee: 280,
  veg: 380,
  berry: 600,
  flower: 800,
  soup: 1290,
  spice: 350
}
export const reward = (metres) => 500 + 100 * Math.floor(metres / 250)
export function euros(cents) {
  const value = (cents / 100).toFixed(2)
  return english ? '€' + value : value.replace('.', ',') + ' €'
}
export function wallet(render, toast) {
  const saved = read(key)
  let balance = saved !== null && /^\d+$/.test(saved) && Number.isSafeInteger(+saved) ? +saved : 500
  function refresh() {
    render(euros(balance))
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
    earn(metres) {
      const amount = reward(metres)
      change(amount)
      return euros(amount)
    },
    buy(id) {
      const price = prices[id]
      if (!price) return true
      if (price > balance) {
        toast('Not enough money', 'Start a delivery with J to earn more.')
        return false
      }
      change(-price)
      return true
    }
  }
}
