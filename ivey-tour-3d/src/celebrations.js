// One shuffled order per session. Every four consecutive scores feature
// the whole gallery, even across restarts. Keep the CPU's RNG untouched.
export const cheers = {
  'YEAH!': 'roar',
  'WOO!': 'whoop',
  'NICE!': 'chant',
  'BOOM!': 'oh-yeah',
}
const order = Object.keys(cheers)
const seeds = crypto.getRandomValues(new Uint32Array(order.length))
for (let i = order.length - 1; i > 0; i--) {
  const j = seeds[i] % (i + 1)
  ;[order[i], order[j]] = [order[j], order[i]]
}
let cursor = 0
export function nextCall() {
  return order[cursor++ % order.length]
}
