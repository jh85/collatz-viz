export function parseStart(text, base = 10) {
  const digits = text.trim()
  if (!(base === 2 ? /^(?:0b)?[01]+$/i : /^\d+$/).test(digits)) {
    throw new Error(base === 2 ? 'Enter a binary integer using 0 and 1.' : 'Enter a positive decimal integer.')
  }
  const n = BigInt(base === 2 ? '0b' + digits.replace(/^0b/i, '') : digits)
  if (n < 1n) throw new Error('The starting integer must be positive.')
  return n
}

export function parseMultiplier(text) {
  const input = text.trim()
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input) || !/[1-9]/.test(input)) {
    throw new Error('Enter a positive multiplier such as 2.9, 3 or 3.1.')
  }
  const [whole, decimal = ''] = input.split('.')
  const digits = decimal.replace(/0+$/, '')
  return { numerator: BigInt(whole + digits), denominator: 10n ** BigInt(digits.length) }
}

// The denominator is always a power of ten. Keep every digit through edits,
// statistics and shared links, including values beyond Number precision.
export function formatMultiplier({ numerator, denominator }) {
  if (denominator === 1n) return numerator.toString()
  const places = denominator.toString().length - 1
  const digits = numerator.toString().padStart(places + 1, '0')
  const fraction = digits.slice(-places).replace(/0+$/, '')
  return digits.slice(0, -places) + (fraction ? '.' + fraction : '')
}

export function adjustMultiplier(k, tenths) {
  const numerator = k.numerator * 10n + tenths * k.denominator
  if (numerator <= 0n) return formatMultiplier(k)
  return formatMultiplier({ numerator, denominator: k.denominator * 10n })
}

export function parseLimit(text) {
  const limit = Number(text)
  if (!/^\d+$/.test(text.trim()) || !Number.isSafeInteger(limit)) {
    throw new Error('Enter a whole number of steps between 0 and 9,007,199,254,740,991.')
  }
  return limit
}

export function nextValue(n, k) {
  if (!(n & 1n)) return n >> 1n
  if (typeof k === 'bigint') return (k * n + 1n) >> 1n
  // For k = p/q, floor((kn + 1)/2) = (pn + q) div (2q).
  return (k.numerator * n + k.denominator) / (2n * k.denominator)
}

export const outcomes = {
  one: 'Reached 1', cycle: 'Cycle Detected', limit: 'Step Limit Reached',
  running: 'Generating', stop: 'Stopped', memory: 'Memory Limit Reached', error: 'Interrupted'
}

// Retain BigInts for exact equality. Account for the integer payload as well as
// the per-entry cost of the first-occurrence map and the result arrays.
export function* generate({ start, k, limit }, budget = 32 * 1024 * 1024) {
  const first = new Map()
  let n = start, peak = n, peakIndex = 0, odd = 0, bytes = 0
  for (let step = 0; ; step++) {
    const bits = n.toString(2).length
    bytes += 96 + Math.ceil(bits / 8)
    if (n > peak) {
      peak = n
      peakIndex = step
    }
    const i = first.get(n)
    const reason = n === 1n ? 'one' : i !== undefined ? 'cycle' :
      step === limit ? 'limit' : bytes >= budget ? 'memory' : 'running'
    const cycle = reason === 'cycle' ? { start: i, period: step - i } : null
    yield { value: n, bits, step, peakIndex, odd, even: step - odd, cycle, reason }
    if (reason !== 'running') return
    first.set(n, step)
    if (n & 1n) odd++
    n = nextValue(n, k)
  }
}
