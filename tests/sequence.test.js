import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generate, nextValue, parseStart, parseMultiplier, formatMultiplier, adjustMultiplier, parseLimit } from '../public/js/sequence.js'

function trace(start, k, limit) {
  const states = [...generate({ start, k, limit })]
  for (const [i, state] of states.entries()) {
    assert.equal(state.step, i)
    assert.equal(state.odd + state.even, i)
    assert.equal(state.bits, state.value.toString(2).length)
  }
  return { last: states.at(-1), values: states.map(state => state.value) }
}

test('both branches use BigInt and perform a single transition', () => {
  assert.equal(nextValue(2n, 5n), 1n)
  assert.equal(nextValue(27n, 3n), 41n)
  assert.equal(nextValue(13n, 5n), 33n)
  const n = 2n ** 6000n + 1n, k = 2n ** 300n + 7n
  assert.equal(nextValue(n, k), (n * k + 1n) / 2n)
  assert.deepEqual(trace(9n, 1n, 20).values, [9n, 5n, 3n, 2n, 1n])
})

test('decimal and binary inputs remain exact, with strict validation', () => {
  assert.equal(parseStart(' 00027 '), 27n)
  assert.equal(parseStart('11011', 2), 27n)
  assert.equal(parseStart('0b11011', 2), 27n)
  assert.equal(parseStart('1' + '0'.repeat(5000), 2), 2n ** 5000n)
  assert.deepEqual(parseMultiplier('9007199254740993'), { numerator: 9007199254740993n, denominator: 1n })
  assert.deepEqual(parseMultiplier('1'), { numerator: 1n, denominator: 1n })
  assert.equal(parseLimit('0'), 0)
  for (const bad of ['0', '-1', '', '0x13', '1e4', 'NaN']) {
    assert.throws(() => parseStart(bad))
    assert.throws(() => parseMultiplier(bad))
  }
  for (const bad of ['-1', '1e9', '4.5', '', '9007199254740992']) assert.throws(() => parseLimit(bad))
  assert.throws(() => parseStart('1002', 2))
  assert.throws(() => parseStart('4.5'))
  for (const bad of ['.', '0.0', '.00', '-2.9', '3..1', '1 2', '3/2']) assert.throws(() => parseMultiplier(bad))
})

test('multiplier editing and serialization preserve every decimal place', () => {
  assert.deepEqual(parseMultiplier(' 02.900 '), { numerator: 29n, denominator: 10n })
  assert.equal(formatMultiplier(parseMultiplier('.00500')), '0.005')
  assert.equal(formatMultiplier(parseMultiplier('3.')), '3')
  assert.equal(adjustMultiplier(parseMultiplier('3'), -1n), '2.9')
  assert.equal(adjustMultiplier(parseMultiplier('2.9'), 1n), '3')
  assert.equal(adjustMultiplier(parseMultiplier('3.00000000000000001'), 1n), '3.10000000000000001')
  assert.equal(adjustMultiplier(parseMultiplier('0.1'), -1n), '0.1')
})

test('odd inputs floor the complete expression exactly, even near integer boundaries', () => {
  assert.equal(nextValue(3n, parseMultiplier('2.9')), 4n)
  assert.equal(nextValue(3n, parseMultiplier('3.1')), 5n)
  assert.equal(nextValue(3n, parseMultiplier('2.99999999999999999999')), 4n)
  assert.equal(nextValue(3n, parseMultiplier('3.00000000000000000001')), 5n)
  assert.equal(nextValue(6n, parseMultiplier('2.9')), 3n)
  const large = (1n << 6000n) + 1n
  assert.equal(nextValue(large, parseMultiplier('3.1')), (31n * large + 10n) / 20n)
  assert.equal(nextValue(large, parseMultiplier('3')), nextValue(large, 3n))
})

test('decimal multipliers terminate or repeat at the exact step limit', () => {
  const below = trace(27n, parseMultiplier('2.9'), 14)
  assert.deepEqual(below.values, [27n, 39n, 57n, 83n, 120n, 60n, 30n, 15n, 22n, 11n, 16n, 8n, 4n, 2n, 1n])
  assert.equal(below.last.reason, 'one')
  const above = trace(27n, parseMultiplier('3.1'), 26)
  assert.equal(above.last.reason, 'one')
  assert.equal(above.last.step, 26)
  const repeat = trace(5n, parseMultiplier('2.9'), 3)
  assert.deepEqual(repeat.values, [5n, 7n, 10n, 5n])
  assert.deepEqual(repeat.last.cycle, { start: 0, period: 3 })
  assert.deepEqual(trace(3n, parseMultiplier('0.1'), 2).values, [3n, 0n, 0n])
  assert.deepEqual(trace(5n, parseMultiplier('2'), 1).last.cycle, { start: 0, period: 1 })
})

test('27 yields all eight reference columns and correct totals', () => {
  const { values, last } = trace(27n, 3n, 1000)
  assert.deepEqual(values.slice(0, 8), [27n, 41n, 62n, 31n, 47n, 71n, 107n, 161n])
  assert.deepEqual(values.slice(0, 8).map(n => n.toString(2)),
    ['11011', '101001', '111110', '11111', '101111', '1000111', '1101011', '10100001'])
  assert.equal(last.reason, 'one')
  assert.equal(last.step, 70)
  assert.equal(last.odd, 41)
  assert.equal(last.even, 29)
  assert.equal(values[last.peakIndex], 4616n)
  assert.equal(values[last.peakIndex].toString(2).length, 13)
})

test('one precedes limit at step zero and after the final transition', () => {
  for (const [n, k, limit] of [[1n, 1n, 0], [1n, 7n, 25], [2n, 9n, 1]]) {
    const { last } = trace(n, k, limit)
    assert.equal(last.reason, 'one')
    assert.equal(last.value, 1n)
    assert.equal(last.step, n === 1n ? 0 : 1)
    assert.equal(last.odd, 0)
    assert.equal(last.cycle, null)
  }
})

test('limit counts transitions and preserves the last value', () => {
  const { last, values } = trace(27n, 3n, 0)
  assert.equal(last.reason, 'limit')
  assert.deepEqual(values, [27n])
  const short = trace(13n, 5n, 6)
  assert.equal(short.last.reason, 'limit')
  assert.equal(short.last.cycle, null)
  assert.equal(short.last.value, 26n)
})

for (const [start, i] of [[13n, 0], [5n, 1]]) {
  test('k = 5, start ' + start + ' detects the first repeat, even exactly at the limit', () => {
    for (const limit of [7 + i, 1000]) {
      const { last, values } = trace(start, 5n, limit)
      assert.equal(last.reason, 'cycle')
      assert.equal(last.step, i + 7)
      assert.deepEqual(last.cycle, { start: i, period: 7 })
      assert.deepEqual(values.slice(i, -1), [13n, 33n, 83n, 208n, 104n, 52n, 26n])
      assert.equal(values.at(-1), values[i])
      assert.equal(last.odd, 3 + i)
      assert.equal(last.even, 4)
    }
  })
}

test('memory guard is distinct and lower priority than mathematical stops', () => {
  for (const [start, reason] of [[27n, 'memory'], [1n, 'one']]) {
    const last = [...generate({ start, k: 3n, limit: 10 }, 1)].at(-1)
    assert.equal(last.reason, reason)
  }
  const last = [...generate({ start: 13n, k: 5n, limit: 7 }, 8 * 97)].at(-1)
  assert.equal(last.reason, 'cycle')
})
